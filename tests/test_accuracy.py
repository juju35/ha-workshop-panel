"""Figures and automations stay right: cooling down, saved hours, material used so far, units, pauses and errors."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

import pytest
from homeassistant.const import EVENT_HOMEASSISTANT_FINAL_WRITE
from homeassistant.core import HomeAssistant, State
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

from custom_components.workshop import const as k
from custom_components.workshop.const import DOMAIN
from custom_components.workshop.history import Tracker, expected_cost
from custom_components.workshop.machines import Machine, cooled_down, energy_kwh, material, power_w

NOW = dt_util.parse_datetime("2026-12-19T10:00:00+00:00")
ENTITIES = {
    "status": "sensor.status",
    "nozzle": "sensor.nozzle",
    "bed": "sensor.bed",
    "switch": "switch.plug",
    "error": "binary_sensor.problem",
    "pause": "button.pause",
}


async def _setup(hass: HomeAssistant, status: str, **options: Any) -> MockConfigEntry:
    hass.states.async_set("sensor.status", status)
    hass.states.async_set("switch.plug", "on")
    machine = {"name": "Printer", "kind": k.KIND_PRINTER, "manual": True, "entities": ENTITIES}
    entry = MockConfigEntry(domain=DOMAIN, data={}, options={k.CONF_MACHINES: {"manual_a": machine}, **options})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _finish(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    await hass.async_block_till_done()
    assert await hass.config_entries.async_unload(entry.entry_id)


@pytest.mark.parametrize(
    ("nozzle", "bed", "turned_off"),
    [("40", "35", 1), ("40", "95", 0), ("unavailable", "35", 0), ("40", "unknown", 0)],
)
async def test_plug_waits_for_everything_to_cool(hass: HomeAssistant, nozzle: str, bed: str, turned_off: int) -> None:
    off = async_mock_service(hass, "switch", "turn_off")
    hass.states.async_set("sensor.nozzle", nozzle)
    hass.states.async_set("sensor.bed", bed)
    entry = await _setup(hass, "finished", **{k.CONF_AUTO_OFF: True})
    manager = entry.runtime_data
    manager.auto["ended"]["manual_a"] = (dt_util.utcnow() - timedelta(hours=1)).isoformat()
    await manager.async_refresh()
    assert len(off) == turned_off
    await _finish(hass, entry)


async def test_second_nozzle_is_watched(hass: HomeAssistant) -> None:
    nozzles = {"left_nozzle_temp": "sensor.l", "right_nozzle_temp": "sensor.r"}
    h2c = Machine("a", "H2C", k.KIND_PRINTER, equipment=nozzles)
    hass.states.async_set("sensor.l", "120")
    hass.states.async_set("sensor.r", "30")
    assert not cooled_down(hass, h2c, 50)
    hass.states.async_set("sensor.l", "100", {"unit_of_measurement": "°F"})
    assert cooled_down(hass, h2c, 50)
    assert cooled_down(hass, Machine("b", "Laser", k.KIND_LASER), 50)  # nothing to cool


async def test_hours_survive_a_stop_in_the_middle_of_a_job(hass: HomeAssistant, hass_storage, freezer) -> None:
    entry = await _setup(hass, "printing")
    manager = entry.runtime_data
    for _ in range(60):
        freezer.tick(60)
        await manager.async_refresh()
    assert manager.data["hours"]["manual_a"] == pytest.approx(3600, abs=1)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_FINAL_WRITE)  # Home Assistant stops without unloading the entry
    await hass.async_block_till_done()
    assert hass_storage[k.STORAGE_KEY]["data"]["hours"]["manual_a"] == pytest.approx(3600, abs=1)
    await _finish(hass, entry)


@pytest.mark.parametrize("silence", [None, "unknown", "unavailable"])
async def test_one_job_across_a_restart(hass: HomeAssistant, freezer, silence: str | None) -> None:
    """At start, the machine's entities have no state yet, then may be unknown: the job is not over."""
    entry = await _setup(hass, "running")
    freezer.tick(1200)
    await entry.runtime_data.async_refresh()
    assert await hass.config_entries.async_unload(entry.entry_id)
    if silence is None:
        hass.states.async_remove("sensor.status")
    else:
        hass.states.async_set("sensor.status", silence)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    manager = entry.runtime_data
    freezer.tick(60)
    hass.states.async_set("sensor.status", "running")
    await manager.async_refresh()
    assert manager.data["jobs"] == []
    freezer.tick(1200)
    hass.states.async_set("sensor.status", "finish")
    await manager.async_refresh()
    assert [(j["result"], j["duration_s"]) for j in manager.data["jobs"]] == [("finished", 2460)]
    await _finish(hass, entry)


