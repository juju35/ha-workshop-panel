"""The workshop's manager: evaluates the machines, keeps the jobs, runs the automations, feeds the panel."""

from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import datetime, timedelta
from math import isfinite
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.debounce import Debouncer
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from . import const as k
from .history import (
    Tracker,
    correct_cost,
    expected_cost,
    has_interval,
    job_cost_parts,
    last_days,
    mark_done,
    new_task,
    period_stats,
    start_of_day,
    start_of_month,
    suggest_tasks,
    task_status,
)
from .machines import (
    Machine,
    all_machines,
    cooled_down,
    energy_kwh,
    finite,
    machine_state,
    material,
    number,
    rack_heads,
    says_nothing,
    snapshot,
)
from .materials import TagIndex, job_kg_price, kg_price, link_spooltracker, link_trays, loaded_units, low_stock, stock
from .texts import notify_text

_LOGGER = logging.getLogger(__name__)
MAX_SENT_JOBS = 500
LOW_STOCK_REPEAT = timedelta(days=7)
PAUSE_ANSWER = timedelta(minutes=2)  # a pause this soon after the panel asked for it is the user's


def options_of(entry: ConfigEntry) -> dict[str, Any]:
    return {**k.DEFAULTS, **entry.options}


def _parse_hhmm(value: str) -> int | None:
    parts = value.strip().split(":")
    if len(parts) != 2 or not all(p.isdigit() for p in parts):
        return None
    hour, minute = int(parts[0]), int(parts[1])
    return hour * 60 + minute if 0 <= hour < 24 and 0 <= minute < 60 else None


def in_quiet_hours(options: dict[str, Any], now: datetime) -> bool:
    start = _parse_hhmm(str(options.get(k.CONF_QUIET_START) or ""))
    end = _parse_hhmm(str(options.get(k.CONF_QUIET_END) or ""))
    if start is None or end is None or start == end:
        return False
    local = dt_util.as_local(now)
    minute = local.hour * 60 + local.minute
    return start <= minute < end if start < end else minute >= start or minute < end


def _format_duration(seconds: float) -> str:
    total_min = max(0, round(seconds / 60))
    hours, mins = divmod(total_min, 60)
    return f"{hours} h {mins:02d}" if hours else f"{mins} min"


