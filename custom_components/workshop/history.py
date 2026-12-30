"""Jobs and their cost, machine hours, and the upkeep tasks that follow them."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta
from typing import Any

from homeassistant.util import dt as dt_util

from . import const as k

COST_PARTS = ("cost_material", "cost_energy", "cost_wear")


def job_cost_parts(
    job: dict[str, Any],
    options: dict[str, Any],
    kind: str,
    kg_price: float | None = None,
    wear_price: float | None = None,
    electricity_price: float | None = None,
) -> dict[str, float]:
    """Material, energy, wear and total cost of a job, in the currency of Home Assistant."""
    active_s = max(0, (job.get("duration_s") or 0) - (job.get("paused_s") or 0))
    hours = active_s / 3600
    material = 0.0
    if job.get("material_g") is not None:
        if kind == k.KIND_RESIN:  # millilitres
            material = job["material_g"] / 1000 * float(options[k.CONF_RESIN_PRICE])
        else:
            material = job["material_g"] / 1000 * float(kg_price or options[k.CONF_FILAMENT_PRICE])
    elec_rate = float(options[k.CONF_ELECTRICITY_PRICE]) if electricity_price is None else float(electricity_price)
    wear_rate = float(options[k.CONF_WEAR_PRICE]) if wear_price is None else float(wear_price)
    energy = (job.get("energy_kwh") or 0) * elec_rate
    wear = hours * wear_rate if kind in k.MACHINE_KINDS else 0.0
    return {
        "material": round(material, 4),
        "energy": round(energy, 4),
        "wear": round(wear, 4),
        "total": round(material + energy + wear, 4),
    }


def job_cost(
    job: dict[str, Any],
    options: dict[str, Any],
    kind: str,
    kg_price: float | None = None,
    **rates: float | None,
) -> float:
    """Material + energy + wear of a job, in the currency of Home Assistant."""
    return job_cost_parts(job, options, kind, kg_price, **rates)["total"]


def correct_cost(job: dict[str, Any], cost: float) -> None:
    """Give a job the cost typed by the user, its breakdown kept in proportion (dropped when there was none)."""
    before = sum(job.get(key) or 0 for key in COST_PARTS)
    for key in COST_PARTS:
        if before > 0:
            job[key] = round((job.get(key) or 0) * cost / before, 4)
        else:
            job.pop(key, None)
    job["cost"] = round(cost, 4)


def expected_cost(
    job: dict[str, Any],
    machine: dict[str, Any],
    options: dict[str, Any],
    kg_price: float | None = None,
    wear_price: float | None = None,
    electricity_price: float | None = None,
) -> float | None:
    """The cost of a job once finished, from the slicer's weight and the time left; None while it cannot be told."""
    left, spent = machine.get("remaining_min"), job.get("duration_s") or 0
    # Too early, the heating would weigh too much in the energy still to come.
    if job.get("planned_g") is None or left is None or spent <= 0 or (machine.get("progress") or 0) < 5:
        return None
    total = spent + left * 60
    whole = {
        "duration_s": total,
        "material_g": job["planned_g"],
        "energy_kwh": (job.get("energy_kwh") or 0) * total / spent,
    }
    return job_cost(
        whole, options, machine["kind"], kg_price, wear_price=wear_price, electricity_price=electricity_price
    )