async def test_a_later_save_never_delays_an_earlier_one(hass: HomeAssistant) -> None:
    entry = await _setup(hass, "idle")
    manager = entry.runtime_data
    await manager._save_now()
    manager._save_soon()
    due = manager._save_due
    manager._save_soon(k.SAVE_INTERVAL_S)
    assert manager._save_due == due
    await manager._save_now()
    assert manager._save_due is None
    await _finish(hass, entry)


def _view(state: str, progress: float | None) -> dict[str, Any]:
    return {"id": "a", "kind": k.KIND_PRINTER, "state": state, "job": "Box", "progress": progress, "power_w": None}


def test_planned_weight_is_counted_as_it_is_used() -> None:
    data: dict = {}
    tracker = Tracker(data)
    tracker.update(_view("preparing", 100), None, 1000.0, NOW, True)
    tracker.update(_view("preparing", 100), None, 1000.0, NOW + timedelta(minutes=1), True)
    assert data["open"]["a"]["material_g"] == 0  # the progress is still the previous job's
    tracker.update(_view("running", 5), None, 1000.0, NOW + timedelta(minutes=9), True)
    assert data["open"]["a"]["material_g"] == 50
    tracker.update(_view("running", 0), None, 1000.0, NOW + timedelta(minutes=9.5), True)
    job = tracker.update(_view("idle", 0), None, 1000.0, NOW + timedelta(minutes=10), True)
    assert job["result"] == "cancelled" and job["material_g"] == 50 and "planned_g" not in job

    tracker.update(_view("running", 1), None, 200.0, NOW, True)
    tracker.update(_view("running", 97), None, 200.0, NOW + timedelta(hours=1), True)
    assert tracker.update(_view("finished", 100), None, 0.0, NOW + timedelta(hours=2), True)["material_g"] == 200


def test_expected_cost() -> None:
    job = {"duration_s": 3600, "planned_g": 100, "material_g": 25, "energy_kwh": 0.1}
    view = {"kind": k.KIND_PRINTER, "progress": 25, "remaining_min": 180}
    # 100 g at 20 / kg, 0.4 kWh at 0.25, 4 h at 0.30
    assert expected_cost(job, view, dict(k.DEFAULTS)) == pytest.approx(3.3)
    assert expected_cost(job, {**view, "remaining_min": None}, dict(k.DEFAULTS)) is None
    assert expected_cost(job, {**view, "progress": 2}, dict(k.DEFAULTS)) is None


def test_units() -> None:
    def state(value: str, unit: str | None) -> State:
        return State("sensor.x", value, {"unit_of_measurement": unit} if unit else {})

    assert energy_kwh(state("500", "Wh")) == 0.5
    assert energy_kwh(state("2", "kWh")) == 2
    assert power_w(state("1.2", "kW")) == 1200
    assert material(state("10", "m")) == pytest.approx(29.8)
    assert material(state("0.2", "kg")) == 200
    assert material(state("62", None)) == 62
    assert material(state("unknown", "g")) is None
    assert material(None) is None


async def test_only_the_slicers_weight_is_planned(hass: HomeAssistant) -> None:
    """The entity id follows the user's language: the translation key tells the sensor."""
    bambu = MockConfigEntry(domain="bambu_lab")
    bambu.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(
        config_entry_id=bambu.entry_id, identifiers={("bambu_lab", "x")}, name="H2C", model="H2C"
    )
    er.async_get(hass).async_get_or_create(
        "sensor",
        "bambu_lab",
        "x_weight",
        suggested_object_id="h2c_poids_de_limpression",
        translation_key="print_weight",
        device_id=device.id,
    )
    entry = await _setup(hass, "idle")
    planned = {m.name: m.planned_weight for m in entry.runtime_data.machines}
    assert planned == {"H2C": True, "Printer": False}
    await _finish(hass, entry)