class WorkshopManager:
    """One per config entry (single instance)."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.store: Store[dict[str, Any]] = Store(hass, k.STORAGE_VERSION, k.STORAGE_KEY)
        self.data: dict[str, Any] = {}
        self.tracker: Tracker | None = None
        self.machines: list[Machine] = []
        self.view: dict[str, Any] = {}
        self._unsubs: list[CALLBACK_TYPE] = []
        self._tracked: CALLBACK_TYPE | None = None
        self._rediscover = True
        self._paused_here: dict[str, datetime] = {}  # paused from the panel: not worth a notification
        self._save_due: float | None = None
        self._refresh_lock = asyncio.Lock()
        self._debounce = Debouncer(hass, _LOGGER, cooldown=1, immediate=False, function=self.async_refresh)

    @property
    def options(self) -> dict[str, Any]:
        return options_of(self.entry)

    @callback
    def _stored(self) -> dict[str, Any]:
        self._save_due = None
        return self.data

    @callback
    def _save_soon(self, delay: float = 5) -> None:
        """Save within `delay` s, or when Home Assistant stops; an earlier save already planned is kept."""
        now = self.hass.loop.time()
        if self._save_due is not None and now < self._save_due <= now + delay:
            return
        self._save_due = now + delay
        self.store.async_delay_save(self._stored, delay)

    async def _save_now(self) -> None:
        await self.store.async_save(self._stored())

    async def async_start(self) -> None:
        self.data = await self.store.async_load() or {}
        self.tracker = Tracker(self.data)
        # What the automations still have to undo, kept across restarts: the end of the last job of each machine
        # (automatic power off), the extractors the workshop turned on and until when they run.
        self.auto: dict[str, Any] = self.data.setdefault("auto", {})
        self.auto.setdefault("ended", {})
        self.auto.setdefault("extractors_on", [])
        self.auto.setdefault("extract_until", None)
        await self.async_refresh()
        self._unsubs.append(async_track_time_interval(self.hass, self._tick, timedelta(seconds=k.UPDATE_INTERVAL)))
        for event in (dr.EVENT_DEVICE_REGISTRY_UPDATED, er.EVENT_ENTITY_REGISTRY_UPDATED):
            self._unsubs.append(self.hass.bus.async_listen(event, self._registry_changed))

    async def async_stop(self) -> None:
        for unsub in self._unsubs:
            unsub()
        if self._tracked:
            self._tracked()
        self._debounce.async_cancel()
        await self._save_now()

    @callback
    def _registry_changed(self, _: Event) -> None:
        self._rediscover = True
        self._debounce.async_schedule_call()

    async def _tick(self, _: datetime) -> None:
        await self.async_refresh()

    @callback
    def _state_changed(self, _: Event) -> None:
        self._debounce.async_schedule_call()

    def options_changed(self) -> None:
        self._rediscover = True

    def _electricity_price(self, options: dict[str, Any]) -> float:
        entity_id = str(options.get(k.CONF_ELECTRICITY_PRICE_ENTITY) or "").strip()
        if entity_id:
            value = number(self.hass.states.get(entity_id))
            if value is not None and value >= 0:
                return value
        return float(options[k.CONF_ELECTRICITY_PRICE])

    def _track(self) -> None:
        ent_reg = er.async_get(self.hass)
        ids = {eid for m in self.machines for role, eid in m.entities.items() if role != "camera"}
        ids.update(eid for m in self.machines for eid in m.equipment.values())
        price_entity = str(self.options.get(k.CONF_ELECTRICITY_PRICE_ENTITY) or "").strip()
        if price_entity:
            ids.add(price_entity)
        for m in self.machines:
            for sub_id in m.sub_devices:
                for entry in er.async_entries_for_device(ent_reg, sub_id):
                    if not entry.disabled_by and entry.domain in ("sensor", "binary_sensor"):
                        ids.add(entry.entity_id)
        if self._tracked:
            self._tracked()
        self._tracked = async_track_state_change_event(self.hass, sorted(ids), self._state_changed) if ids else None

    async def async_refresh(self) -> None:
        async with self._refresh_lock:
            await self._async_refresh()

    async def _async_refresh(self) -> None:
        assert self.tracker is not None
        options = self.options
        now = dt_util.utcnow()
        if self._rediscover:
            self.machines = all_machines(self.hass, options[k.CONF_MACHINES])
            self._rediscover = False
            self._track()
        tags: TagIndex = {}
        stock_rows = stock(self.hass, options[k.CONF_SOURCES], tags)
        price_kg = kg_price(stock_rows, float(options[k.CONF_FILAMENT_PRICE]))
        elec_price = self._electricity_price(options)
        views: list[dict[str, Any]] = []
        for machine in self.machines:
            state = machine_state(self.hass, machine)
            # No reading is not the end of a job: it goes on once the machine speaks again, as after a Wi-Fi drop.
            if machine.id in self.data["open"] and state == k.STATE_IDLE and says_nothing(self.hass, machine):
                state = k.STATE_OFFLINE
            view = snapshot(self.hass, machine, state)
            view["units"] = loaded_units(self.hass, machine) if "ams" in options[k.CONF_SOURCES] else []
            views.append(view)
        if tags:  # before the costs, which follow the spools in use
            link_trays(self.hass, views, stock_rows, tags)
        link_spooltracker(views, stock_rows)
        changed = False
        for machine, view in zip(self.machines, views, strict=True):
            energy = energy_kwh(self.hass.states.get(machine.entities.get("energy", "")))
            weight_state = self.hass.states.get(machine.entities.get("weight", ""))
            weight = material(weight_state)
            open_before = machine.id in self.data["open"]
            closed = self.tracker.update(view, energy, weight, now, machine.planned_weight)
            changed = changed or open_before != (machine.id in self.data["open"]) or closed is not None
            wear_price = machine.settings.get(k.CONF_WEAR_PRICE)
            if closed is not None:
                parts = job_cost_parts(
                    closed,
                    options,
                    machine.kind,
                    closed.pop("kg_price", price_kg),
                    wear_price=wear_price,
                    electricity_price=elec_price,
                )
                closed["cost"] = parts["total"]
                closed["cost_material"] = parts["material"]
                closed["cost_energy"] = parts["energy"]
                closed["cost_wear"] = parts["wear"]
                self.auto["ended"][machine.id] = now.isoformat()
                self._fire_job_event(machine, closed)
                await self._notify_job(machine, closed)
            job = self.data["open"].get(machine.id)
            # While it prepares, the weights may still be the previous job's.
            if job and view["state"] in k.ACTIVE_STATES and view["state"] != k.STATE_PREPARING:
                weights = weight_state.attributes if weight_state else {}
                if used_price := job_kg_price(view["units"], weights, stock_rows):
                    job["kg_price"] = used_price  # kept: the spools may be gone once the job ends
            job_price = job.get("kg_price", price_kg) if job else price_kg
            if job and await self._notify_trouble(machine, job, view, silent=not open_before):
                changed = True
            shortage = self._filament_shortage(job, view, weight_state)
            view["filament_shortage"] = shortage
            if job and shortage and not job.get("shortage_told"):
                told = True
                if options[k.CONF_NOTIFY_LOW_STOCK] or options[k.CONF_NOTIFY_ERROR]:
                    title, message = notify_text(
                        self.hass.config.language,
                        "shortage",
                        machine=machine.name,
                        job=job.get("name") or "",
                        needed=shortage["needed_g"],
                        available=shortage["available_g"],
                    )
                    told = await self._notify(title, message, self._picture(machine), critical=True)
                if told:
                    job["shortage_told"] = True
                    changed = True
            view["job_started"] = job["start"] if job else None
            so_far = job and {
                **job,
                "duration_s": (now - (dt_util.parse_datetime(job["start"]) or now)).total_seconds(),
            }
            live_parts = (
                job_cost_parts(so_far, options, machine.kind, job_price, wear_price, elec_price) if so_far else None
            )
            view["job_cost"] = live_parts["total"] if live_parts else None
            view["job_cost_parts"] = (
                {key: live_parts[key] for key in ("material", "energy", "wear")} if live_parts else None
            )
            view["job_cost_total"] = (
                expected_cost(so_far, view, options, job_price, wear_price, elec_price) if so_far else None
            )
            view["hours"] = round(self.data["hours"].get(machine.id, 0) / 3600, 1)
            view["jobs_done"] = self.data["job_counts"].get(machine.id, 0)
            if not view["hidden"] and suggest_tasks(self.data, view, now):
                changed = True
        await self._automations(views, now)
        await self._notify_stock(stock_rows, options, now)
        self.view = self._build(views, stock_rows, options, now)
        await self._notify_upkeep(self.view["tasks"], {v["id"] for v in views if not v["hidden"]}, options, now)
        if changed:
            self._save_soon()
        elif self.data["open"]:  # the hours and the energy grow without any other change
            self._save_soon(k.SAVE_INTERVAL_S)
        async_dispatcher_send(self.hass, k.SIGNAL_UPDATE)

    def _build(
        self, views: list[dict[str, Any]], stock_rows: list[dict[str, Any]], options: dict[str, Any], now: datetime
    ) -> dict[str, Any]:
        jobs = self.data["jobs"]
        shown = [v for v in views if not v["hidden"]]
        shown_ids = {v["id"] for v in shown}
        names = {v["id"]: v["name"] for v in views}
        heads = {(v["id"], h["ref"]): h for v in views for h in v.get("heads", []) if h["ref"]}
        tasks = []
        for task in self.data["tasks"]:
            head = heads.get((task["machine"], task.get("head")))
            status = task_status(task, self.data, now, head)
            status["machine_name"] = names.get(task["machine"], "")
            if head:
                status["slot"] = head["slot"]
            tasks.append(status)
        low = float(options[k.CONF_LOW_STOCK_GRAMS])
        alerts = (
            [
                {
                    "kind": "machine",
                    "machine": v["id"],
                    "name": v["name"],
                    "state": v["state"],
                    "text": v["error"] or v["status_text"],
                }
                for v in shown
                if v["state"] in k.ALERT_STATES or v["has_error"]
            ]
            + [
                {
                    "kind": "shortage",
                    "machine": v["id"],
                    "name": v["name"],
                    "needed_g": v["filament_shortage"]["needed_g"],
                    "available_g": v["filament_shortage"]["available_g"],
                    "slot": v["filament_shortage"]["slot"],
                }
                for v in shown
                if v.get("filament_shortage")
            ]
            + [
                {
                    "kind": "task",
                    "machine": t["machine"],
                    "name": t["machine_name"],
                    "task": t["id"],
                    "slot": t.get("slot"),
                    "key": t["key"],
                    "text": t["name"],
                }
                for t in tasks
                if t["state"] == "overdue" and t["machine"] in shown_ids
            ]
        )
        today = start_of_day(now)
        starts = {
            "today": today,
            "hours24": now - timedelta(hours=24),
            "week": last_days(now, 7),
            "month": start_of_month(now),
            "days30": last_days(now, 30),
        }
        # Send the same bounded set used for stats; a busy machine can exceed 100 jobs.
        earliest = min(starts.values())
        recent = [j for j in jobs if (end := dt_util.parse_datetime(j.get("end") or "")) and earliest <= end <= now]
        # Bounded: short laser jobs add up quickly.
        sent = list(reversed(recent[-MAX_SENT_JOBS:]))
        if sent == (before := self.view.get("jobs")):
            sent = before  # the same list as long as nothing changed in it: websocket.py does not send it again
        timeline = [j for j in jobs if (dt_util.parse_datetime(j.get("end") or "") or now) >= today]
        timeline += [{**j, "end": None, "result": "running"} for j in self.data["open"].values()]
        resin_machines = {v["id"] for v in views if v["kind"] == k.KIND_RESIN}
        return {
            "version": k.VERSION,
            "now": now.isoformat(),
            "currency": self.hass.config.currency,
            "options": {key: options[key] for key in k.DEFAULTS if key != k.CONF_MACHINES},
            "machine_settings": options[k.CONF_MACHINES],
            "machines": views,
            "stock": stock_rows,
            "low_stock": [r for r in stock_rows if low_stock(r, low)],
            "jobs": sent,
            "timeline": timeline,
            "period_starts": {key: start.isoformat() for key, start in starts.items()},
            "stats": {key: period_stats(recent, start, resin_machines) for key, start in starts.items()},
            "tasks": sorted(tasks, key=lambda t: -t["ratio"]),
            "alerts": alerts,
            "running": len([v for v in shown if v["state"] in k.ACTIVE_STATES]),
        }

    # ── Automations ──

    async def _automations(self, views: list[dict[str, Any]], now: datetime) -> None:
        options = self.options
        auto = self.auto
        before = repr(auto)
        by_id = {m.id: m for m in self.machines}
        for view in views:
            machine = by_id[view["id"]]
            enabled = machine.settings.get(k.CONF_AUTO_OFF, options[k.CONF_AUTO_OFF])
            ended = dt_util.parse_datetime(auto["ended"].get(view["id"]) or "")
            if ended is None or view["state"] in k.ACTIVE_STATES or not enabled or "switch" not in machine.entities:
                if ended is not None and (view["state"] in k.ACTIVE_STATES or not enabled):
                    del auto["ended"][view["id"]]
                continue
            if self.hass.states.is_state(machine.entities["switch"], "off"):
                # Cut by hand meanwhile: nothing left to do, or the plug would go off at its next start.
                del auto["ended"][view["id"]]
                continue
            cool = cooled_down(self.hass, machine, float(options[k.CONF_AUTO_OFF_TEMP]))
            if now - ended >= timedelta(minutes=float(options[k.CONF_AUTO_OFF_DELAY])) and cool:
                del auto["ended"][view["id"]]
                if view["switch_on"]:
                    await self._call("switch", "turn_off", machine.entities["switch"])
        extractors = [m for m in self.machines if m.kind == k.KIND_EXTRACTOR and "switch" in m.entities]
        aq_limit = float(options.get(k.CONF_AIR_QUALITY_THRESHOLD) or 0)
        air_bad = aq_limit > 0 and any(v.get("air_quality") is not None and v["air_quality"] >= aq_limit for v in views)
        needs = options[k.CONF_EXTRACTOR_FOLLOW] and (
            air_bad
            or any(
                v["state"] == k.STATE_RUNNING
                and (v["kind"] == k.KIND_LASER or by_id[v["id"]].settings.get("needs_extraction"))
                for v in views
            )
        )
        until = dt_util.parse_datetime(auto["extract_until"] or "")
        if needs:
            auto["extract_until"] = (now + timedelta(minutes=float(options[k.CONF_EXTRACTOR_DELAY]))).isoformat()
            for m in extractors:
                if self.hass.states.is_state(m.entities["switch"], "off") and m.id not in auto["extractors_on"]:
                    await self._call("switch", "turn_on", m.entities["switch"])
                    auto["extractors_on"].append(m.id)
        elif until is not None and now >= until:
            auto["extract_until"] = None
            for m in extractors:
                if m.id in auto["extractors_on"]:
                    await self._call("switch", "turn_off", m.entities["switch"])
            auto["extractors_on"].clear()
        if repr(auto) != before:
            self._save_soon()

    async def _call(self, domain: str, service: str, entity_id: str) -> None:
        try:
            await self.hass.services.async_call(domain, service, {"entity_id": entity_id}, blocking=False)
        except Exception:  # noqa: BLE001 - an automation must never stop the evaluation
            _LOGGER.exception("Could not call %s.%s on %s", domain, service, entity_id)

    # ── Notifications ──

    async def _notify(
        self, title: str, message: str, data: dict[str, Any] | None = None, *, critical: bool = False
    ) -> bool:
        """Send a notification; False when the quiet hours hold it back."""
        target = str(self.options[k.CONF_NOTIFY] or "").strip()
        if not target:
            return True
        if in_quiet_hours(self.options, dt_util.utcnow()) and not (
            critical and self.options[k.CONF_QUIET_ALLOW_ERRORS]
        ):
            return False
        domain, _, service = target.partition(".")
        if not service:
            domain, service = "notify", domain
        try:
            await self.hass.services.async_call(
                domain,
                service,
                {"title": title, "message": message, **({"data": data} if data else {})},
                blocking=False,
            )
        except Exception:  # noqa: BLE001
            _LOGGER.exception("Could not send the notification with %s", target)
        return True

    async def _notify_job(self, machine: Machine, job: dict[str, Any]) -> None:
        options = self.options
        failed = job["result"] == "failed"
        if (failed and not options[k.CONF_NOTIFY_ERROR]) or (not failed and not options[k.CONF_NOTIFY_END]):
            return
        if job["result"] == "cancelled":
            return
        title, message = notify_text(
            self.hass.config.language,
            "failed" if failed else "finished",
            machine=machine.name,
            job=job.get("name") or "",
        )
        if not failed:
            details: list[str] = []
            if (duration := job.get("duration_s") or 0) >= 60:
                details.append(_format_duration(duration))
            if (cost := job.get("cost")) is not None and cost > 0:
                details.append(f"{cost:.2f} {self.hass.config.currency}")
            if details:
                message = f"{message} ({' · '.join(details)})"
        await self._notify(title, message, self._picture(machine), critical=failed)

    @staticmethod
    def _picture(machine: Machine) -> dict[str, Any] | None:
        camera = machine.entities.get("camera")
        return {"image": f"/api/camera_proxy/{camera}"} if camera else None

    async def _notify_trouble(
        self, machine: Machine, job: dict[str, Any], view: dict[str, Any], silent: bool = False
    ) -> bool:
        """Tell once a pause or an error in the middle of a job; True when what was told changed.

        `silent`: a job just seen, whose warnings were there before it.
        """
        state = view["state"]
        if state not in k.ACTIVE_STATES:  # offline for a while: nothing new is known
            return False
        told: list[str] = job.get("told", [])
        paused = state == k.STATE_PAUSED
        warned = view["has_error"] and not view["cancelled"]
        now_told = [key for key, on in (("paused", paused), ("error", warned)) if on]
        if now_told == told:
            return False
        job["told"] = now_told
        asked = self._paused_here.pop(machine.id, None) if paused else None
        by_hand = asked is not None and dt_util.utcnow() - asked < PAUSE_ANSWER
        new = [key for key in now_told if key not in told]
        # A pause often comes with its error: one notification for both.
        if silent or not new or "paused" in told or not self.options[k.CONF_NOTIFY_ERROR]:
            return True
        if new == ["paused"] and by_hand:
            return True
        title, message = notify_text(self.hass.config.language, new[0], machine=machine.name, job=job.get("name") or "")
        await self._notify(
            title, f"{message} {view['error']}" if view["error"] else message, self._picture(machine), critical=True
        )
        return True

    async def _notify_stock(self, rows: list[dict[str, Any]], options: dict[str, Any], now: datetime) -> None:
        if not options[k.CONF_NOTIFY_LOW_STOCK]:
            return
        sent = self.data.setdefault("low_sent", {})
        low = float(options[k.CONF_LOW_STOCK_GRAMS])
        for row in rows:
            identity = row.get("spool_id") or row["name"]
            key = f"{row['source']}:{row['entity_id']}:{identity}"
            # Before 1.8.0 SpoolTracker's spools were Filament Manager's: do not tell them again.
            if row["source"] == "spooltracker" and (
                told := sent.pop(f"filament_manager:{key.partition(':')[2]}", None)
            ):
                sent.setdefault(key, told)
            # An empty spool is not "low" in the panel, but it still deserves a notification.
            grams = row["remaining_g"]
            if grams is None or grams >= low:
                sent.pop(key, None)
                continue
            last = dt_util.parse_datetime(sent.get(key) or "")
            if last is not None and now - last < LOW_STOCK_REPEAT:
                continue
            title, message = notify_text(
                self.hass.config.language, "low_stock", name=row["name"], grams=round(row["remaining_g"])
            )
            if await self._notify(title, message):  # held back by the quiet hours: told once they end
                sent[key] = now.isoformat()
            self._save_soon()

    # ── Actions from the panel ──

    async def async_action(self, machine_id: str, action: str) -> None:
        machine = next((m for m in self.machines if m.id == machine_id), None)
        if machine is None:
            raise KeyError(machine_id)
        ents = machine.entities
        if action in ("pause", "resume", "stop") and action in ents:
            if action == "pause":
                self._paused_here[machine_id] = dt_util.utcnow()
            await self.hass.services.async_call("button", "press", {"entity_id": ents[action]}, blocking=True)
        elif action == "light" and "light" in ents:
            await self.hass.services.async_call("light", "toggle", {"entity_id": ents["light"]}, blocking=True)
        elif action in ("power_on", "power_off") and "switch" in ents:
            await self.hass.services.async_call(
                "switch",
                "turn_on" if action == "power_on" else "turn_off",
                {"entity_id": ents["switch"]},
                blocking=True,
            )
        else:
            raise ValueError(action)
        self._debounce.async_schedule_call()

    def _head_hours(self, machine_id: str, ref: str) -> float:
        machine = next((m for m in self.machines if m.id == machine_id), None)
        if machine:
            for head in rack_heads(self.hass, machine):
                if head["ref"] == ref and head["hours"] is not None:
                    return head["hours"]
        raise ValueError("Head counter unavailable")

    async def async_task(self, op: str, payload: dict[str, Any]) -> None:
        now = dt_util.utcnow()
        tasks: list[dict[str, Any]] = self.data["tasks"]
        if op == "add":
            mid = payload["machine"]
            ref = payload.get("head")
            hours = payload.get("every_hours")
            task = new_task(
                mid,
                "check_nozzle" if ref else None,
                payload.get("name") or "",
                hours,
                payload.get("every_jobs"),
                payload.get("every_days"),
                self.data,
                now,
            )
            if not has_interval(task):
                raise ValueError("Expected an interval in hours, jobs or days")
            if ref:
                if not hours or not isfinite(hours) or hours <= 0 or task["every_jobs"] or task["every_days"]:
                    raise ValueError("Expected a positive interval in hours")
                if any(t.get("head") == ref and t["machine"] == mid for t in tasks):
                    raise ValueError("Head already tracked")
                task.update(head=ref, hours_at=self._head_hours(mid, ref))
            tasks.append(task)
        else:
            task = next((t for t in tasks if t["id"] == payload["id"]), None)
            if task is None:
                raise KeyError(payload["id"])
            if op == "done":
                hours = self._head_hours(task["machine"], task["head"]) if task.get("head") else None
                mark_done(task, self.data, now, hours)
            elif op == "delete":
                tasks.remove(task)
            elif op == "update":
                if task.get("head"):
                    raise ValueError("Head reminders require a new baseline")
                keys = ("name", "every_hours", "every_jobs", "every_days")
                changes = {key: payload[key] for key in keys if key in payload}
                if not has_interval({**task, **changes}):
                    raise ValueError("Expected an interval in hours, jobs or days")
                task.update(changes)
        await self._save_now()
        await self.async_refresh()

    @staticmethod
    def _filament_shortage(
        job: dict[str, Any] | None, view: dict[str, Any], weight_state: Any
    ) -> dict[str, Any] | None:
        """The spool that lacks the most for what is left to print, None when they all have enough."""
        # While it prepares, the weights may still be the previous job's.
        if not job or view["state"] not in k.ACTIVE_STATES or view["state"] == k.STATE_PREPARING:
            return None
        if view["kind"] != k.KIND_PRINTER:
            return None
        planned = job.get("planned_g")
        if not planned or planned <= 0:
            return None
        # What the spools hold goes down as the job prints: compare it with what is left to print, not the whole job.
        to_print = 1 - min(100.0, max(0.0, view.get("progress") or 0)) / 100
        weights = weight_state.attributes if weight_state else {}
        slots = [s for u in view.get("units", []) for s in u.get("slots", []) if not s.get("empty")]
        worst: dict[str, Any] | None = None
        matched = False
        for slot in slots:
            wk = slot.get("weight_key")
            if not wk or wk not in weights:
                continue
            matched = True
            needed = (finite(weights.get(wk)) or 0) * to_print
            avail = slot.get("grams")
            if needed and avail is not None and needed > avail:
                deficit = needed - avail
                if worst is None or deficit > worst["_deficit"]:
                    worst = {
                        "needed_g": round(needed, 1),
                        "available_g": round(avail, 1),
                        "slot": slot.get("name") or slot.get("material") or "",
                        "_deficit": deficit,
                    }
        if not matched:
            active = [s for s in slots if s.get("active") and s.get("grams") is not None]
            if len(active) == 1:
                slot = active[0]
                left_needed = planned * to_print
                if left_needed > slot["grams"]:
                    worst = {
                        "needed_g": round(left_needed, 1),
                        "available_g": round(slot["grams"], 1),
                        "slot": slot.get("name") or slot.get("material") or "",
                    }
        if worst is not None:
            worst.pop("_deficit", None)
        return worst

    def _fire_job_event(self, machine: Machine, job: dict[str, Any]) -> None:
        if job["result"] not in ("finished", "failed"):
            return
        event_type = k.EVENT_JOB_FINISHED if job["result"] == "finished" else k.EVENT_JOB_FAILED
        self.hass.bus.async_fire(
            event_type,
            {
                "machine_id": machine.id,
                "machine_name": machine.name,
                "job_id": job["id"],
                "job_name": job.get("name", ""),
                "duration_s": job.get("duration_s", 0),
                "material_g": job.get("material_g"),
                "material_unit": job.get("material_unit", "g"),
                "energy_kwh": job.get("energy_kwh"),
                "cost": job.get("cost"),
                "result": job["result"],
            },
        )

    async def _notify_upkeep(
        self, tasks: list[dict[str, Any]], shown_ids: set[str], options: dict[str, Any], now: datetime
    ) -> None:
        sent = self.data.setdefault("upkeep_sent", {})
        fired: list[str] = self.data.setdefault("upkeep_fired", [])  # stored: a restart does not fire them again
        overdue = [t for t in tasks if t["state"] == "overdue" and t["machine"] in shown_ids]
        overdue_ids = {t["id"] for t in overdue}
        for task_id in list(sent):
            if task_id not in overdue_ids:
                sent.pop(task_id, None)
        fired[:] = [task_id for task_id in fired if task_id in overdue_ids]
        for task in overdue:
            tid = task["id"]
            last = dt_util.parse_datetime(sent.get(tid) or "")
            task_label = task.get("name") or task.get("key") or ""
            if tid not in fired:
                fired.append(tid)
                self._save_soon()
                self.hass.bus.async_fire(
                    k.EVENT_UPKEEP_DUE,
                    {
                        "task_id": tid,
                        "machine_id": task["machine"],
                        "machine_name": task.get("machine_name", ""),
                        "task_name": task_label,
                    },
                )
            if not options[k.CONF_NOTIFY_UPKEEP] or (last is not None and now - last < LOW_STOCK_REPEAT):
                continue
            title, message = notify_text(
                self.hass.config.language,
                "upkeep_due",
                machine=task.get("machine_name", ""),
                task=task_label,
            )
            if await self._notify(title, message):  # held back by the quiet hours: told once they end
                sent[tid] = now.isoformat()
                self._save_soon()

    async def async_job(self, op: str, payload: dict[str, Any]) -> None:
        jobs: list[dict[str, Any]] = self.data["jobs"]
        if op == "add":
            machine = next((m for m in self.machines if m.id == payload["machine"]), None)
            if machine is None:
                raise KeyError(payload["machine"])
            duration_s = round(float(payload.get("duration_min") or 0) * 60)
            end = dt_util.parse_datetime(payload.get("end") or "") or dt_util.utcnow()
            if end.tzinfo is None:
                end = end.replace(tzinfo=dt_util.get_default_time_zone())
            start = end - timedelta(seconds=duration_s)
            material_g = payload.get("material_g")
            note = str(payload.get("note") or "").strip()[:200]
            job: dict[str, Any] = {
                "id": uuid.uuid4().hex[:12],
                "machine": machine.id,
                "name": str(payload.get("name") or "").strip(),
                "start": start.isoformat(),
                "end": end.isoformat(),
                "duration_s": duration_s,
                "result": payload.get("result") or "finished",
                "energy_kwh": payload.get("energy_kwh"),
                "material_g": material_g,
                "manual": True,
            }
            if machine.kind == k.KIND_RESIN and material_g is not None:
                job["material_unit"] = "ml"
            if note:
                job["note"] = note
            if payload.get("cost") is not None:
                job["cost"] = round(float(payload["cost"]), 4)
            else:
                options = self.options
                price_kg = kg_price(stock(self.hass, options[k.CONF_SOURCES]), float(options[k.CONF_FILAMENT_PRICE]))
                parts = job_cost_parts(
                    job,
                    options,
                    machine.kind,
                    price_kg,
                    wear_price=machine.settings.get(k.CONF_WEAR_PRICE),
                    electricity_price=self._electricity_price(options),
                )
                job["cost"] = parts["total"]
                job["cost_material"] = parts["material"]
                job["cost_energy"] = parts["energy"]
                job["cost_wear"] = parts["wear"]
            jobs.append(job)
            jobs.sort(key=lambda item: item.get("end") or "")
            del jobs[: -k.HISTORY_MAX]
            self.data["job_counts"][machine.id] = self.data["job_counts"].get(machine.id, 0) + 1
            self.data["hours"][machine.id] = self.data["hours"].get(machine.id, 0) + duration_s
        else:
            job = next((j for j in jobs if j.get("id") == payload["id"]), None)
            if job is None:
                raise KeyError(payload["id"])
            if op == "delete":
                jobs.remove(job)
                mid = job.get("machine")
                if mid and self.data["job_counts"].get(mid, 0) > 0:
                    self.data["job_counts"][mid] -= 1
                if mid and job.get("manual"):  # its hours were added with it; a recorded job's were really run
                    self.data["hours"][mid] = max(0, self.data["hours"].get(mid, 0) - (job.get("duration_s") or 0))
            elif op == "update":
                if "result" in payload:
                    job["result"] = payload["result"]
                if "name" in payload:
                    job["name"] = payload["name"].strip()
                if "note" in payload:
                    note = payload["note"].strip()[:200]
                    if note:
                        job["note"] = note
                    else:
                        job.pop("note", None)
                if "cost" in payload and payload["cost"] is not None:
                    correct_cost(job, float(payload["cost"]))
        await self._save_now()
        await self.async_refresh()

    async def async_forget_machine(self, machine_id: str) -> None:
        """Drop stored state for a deleted manual machine while keeping its past jobs."""
        removed = {t["id"] for t in self.data.get("tasks", []) if t.get("machine") == machine_id}
        self.data["tasks"] = [t for t in self.data.get("tasks", []) if t.get("machine") != machine_id]
        sent = self.data.get("upkeep_sent")
        if isinstance(sent, dict):
            for tid in removed:
                sent.pop(tid, None)
        fired = self.data.get("upkeep_fired")
        if isinstance(fired, list):
            fired[:] = [tid for tid in fired if tid not in removed]
        for key in ("open", "hours", "job_counts", "last"):
            self.data.get(key, {}).pop(machine_id, None)
        seeded = self.data.get("seeded")
        if isinstance(seeded, list) and machine_id in seeded:
            seeded.remove(machine_id)
        self.auto.get("ended", {}).pop(machine_id, None)
        extractors_on = self.auto.get("extractors_on")
        if isinstance(extractors_on, list) and machine_id in extractors_on:
            extractors_on.remove(machine_id)
        await self._save_now()

    def diagnostics(self) -> dict[str, Any]:
        return {
            "machines": [
                {
                    "id": m.id,
                    "kind": m.kind,
                    "integration": m.integration,
                    "model": m.model,
                    "roles": sorted(m.entities),
                }
                for m in self.machines
            ],
            "jobs": len(self.data.get("jobs", [])),
            "open": list(self.data.get("open", {})),
            "tasks": len(self.data.get("tasks", [])),
        }
