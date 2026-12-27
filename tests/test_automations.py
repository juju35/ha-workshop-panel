"""The automations remember what they still have to undo across a restart, and the month cost resets monthly."""

from __future__ import annotations

from datetime import timedelta

from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

from custom_components.workshop import const as k
from custom_components.workshop.const import DOMAIN

LASER = {"name": "Laser", "kind": k.KIND_LASER, "manual": True, "entities": {"running": "binary_sensor.laser_busy"}}
FAN = {"name": "Fan", "kind": k.KIND_EXTRACTOR, "manual": True, "entities": {"switch": "switch.fan"}}


async def _setup(hass: HomeAssistant) -> MockConfigEntry:
    options = {
        k.CONF_MACHINES: {"manual_laser": LASER, "manual_fan": FAN},
        k.CONF_EXTRACTOR_DELAY: 5,
        k.CONF_EXTRACTOR_FOLLOW: True,
    }
    entry = MockConfigEntry(domain=DOMAIN, title="Workshop", data={}, options=options)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_extractor_follows_the_laser_and_survives_a_restart(hass: HomeAssistant, hass_storage) -> None:
    on: list[ServiceCall] = async_mock_service(hass, "switch", "turn_on")
    off: list[ServiceCall] = async_mock_service(hass, "switch", "turn_off")
    hass.states.async_set("switch.fan", "off")
    hass.states.async_set("binary_sensor.laser_busy", "on")
    entry = await _setup(hass)
    manager = entry.runtime_data
    assert len(on) == 1 and manager.auto["extractors_on"] == ["manual_fan"]
    # The user turns the fan off by hand: the workshop does not switch it back on at every evaluation.
    await manager.async_refresh()
    assert len(on) == 1

    # Home Assistant restarts while cutting: the new manager still knows it turned the fan on.
    await hass.config_entries.async_unload(entry.entry_id)
    assert hass_storage[k.STORAGE_KEY]["data"]["auto"]["extractors_on"] == ["manual_fan"]
    hass.states.async_set("binary_sensor.laser_busy", "off")
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    manager = entry.runtime_data
    manager.auto["extract_until"] = (dt_util.utcnow() - timedelta(seconds=1)).isoformat()
    await manager.async_refresh()
    assert len(off) == 1 and manager.auto["extractors_on"] == []


async def test_month_cost_resets_on_the_first(hass: HomeAssistant) -> None:
    await _setup(hass)
    state = hass.states.get("sensor.workshop_cost_this_month")
    assert state is not None
    reset = dt_util.parse_datetime(state.attributes["last_reset"])
    assert reset is not None and dt_util.as_local(reset).day == 1 and dt_util.as_local(reset).hour == 0


async def test_a_low_spooltracker_spool_is_not_told_again_after_the_update(hass: HomeAssistant, hass_storage) -> None:
    sent: list[ServiceCall] = async_mock_service(hass, "notify", "phone")
    told = dt_util.utcnow().isoformat()
    spools = "sensor.spooltracker_available_spools"
    hass_storage[k.STORAGE_KEY] = {
        "version": k.STORAGE_VERSION,
        "data": {"low_sent": {f"filament_manager:{spools}:a": told}},
    }
    hass.states.async_set(
        spools,
        "2",
        {"spools": [{"id": "a", "name": "Told", "remaining_g": 40}, {"id": "b", "name": "New", "remaining_g": 40}]},
    )
    entry = MockConfigEntry(domain=DOMAIN, title="Workshop", data={}, options={k.CONF_NOTIFY: "notify.phone"})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert [("New" in str(call.data), "Told" in str(call.data)) for call in sent] == [(True, False)]
    assert entry.runtime_data.data["low_sent"][f"spooltracker:{spools}:a"] == told