async def test_pause_and_error_are_notified_once(hass: HomeAssistant) -> None:
    sent = async_mock_service(hass, "notify", "phone")
    async_mock_service(hass, "button", "press")
    hass.states.async_set("binary_sensor.problem", "off")
    entry = await _setup(hass, "printing", **{k.CONF_NOTIFY: "notify.phone"})
    manager = entry.runtime_data

    async def now(status: str, problem: str = "off") -> int:
        hass.states.async_set("sensor.status", status)
        hass.states.async_set("binary_sensor.problem", problem)
        await manager.async_refresh()
        await manager.async_refresh()
        await hass.async_block_till_done()
        return len(sent)

    assert await now("printing") == 0
    assert await now("paused") == 1 and sent[0].data["title"] == "Printer: job paused"
    assert await now("unavailable") == 1
    assert await now("paused", "on") == 1  # the same pause, and the error that explains it
    assert await now("printing") == 1
    assert await now("printing", "on") == 2 and sent[1].data["title"] == "Printer: needs attention"
    assert await now("printing") == 2
    await manager.async_action("manual_a", "pause")
    assert await now("paused") == 2  # asked from the panel
    assert await now("printing") == 2
    assert await now("paused") == 3
    await _finish(hass, entry)


async def test_a_warning_older_than_the_job_is_not_notified(hass: HomeAssistant) -> None:
    sent = async_mock_service(hass, "notify", "phone")
    hass.states.async_set("binary_sensor.problem", "on")
    entry = await _setup(hass, "printing", **{k.CONF_NOTIFY: "notify.phone"})
    await entry.runtime_data.async_refresh()
    await hass.async_block_till_done()
    assert sent == []
    await _finish(hass, entry)


async def test_a_task_needs_an_interval(hass: HomeAssistant) -> None:
    entry = await _setup(hass, "idle")
    manager = entry.runtime_data
    before = len(manager.data["tasks"])
    for every in ({}, {"every_hours": 0}, {"every_days": None}):
        with pytest.raises(ValueError, match="interval"):
            await manager.async_task("add", {"machine": "manual_a", "name": "Oil", **every})
    assert len(manager.data["tasks"]) == before
    await manager.async_task("add", {"machine": "manual_a", "name": "Oil", "every_days": 30})
    task = manager.data["tasks"][-1]
    with pytest.raises(ValueError, match="interval"):
        await manager.async_task("update", {"id": task["id"], "every_days": None})
    assert task["every_days"] == 30
    await _finish(hass, entry)


async def test_a_plug_cut_by_hand_is_left_alone_afterwards(hass: HomeAssistant, freezer) -> None:
    """Cut while still warm, the printer gives no reading: its next start must not turn the plug off."""
    off = async_mock_service(hass, "switch", "turn_off")
    hass.states.async_set("sensor.nozzle", "120")
    hass.states.async_set("sensor.bed", "60")
    entry = await _setup(hass, "finished", **{k.CONF_AUTO_OFF: True})
    manager = entry.runtime_data
    manager.auto["ended"]["manual_a"] = dt_util.utcnow().isoformat()
    await manager.async_refresh()
    hass.states.async_set("switch.plug", "off")
    for sensor in ("status", "nozzle", "bed"):
        hass.states.async_set(f"sensor.{sensor}", "unavailable")
    await manager.async_refresh()
    freezer.tick(timedelta(hours=14))
    hass.states.async_set("switch.plug", "on")
    hass.states.async_set("sensor.status", "idle")
    hass.states.async_set("sensor.nozzle", "20")
    hass.states.async_set("sensor.bed", "20")
    await manager.async_refresh()
    assert off == []
    await _finish(hass, entry)


async def test_stopping_a_bambu_lab_job_is_not_a_failure(hass: HomeAssistant, freezer) -> None:
    sent = async_mock_service(hass, "notify", "phone")
    hass.states.async_set("binary_sensor.problem", "off")
    entry = await _setup(hass, "running", **{k.CONF_NOTIFY: "notify.phone"})
    manager = entry.runtime_data
    freezer.tick(1200)
    hass.states.async_set("binary_sensor.problem", "on", {"code": "0300_400C", "error": "The task was canceled."})
    await manager.async_refresh()
    hass.states.async_set("sensor.status", "failed")
    await manager.async_refresh()
    await hass.async_block_till_done()
    assert [job["result"] for job in manager.data["jobs"]] == ["cancelled"]
    assert manager.view["stats"]["today"]["success_rate"] is None
    assert sent == []
    await _finish(hass, entry)


async def test_a_reading_that_is_not_finite_is_ignored(hass: HomeAssistant) -> None:
    spools = [{"id": 1, "name": "PLA", "remaining_g": "nan", "total_g": "inf"}]
    hass.states.async_set("sensor.stock", "1", {"spools": spools})
    hass.states.async_set("sensor.nozzle", "inf")
    entry = await _setup(hass, "running")
    view = entry.runtime_data.view
    assert view["machines"][0]["nozzle"] is None
    assert (view["stock"][0]["remaining_g"], view["stock"][0]["initial_g"]) == (None, None)
    await _finish(hass, entry)