class Tracker:
    """Opens a job when a machine starts, closes it when it ends; counts machine hours and energy."""

    def __init__(self, data: dict[str, Any]) -> None:
        self.data = data
        data.setdefault("jobs", [])
        data.setdefault("open", {})
        data.setdefault("hours", {})
        data.setdefault("job_counts", {})
        data.setdefault("tasks", [])
        data.setdefault("last", {})

    def update(
        self,
        machine: dict[str, Any],
        energy_kwh: float | None,
        weight: float | None,
        now: datetime,
        planned: bool = False,
    ) -> dict[str, Any] | None:
        """Follow one machine; returns the job just closed, if any. `planned`: `weight` is the whole job's."""
        mid, state = machine["id"], machine["state"]
        last = self.data["last"].get(mid)
        self.data["last"][mid] = {"state": state, "at": now.isoformat()}
        active = state in k.ACTIVE_STATES
        job = self.data["open"].get(mid)
        if state == k.STATE_OFFLINE and job is not None:
            # Lost in the middle of a job: it goes on when the machine comes back, unless it stays away too long.
            since = dt_util.parse_datetime(job.setdefault("offline_since", now.isoformat())) or now
            if (now - since).total_seconds() < k.OFFLINE_GRACE_S:
                return None
            return self._close(mid, job, state, machine, energy_kwh, weight, since)
        if job is not None:
            job.pop("offline_since", None)
            if not machine.get("cancelled"):
                job.pop("old_code", None)
            elif not job.get("old_code"):  # told for a few seconds only, sometimes before the job is over
                job["cancelled"] = True
        if active and last and last["state"] in k.ACTIVE_STATES:
            prev = dt_util.parse_datetime(last["at"])
            gap = 0.0 if prev is None else min(max(0.0, (now - prev).total_seconds()), k.MAX_GAP_S)
            if state == k.STATE_RUNNING:
                self.data["hours"][mid] = self.data["hours"].get(mid, 0) + gap
            elif job is not None and state == k.STATE_PAUSED and last["state"] == k.STATE_PAUSED:
                job["paused_s"] = job.get("paused_s", 0.0) + gap
            if job is not None and machine.get("power_w") is not None and energy_kwh is None:
                job["energy_kwh"] = (job.get("energy_kwh") or 0) + machine["power_w"] * gap / 3_600_000
        if active and job is None:
            job = {
                "id": uuid.uuid4().hex[:12],
                "machine": mid,
                "name": machine.get("job") or "",
                "start": now.isoformat(),
                "energy_start": energy_kwh,
                "energy_kwh": None if energy_kwh is not None else 0.0,
            }
            if machine.get("cancelled"):  # still the code of the job before
                job["old_code"] = True
            self.data["open"][mid] = job
            return None
        if job is not None and active:
            if machine.get("job"):
                job["name"] = machine["job"]
            if weight is not None and planned:
                job["planned_g"] = weight
                # While it prepares, the progress may still be the previous job's.
                # A cancelled job can fall back to 0 % just before its end is known: what was used stays used.
                progress = machine.get("progress")
                if state != k.STATE_PREPARING and progress is not None and (progress or not job.get("material_g")):
                    job["material_g"] = round(weight * progress / 100, 2)
                else:
                    job.setdefault("material_g", 0.0)
            elif weight is not None:
                job["material_g"] = weight
            if job.get("energy_start") is not None and energy_kwh is not None:
                job["energy_kwh"] = max(0.0, energy_kwh - job["energy_start"])
            return None
        if job is not None and not active:
            return self._close(mid, job, state, machine, energy_kwh, weight, now)
        return None

    def _close(
        self,
        mid: str,
        job: dict[str, Any],
        state: str,
        machine: dict[str, Any],
        energy_kwh: float | None,
        weight: float | None,
        end: datetime,
    ) -> dict[str, Any] | None:
        """End a job at `end`; returns it, or None for a blip too short to be a job."""
        del self.data["open"][mid]
        job.pop("offline_since", None)
        start = dt_util.parse_datetime(job["start"]) or end
        job["end"] = end.isoformat()
        job["duration_s"] = round((end - start).total_seconds())
        if job.get("paused_s"):
            job["paused_s"] = round(job["paused_s"])
        else:
            job.pop("paused_s", None)
        old_code = job.pop("old_code", False)
        job["result"] = (
            "cancelled"
            if job.pop("cancelled", False) or (machine.get("cancelled") and not old_code)
            else "failed"
            if state in (k.STATE_FAILED, k.STATE_ERROR)
            else "finished"
            if state == k.STATE_FINISHED or (machine.get("progress") or 0) >= 99
            else "cancelled"
        )
        if job.get("energy_start") is not None and energy_kwh is not None:
            job["energy_kwh"] = max(0.0, energy_kwh - job["energy_start"])
        job.pop("energy_start", None)
        job.pop("told", None)
        job.pop("shortage_told", None)
        planned = job.pop("planned_g", None)
        if planned is not None and job["result"] == "finished":
            job["material_g"] = planned
        if weight is not None and job.get("material_g") is None:
            job["material_g"] = weight
        if machine.get("kind") == k.KIND_RESIN and job.get("material_g") is not None:
            job["material_unit"] = "ml"
        if job["duration_s"] < 60:  # a blip of the status, not a job
            return None
        self.data["job_counts"][mid] = self.data["job_counts"].get(mid, 0) + 1
        self.data["jobs"].append(job)
        del self.data["jobs"][: -k.HISTORY_MAX]
        return job


# ── Upkeep ──

# Tasks suggested for a new machine, by kind: (key, every_hours, every_jobs, every_days). Their names are
# translated by the panel; a task added by hand has its own name.
SUGGESTED: dict[str, tuple[tuple[str, float | None, int | None, int | None], ...]] = {
    k.KIND_PRINTER: (
        ("lubricate_rails", 200, None, None),
        ("clean_plate", None, 10, None),
        ("check_nozzle", 300, None, None),
    ),
    k.KIND_RESIN: (("replace_fep", None, 30, None), ("clean_vat", None, 10, None)),
    k.KIND_LASER: (("clean_lens", 20, None, None), ("check_belts", 100, None, None)),
    k.KIND_CNC: (("check_brushes", 300, None, None), ("clean_rails", 50, None, None)),
    k.KIND_EXTRACTOR: (("replace_filter", None, None, 90),),
    k.KIND_DRYER: (("replace_desiccant", None, None, 60),),
}


def suggest_tasks(data: dict[str, Any], machine: dict[str, Any], now: datetime) -> bool:
    """Add the suggested tasks of a machine seen for the first time; True when tasks were added."""
    seeded = data.setdefault("seeded", [])
    if machine["id"] in seeded:
        return False
    seeded.append(machine["id"])
    for key, hours, jobs, days in SUGGESTED.get(machine["kind"], ()):
        data["tasks"].append(new_task(machine["id"], key, None, hours, jobs, days, data, now))
    return True


