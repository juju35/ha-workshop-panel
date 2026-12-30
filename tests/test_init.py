"""Setting up the entry, its sensors and the panel's WebSocket commands."""

from __future__ import annotations

from datetime import timedelta

import pytest
from homeassistant.core import Context, HomeAssistant, State
from homeassistant.exceptions import HomeAssistantError, Unauthorized
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

from custom_components.workshop.const import (
    CONF_ELECTRICITY_PRICE_ENTITY,
    CONF_NOTIFY,
    CONF_NOTIFY_END,
    CONF_QUIET_ALLOW_ERRORS,
    CONF_QUIET_END,
    CONF_QUIET_START,
    CONF_SOURCES,
    DOMAIN,
    EVENT_JOB_FAILED,
    EVENT_JOB_FINISHED,
)
from custom_components.workshop.history import COST_PARTS
from custom_components.workshop.manager import WorkshopManager, in_quiet_hours


async def _setup(hass: HomeAssistant) -> MockConfigEntry:
    printer = MockConfigEntry(domain="bambu_lab")
    printer.add_to_hass(hass)
    dev = dr.async_get(hass).async_get_or_create(
        config_entry_id=printer.entry_id, identifiers={("bambu_lab", "p1s")}, name="P1S", model="P1S"
    )
    reg = er.async_get(hass)
    for domain, object_id in (
        ("sensor", "p1s_print_status"),
        ("sensor", "p1s_print_progress"),
        ("button", "p1s_pause"),
    ):
        reg.async_get_or_create(domain, "bambu_lab", object_id, suggested_object_id=object_id, device_id=dev.id)
    hass.states.async_set("sensor.p1s_print_status", "printing")
    hass.states.async_set("sensor.p1s_print_progress", "40")
    entry = MockConfigEntry(domain=DOMAIN, title="Workshop", data={})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_setup_sensors_and_unload(hass: HomeAssistant) -> None:
    entry = await _setup(hass)
    running = [s for s in hass.states.async_all("sensor") if s.entity_id.startswith("sensor.workshop")]
    assert {s.entity_id for s in running} >= {"sensor.workshop_machines_running", "sensor.workshop_alerts"}
    assert hass.states.get("sensor.workshop_machines_running").state == "1"
    view = entry.runtime_data.view
    assert view["machines"][0]["state"] == "running"
    assert view["tasks"]  # suggested upkeep tasks of the printer
    assert await hass.config_entries.async_unload(entry.entry_id)


async def _result(client, msg_id: int) -> dict:
    """The answer to one command, past the subscription's events."""
    while True:
        msg = await client.receive_json()
        if msg["id"] == msg_id and msg["type"] == "result":
            return msg


