"""Loaded spools (AMS trays) and the stock of Spoolman and Filament Manager."""

from __future__ import annotations

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.workshop.machines import all_machines
from custom_components.workshop.materials import kg_price, loaded_units, stock


async def test_ams_units(hass: HomeAssistant) -> None:
    entry = MockConfigEntry(domain="bambu_lab")
    entry.add_to_hass(hass)
    devs = dr.async_get(hass)
    printer = devs.async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={("bambu_lab", "p")}, name="P1S", model="P1S"
    )
    ams = devs.async_get_or_create(
        config_entry_id=entry.entry_id,
        identifiers={("bambu_lab", "a")},
        name="AMS 1",
        model="AMS",
    )
    # Joined to the printer afterwards: the via_device argument of async_get_or_create is deprecated.
    ams = devs.async_update_device(ams.id, via_device_id=printer.id)
    reg = er.async_get(hass)
    reg.async_get_or_create("sensor", "bambu_lab", "s", suggested_object_id="p1s_print_status", device_id=printer.id)
    reg.async_get_or_create("sensor", "bambu_lab", "t1", suggested_object_id="ams_1_tray_1", device_id=ams.id)
    reg.async_get_or_create(
        "sensor",
        "bambu_lab",
        "h",
        suggested_object_id="ams_1_humidity",
        device_id=ams.id,
        original_device_class="humidity",
    )
    hass.states.async_set(
        "sensor.ams_1_tray_1", "PLA Basic", {"color": "#16A34AFF", "type": "PLA", "remain": 40, "active": True}
    )
    hass.states.async_set("sensor.ams_1_humidity", "28")
    machine = all_machines(hass, {})[0]
    assert machine.sub_devices == [ams.id]
    units = loaded_units(hass, machine)
    assert units[0]["name"] == "AMS 1" and units[0]["humidity"] == 28
    slot = units[0]["slots"][0]
    assert slot["color"] == "#16A34A" and slot["material"] == "PLA" and slot["remain_pct"] == 40 and slot["active"]


async def test_stock(hass: HomeAssistant) -> None:
    reg = er.async_get(hass)
    reg.async_get_or_create("sensor", "spoolman", "1", suggested_object_id="spoolman_spool_1")
    hass.states.async_set(
        "sensor.spoolman_spool_1",
        "820",
        {
            "filament_name": "PolyLite PETG",
            "filament_material": "PETG",
            "filament_vendor_name": "Polymaker",
            "filament_color_hex": "e5e7eb",
            "remaining_weight": 820,
            "initial_weight": 1000,
            "price": 24,
        },
    )
    hass.states.async_set(
        "sensor.filament_manager_total_spools",
        "1",
        {"spools": [{"id": 3, "type": "TPU", "brand": "eSun", "remaining_g": 310, "weight_g": 1000}]},
    )
    rows = stock(hass, ["spoolman", "filament_manager"])
    assert [r["source"] for r in rows] == ["spoolman", "filament_manager"]
    assert rows[0]["color"] == "#e5e7eb" and rows[0]["pct"] == 82
    assert rows[1]["name"] == "eSun TPU" and rows[1]["pct"] == 31
    assert kg_price(rows, 20) == 24
    assert stock(hass, []) == []