def new_task(
    machine_id: str,
    key: str | None,
    name: str | None,
    hours: float | None,
    jobs: int | None,
    days: int | None,
    data: dict[str, Any],
    now: datetime,
) -> dict[str, Any]:
    return {
        "id": uuid.uuid4().hex[:12],
        "machine": machine_id,
        "key": key,
        "name": name,
        "every_hours": hours,
        "every_jobs": jobs,
        "every_days": days,
        "done_at": now.isoformat(),
        "hours_at": data["hours"].get(machine_id, 0) / 3600,
        "jobs_at": data["job_counts"].get(machine_id, 0),
        "log": [],
    }


def has_interval(task: dict[str, Any]) -> bool:
    return any((task.get(key) or 0) > 0 for key in ("every_hours", "every_jobs", "every_days"))


def task_status(
    task: dict[str, Any], data: dict[str, Any], now: datetime, head: dict[str, Any] | None = None
) -> dict[str, Any]:
    """How far a task is towards its due point (1 = due), what is left, and its state."""
    mid = task["machine"]
    ratios: list[tuple[float, str, float]] = []
    if task.get("every_hours"):
        hours = data["hours"].get(mid, 0) / 3600
        if task.get("head"):
            hours = head["hours"] if head and head["ref"] == task["head"] else None
            if hours is None or hours < task["hours_at"]:
                return {**task, "ratio": 0, "unit": "hours", "left": None, "state": "offline"}
        used = hours - task["hours_at"]
        ratios.append((used / task["every_hours"], "hours", task["every_hours"] - used))
    if task.get("every_jobs"):
        used = data["job_counts"].get(mid, 0) - task["jobs_at"]
        ratios.append((used / task["every_jobs"], "jobs", task["every_jobs"] - used))
    if task.get("every_days"):
        done = dt_util.parse_datetime(task["done_at"]) or now
        used = (now - done).total_seconds() / 86400
        ratios.append((used / task["every_days"], "days", task["every_days"] - used))
    ratio, unit, left = max(ratios) if ratios else (0.0, "days", 0.0)
    state = "overdue" if ratio >= 1 else "soon" if ratio >= 0.8 else "ok"
    return {**task, "ratio": round(ratio, 3), "unit": unit, "left": round(left, 1), "state": state}


def mark_done(task: dict[str, Any], data: dict[str, Any], now: datetime, head_hours: float | None = None) -> None:
    if task.get("head") and head_hours is None:
        raise ValueError("Head counter unavailable")
    task["log"] = [*task.get("log", []), task["done_at"]][-10:]
    task["done_at"] = now.isoformat()
    task["hours_at"] = head_hours if task.get("head") else data["hours"].get(task["machine"], 0) / 3600
    task["jobs_at"] = data["job_counts"].get(task["machine"], 0)


# ── Statistics ──


def period_stats(jobs: list[dict[str, Any]], since: datetime, resin_machines: set[str] | None = None) -> dict[str, Any]:
    chosen = [j for j in jobs if (dt_util.parse_datetime(j.get("end") or "") or since) >= since]
    finished = len([j for j in chosen if j.get("result") == "finished"])
    failed = len([j for j in chosen if j.get("result") == "failed"])
    ended = finished + failed  # a job stopped by the user is neither a success nor a failure

    def is_resin(job: dict[str, Any]) -> bool:
        return job.get("material_unit") == "ml" or (resin_machines is not None and job.get("machine") in resin_machines)

    # The jobs recorded without a breakdown (before 1.9.0, or a cost typed by hand) are told apart.
    parts = {key: sum(j.get(key) or 0 for j in chosen) for key in COST_PARTS}
    cost = sum(j.get("cost") or 0 for j in chosen)
    return {
        "jobs": len(chosen),
        "finished": finished,
        "failed": failed,
        "success_rate": round(100 * finished / ended) if ended else None,
        "hours": round(sum(j.get("duration_s") or 0 for j in chosen) / 3600, 2),
        "material_g": round(sum(j.get("material_g") or 0 for j in chosen if not is_resin(j)), 1),
        "material_ml": round(sum(j.get("material_g") or 0 for j in chosen if is_resin(j)), 1),
        "energy_kwh": round(sum(j.get("energy_kwh") or 0 for j in chosen), 3),
        "cost": round(cost, 2),
        **{key: round(value, 2) for key, value in parts.items()},
        "cost_other": round(max(0.0, cost - sum(parts.values())), 2),
    }


def start_of_day(now: datetime) -> datetime:
    return dt_util.as_local(now).replace(hour=0, minute=0, second=0, microsecond=0)


def start_of_month(now: datetime) -> datetime:
    return start_of_day(now).replace(day=1)


def last_days(now: datetime, days: int) -> datetime:
    return start_of_day(now) - timedelta(days=days - 1)