async def test_websocket(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await _setup(hass)
    client = await hass_ws_client(hass)
    await client.send_json({"id": 1, "type": f"{DOMAIN}/subscribe"})
    assert (await client.receive_json())["success"]
    event = await client.receive_json()
    assert event["event"]["machines"][0]["name"] == "P1S"

    await client.send_json({"id": 2, "type": f"{DOMAIN}/settings", "settings": {"electricity_price": 0.2}})
    assert (await _result(client, 2))["success"]
    assert entry.options["electricity_price"] == 0.2

    await client.send_json(
        {
            "id": 3,
            "type": f"{DOMAIN}/machine",
            "settings": {"name": "Laser", "kind": "laser", "entities": {"power": "sensor.laser"}},
        }
    )
    result = await _result(client, 3)
    assert result["success"] and result["result"]["machine"].startswith("manual_")
    await hass.async_block_till_done()

    task = entry.runtime_data.view["tasks"][0]["id"]
    await client.send_json({"id": 4, "type": f"{DOMAIN}/task", "op": "done", "task": task})
    assert (await _result(client, 4))["success"]

    await client.send_json({"id": 5, "type": f"{DOMAIN}/action", "machine": "nope", "action": "pause"})
    assert not (await _result(client, 5))["success"]

    await client.send_json({"id": 6, "type": f"{DOMAIN}/settings", "settings": {"phone_header": "tall"}})
    assert (await _result(client, 6))["success"]
    assert entry.options["phone_header"] == "tall"
    await client.send_json({"id": 7, "type": f"{DOMAIN}/settings", "settings": {"phone_header": "huge"}})
    assert not (await _result(client, 7))["success"]


async def test_jobs_are_sent_only_when_they_change(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await _setup(hass)
    manager = entry.runtime_data
    client = await hass_ws_client(hass)

    async def event() -> dict:
        while (msg := await client.receive_json())["type"] != "event":
            pass
        return msg["event"]

    def job(name: str) -> dict:
        end = dt_util.utcnow().isoformat()
        return {"id": name, "machine": "x", "name": name, "start": end, "end": end, "result": "finished"}

    manager.data["jobs"].append(job("one"))
    await manager.async_refresh()
    await client.send_json({"id": 1, "type": f"{DOMAIN}/subscribe", "changes": True})
    assert [j["name"] for j in (await event())["jobs"]] == ["one"]
    await manager.async_refresh()
    view = await event()
    assert "jobs" not in view and view["machines"] and view["stats"]["today"]["jobs"] == 1
    manager.data["jobs"].append(job("two"))
    await manager.async_refresh()
    assert [j["name"] for j in (await event())["jobs"]] == ["two", "one"]

    # A panel still open from an older version does not ask for the changes: it gets everything each time.
    await client.send_json({"id": 2, "type": f"{DOMAIN}/subscribe"})
    assert len((await event())["jobs"]) == 2
    await manager.async_refresh()
    both = [await event(), await event()]
    assert sorted("jobs" in view for view in both) == [False, True]


async def test_a_price_must_be_a_finite_number(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await _setup(hass)
    client = await hass_ws_client(hass)
    for msg_id, price in enumerate(("inf", "nan", -1), start=1):
        await client.send_json({"id": msg_id, "type": f"{DOMAIN}/settings", "settings": {"filament_price": price}})
        assert not (await _result(client, msg_id))["success"]
    assert "filament_price" not in entry.options


async def test_single_instance(hass: HomeAssistant) -> None:
    await _setup(hass)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] == "abort" and result["reason"] == "single_instance_allowed"


@pytest.mark.parametrize(
    ("saved", "migrated"),
    [
        (["ams", "filament_manager"], ["ams", "filament_manager", "spooltracker"]),
        (["ams", "spoolman"], ["ams", "spoolman"]),  # its spools were hidden with Filament Manager's
        (None, None),
    ],
)
async def test_saved_sources_keep_spooltracker(
    hass: HomeAssistant, saved: list[str] | None, migrated: list[str] | None
) -> None:
    options = {CONF_SOURCES: saved} if saved else {}
    entry = MockConfigEntry(domain=DOMAIN, title="Workshop", data={}, options=options, version=1, minor_version=1)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    assert entry.minor_version == 2
    assert entry.options.get(CONF_SOURCES) == migrated


async def test_hidden_and_deleted_machine_leave_no_ghost_alerts(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await _setup(hass)
    manager = entry.runtime_data
    client = await hass_ws_client(hass)
    await client.send_json(
        {
            "id": 1,
            "type": f"{DOMAIN}/machine",
            "settings": {"name": "Extra", "kind": "printer", "entities": {"status": "sensor.extra_status"}},
        }
    )
    manual_id = (await _result(client, 1))["result"]["machine"]
    await hass.async_block_till_done()
    await manager.async_task("add", {"machine": manual_id, "name": "Oil", "every_days": 1})
    manager.data["tasks"][-1]["done_at"] = (dt_util.utcnow() - timedelta(days=5)).isoformat()
    await manager.async_refresh()
    assert any(a["machine"] == manual_id for a in manager.view["alerts"])
    assert hass.states.get("sensor.workshop_alerts").state == "1"

    await client.send_json({"id": 2, "type": f"{DOMAIN}/machine", "machine": manual_id, "settings": {"hidden": True}})
    assert (await _result(client, 2))["success"]
    await hass.async_block_till_done()
    assert not any(a["machine"] == manual_id for a in manager.view["alerts"])
    assert hass.states.get("sensor.workshop_alerts").state == "0"

    manager.data["hours"][manual_id] = 3600
    manager.data["job_counts"][manual_id] = 2
    await client.send_json({"id": 3, "type": f"{DOMAIN}/machine/delete", "machine": manual_id})
    assert (await _result(client, 3))["success"]
    await hass.async_block_till_done()
    assert not any(t["machine"] == manual_id for t in manager.data["tasks"])
    assert manual_id not in manager.data["hours"]
    assert manual_id not in manager.data["job_counts"]
    assert manual_id not in manager.data["seeded"]


async def test_task_int_validation_and_null_power_threshold(hass: HomeAssistant, hass_ws_client) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass)
    await client.send_json(
        {"id": 1, "type": f"{DOMAIN}/task", "op": "add", "machine": "x", "name": "Oil", "every_days": 1.5}
    )
    assert not (await _result(client, 1))["success"]
    await client.send_json(
        {"id": 2, "type": f"{DOMAIN}/task", "op": "add", "machine": "x", "name": "Nozzle", "every_jobs": 2.5}
    )
    assert not (await _result(client, 2))["success"]
    await client.send_json(
        {
            "id": 3,
            "type": f"{DOMAIN}/machine",
            "settings": {"name": "Laser", "kind": "laser", "power_threshold": None},
        }
    )
    assert (await _result(client, 3))["success"]


async def test_ws_job_update_and_delete(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await _setup(hass)
    manager = entry.runtime_data
    mid = manager.machines[0].id
    manager.data["jobs"].append({"id": "j1", "machine": mid, "name": "Box", "result": "finished", "cost": 1.2})
    manager.data["job_counts"][mid] = 1
    await manager.async_refresh()
    client = await hass_ws_client(hass)
    await client.send_json(
        {"id": 1, "type": f"{DOMAIN}/job", "op": "update", "job": "j1", "result": "failed", "note": "Spaghetti"}
    )
    assert (await _result(client, 1))["success"]
    assert manager.data["jobs"][0]["result"] == "failed" and manager.data["jobs"][0]["note"] == "Spaghetti"
    await client.send_json({"id": 2, "type": f"{DOMAIN}/job", "op": "delete", "job": "j1"})
    assert (await _result(client, 2))["success"]
    assert manager.data["jobs"] == [] and manager.data["job_counts"][mid] == 0
    await client.send_json({"id": 3, "type": f"{DOMAIN}/job", "op": "delete", "job": "missing"})
    assert not (await _result(client, 3))["success"]


async def test_services_and_job_events(hass: HomeAssistant, freezer) -> None:
    pressed = async_mock_service(hass, "button", "press")
    finished = []
    failed = []
    hass.bus.async_listen(EVENT_JOB_FINISHED, lambda ev: finished.append(ev.data))
    hass.bus.async_listen(EVENT_JOB_FAILED, lambda ev: failed.append(ev.data))
    entry = await _setup(hass)
    manager = entry.runtime_data
    mid = manager.machines[0].id
    task_id = manager.view["tasks"][0]["id"]
    await hass.services.async_call(DOMAIN, "mark_task_done", {"task": task_id}, blocking=True)
    await hass.services.async_call(DOMAIN, "machine_action", {"machine": mid, "action": "pause"}, blocking=True)
    assert len(pressed) == 1
    with pytest.raises(HomeAssistantError):
        await hass.services.async_call(DOMAIN, "mark_task_done", {"task": "unknown"}, blocking=True)
    freezer.tick(timedelta(minutes=5))
    hass.states.async_set("sensor.p1s_print_status", "finish")
    await manager.async_refresh()
    await hass.async_block_till_done()
    assert len(finished) == 1 and finished[0]["machine_id"] == mid and len(failed) == 0
    hass.states.async_set("sensor.p1s_print_status", "printing")
    await manager.async_refresh()
    freezer.tick(timedelta(minutes=5))
    hass.states.async_set("sensor.p1s_print_status", "failed")
    await manager.async_refresh()
    await hass.async_block_till_done()
    assert len(failed) == 1


async def test_dynamic_electricity_price_and_shortage_alert(hass: HomeAssistant) -> None:
    sent = async_mock_service(hass, "notify", "phone")
    hass.states.async_set("sensor.tariff", "0.42")
    printer = MockConfigEntry(domain="bambu_lab")
    printer.add_to_hass(hass)
    dev = dr.async_get(hass).async_get_or_create(
        config_entry_id=printer.entry_id, identifiers={("bambu_lab", "p1s")}, name="P1S", model="P1S"
    )
    reg = er.async_get(hass)
    for obj, key in (
        ("p1s_print_status", None),
        ("p1s_print_progress", None),
        ("p1s_print_weight", "print_weight"),
        ("p1s_tray_1", "tray"),
    ):
        reg.async_get_or_create(
            "sensor", "bambu_lab", obj, suggested_object_id=obj, translation_key=key, device_id=dev.id
        )
    hass.states.async_set("sensor.p1s_print_status", "printing")
    hass.states.async_set("sensor.p1s_print_progress", "10")
    hass.states.async_set("sensor.p1s_print_weight", "200", {"unit_of_measurement": "g"})
    hass.states.async_set(
        "sensor.p1s_tray_1", "PLA", {"type": "PLA", "color": "#00ae42", "remaining_weight_g": 80, "active": True}
    )
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="Workshop",
        data={},
        options={CONF_ELECTRICITY_PRICE_ENTITY: "sensor.tariff", CONF_NOTIFY: "notify.phone"},
    )
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    manager = entry.runtime_data
    assert manager._electricity_price(manager.options) == 0.42
    await manager.async_refresh()
    await hass.async_block_till_done()
    hass.states.async_set("sensor.tariff", "unavailable")
    assert manager._electricity_price(manager.options) == manager.options["electricity_price"]
    assert any(a["kind"] == "shortage" for a in manager.view["alerts"])
    assert len(sent) == 1
    assert await hass.config_entries.async_unload(entry.entry_id)


async def test_new_sensors_and_manual_job_add(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await _setup(hass)
    manager = entry.runtime_data
    mid = manager.machines[0].id
    client = await hass_ws_client(hass)
    await client.send_json(
        {
            "id": 1,
            "type": f"{DOMAIN}/job",
            "op": "add",
            "machine": mid,
            "name": "SD card print",
            "duration_min": 60,
            "material_g": 50,
            "energy_kwh": 0.2,
            "note": "Hand logged",
        }
    )
    assert (await _result(client, 1))["success"]
    added = manager.data["jobs"][-1]
    assert added["manual"] is True and added["cost"] > 0 and added["note"] == "Hand logged"
    assert manager.data["job_counts"][mid] == 1 and manager.data["hours"][mid] >= 3600

    await client.send_json({"id": 2, "type": f"{DOMAIN}/job", "op": "add", "machine": "missing", "name": "Oops"})
    assert not (await _result(client, 2))["success"]

    manager.data["tasks"][0]["done_at"] = (dt_util.utcnow() - timedelta(days=5)).isoformat()
    manager.data["tasks"][0]["every_days"] = 1
    await manager.async_refresh()
    manager.view["machines"][0]["end_time"] = (dt_util.utcnow() + timedelta(hours=1)).isoformat()
    async_dispatcher_send(hass, f"{DOMAIN}_update")
    await hass.async_block_till_done()

    energy = hass.states.get("sensor.workshop_energy_this_month")
    overdue = hass.states.get("sensor.workshop_overdue_upkeep_tasks")
    next_end = hass.states.get("sensor.workshop_next_job_end")
    assert energy is not None and float(energy.state) == 0.2
    assert overdue is not None and overdue.state == "1" and overdue.attributes["tasks"]
    assert next_end is not None and next_end.state != "unknown" and next_end.attributes["machine"] == "P1S"


async def test_quiet_hours_and_enriched_job_notification(hass: HomeAssistant, freezer) -> None:
    freezer.move_to("2026-12-19T12:00:00+00:00")
    local_noon = dt_util.as_local(dt_util.utcnow()).replace(hour=12, minute=0)
    assert in_quiet_hours({CONF_QUIET_START: "09:00", CONF_QUIET_END: "17:00"}, local_noon)
    assert in_quiet_hours({CONF_QUIET_START: "22:00", CONF_QUIET_END: "07:30"}, local_noon.replace(hour=23))
    assert not in_quiet_hours({CONF_QUIET_START: "22:00", CONF_QUIET_END: "07:30"}, local_noon)
    assert not in_quiet_hours({CONF_QUIET_START: "08:00", CONF_QUIET_END: "08:00"}, local_noon)
    assert not in_quiet_hours({CONF_QUIET_START: "", CONF_QUIET_END: "07:30"}, local_noon)

    sent = async_mock_service(hass, "notify", "phone")
    entry = await _setup(hass)
    manager = entry.runtime_data
    machine = manager.machines[0]
    hass.config_entries.async_update_entry(
        entry,
        options={
            CONF_NOTIFY: "notify.phone",
            CONF_NOTIFY_END: True,
            CONF_QUIET_START: "00:00",
            CONF_QUIET_END: "23:59",
            CONF_QUIET_ALLOW_ERRORS: True,
        },
    )
    await manager._notify_job(machine, {"name": "Gear", "result": "finished", "duration_s": 5400, "cost": 2.35})
    await hass.async_block_till_done()
    assert len(sent) == 0
    await manager._notify_job(machine, {"name": "Gear", "result": "failed", "duration_s": 600, "cost": 0.5})
    await hass.async_block_till_done()
    assert len(sent) == 1

    hass.config_entries.async_update_entry(entry, options={CONF_NOTIFY: "notify.phone", CONF_QUIET_START: ""})
    await manager._notify_job(machine, {"name": "Gear", "result": "finished", "duration_s": 5400, "cost": 2.35})
    await hass.async_block_till_done()
    assert len(sent) == 2
    assert "1 h 30" in sent[1].data["message"] and "2.35" in sent[1].data["message"]


async def test_actions_are_for_administrators(hass: HomeAssistant, hass_read_only_user) -> None:
    entry = await _setup(hass)
    pressed = async_mock_service(hass, "button", "press")
    manager = entry.runtime_data
    machine = {"machine": manager.machines[0].id, "action": "pause"}
    task = {"task": manager.data["tasks"][0]["id"]}
    for service, data in (("machine_action", machine), ("mark_task_done", task)):
        with pytest.raises(Unauthorized):
            await hass.services.async_call(
                DOMAIN, service, data, blocking=True, context=Context(user_id=hass_read_only_user.id)
            )
    assert pressed == []
    await hass.services.async_call(DOMAIN, "machine_action", machine, blocking=True)  # an automation
    assert len(pressed) == 1


async def test_a_job_added_then_deleted_leaves_no_hours_and_a_new_cost_keeps_its_parts(hass: HomeAssistant) -> None:
    manager = (await _setup(hass)).runtime_data
    mid = manager.machines[0].id
    before = manager.data["hours"].get(mid, 0)
    await manager.async_job("add", {"machine": mid, "name": "Bracket", "duration_min": 600, "energy_kwh": 1})
    job = manager.data["jobs"][-1]
    await manager.async_job("update", {"id": job["id"], "cost": 50})
    assert job["cost"] == 50
    assert sum(job[key] for key in COST_PARTS) == pytest.approx(50, abs=0.001)
    await manager.async_job("delete", {"id": job["id"]})
    assert manager.data["hours"].get(mid, 0) - before < 60


@pytest.mark.parametrize(
    ("state", "progress", "short"), [("running", 0, True), ("running", 90, False), ("preparing", 0, False)]
)
def test_a_spool_is_compared_with_what_is_left_to_print(state: str, progress: int, short: bool) -> None:
    """200 g in all, 60 g on the spool: short at the start, enough for the last 10 %."""
    weights = State("sensor.p1s_print_weight", "200", {"AMS 1 Tray 1": 200})
    slot = {"grams": 60, "active": True, "material": "PLA"}
    for key in ("AMS 1 Tray 1", None):  # the slicer's weight of the slot, else the only spool in use
        view = {
            "state": state,
            "kind": "printer",
            "progress": progress,
            "units": [{"slots": [{**slot, "weight_key": key}]}],
        }
        shortage = WorkshopManager._filament_shortage({"planned_g": 200}, view, weights)
        assert (shortage is not None) is short
