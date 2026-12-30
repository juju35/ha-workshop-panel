"""Loaded spools (AMS trays) and the stock of Spoolman, Filament Manager and SpoolTracker."""

from __future__ import annotations

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.workshop.machines import Machine, all_machines
from custom_components.workshop.materials import (
    _base_material,
    _color,
    _preset_gap,
    kg_price,
    link_spooltracker,
    link_trays,
    loaded_units,
    low_stock,
    stock,
)


def _bambu_units(hass: HomeAssistant, units: list[tuple[str, str | None]]) -> tuple[Machine, dict[str, str]]:
    """An H2C with these units (end of the device's name, model), a spool in each; their device ids."""
    entry = MockConfigEntry(domain="bambu_lab")
    entry.add_to_hass(hass)
    devs = dr.async_get(hass)
    reg = er.async_get(hass)
    printer = devs.async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={("bambu_lab", "p")}, name="H2C", model="H2C"
    )
    reg.async_get_or_create("sensor", "bambu_lab", "s", suggested_object_id="h2c_print_status", device_id=printer.id)
    devices = {}
    for suffix, model in units:
        name = f"H2C_SN_{suffix}"
        ams = devs.async_get_or_create(
            config_entry_id=entry.entry_id, identifiers={("bambu_lab", name)}, name=name, model=model
        )
        devs.async_update_device(ams.id, via_device_id=printer.id)
        devices[suffix] = ams.id
        reg.async_get_or_create(
            "sensor", "bambu_lab", name, suggested_object_id=name, device_id=ams.id, translation_key="tray"
        )
        hass.states.async_set(f"sensor.{name.lower()}", "PLA", {"type": "PLA", "color": "#eeeeee"})
    (machine,) = all_machines(hass, {})
    return machine, devices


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


@pytest.mark.parametrize(
    ("suffix", "model", "shown"),
    [
        ("AMS_1", "AMS", "AMS 1"),
        ("AMS_1", "AMS Lite", "AMS Lite 1"),
        ("AMS_17", "AMS Lite", "AMS Lite"),
        ("AMS_2", "AMS 2 Pro", "AMS 2 Pro 2"),
        ("AMS_129", "AMS HT", "AMS HT 2"),
        ("AMS_3H", "AMS 3H", "AMS 3H"),
        ("AMS_2", None, "AMS 2"),
        ("AMS_128", None, "AMS HT 1"),
        ("AMS_2", "Unknown", "AMS 2"),
    ],
)
async def test_ams_model_names(hass: HomeAssistant, suffix: str, model: str | None, shown: str) -> None:
    machine, _ = _bambu_units(hass, [(suffix, model)])
    assert [u["name"] for u in loaded_units(hass, machine)] == [shown]


async def test_ams_names_order_and_user_name(hass: HomeAssistant) -> None:
    """The units follow the printer's numbers; a name given by the user is kept, and no id changes."""
    machine, devices = _bambu_units(
        hass, [("AMS_129", "AMS HT"), ("AMS_128", "AMS HT"), ("AMS_2", "AMS 2 Pro"), ("AMS_1", "AMS 2 Pro")]
    )
    units = loaded_units(hass, machine)
    assert [u["name"] for u in units] == ["AMS 2 Pro 1", "AMS 2 Pro 2", "AMS HT 1", "AMS HT 2"]
    assert units[2]["slots"][0]["entity_id"] == "sensor.h2c_sn_ams_128"

    dr.async_get(hass).async_update_device(devices["AMS_128"], name_by_user="Dryer_AMS_128")
    names = [u["name"] for u in loaded_units(hass, machine)]
    assert names == ["AMS 2 Pro 1", "AMS 2 Pro 2", "AMS HT 2", "Dryer_AMS_128"]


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


async def test_bambu_inventory_and_hotends_are_not_machines_or_trays(hass: HomeAssistant) -> None:
    entry = MockConfigEntry(domain="bambu_lab")
    entry.add_to_hass(hass)
    devs = dr.async_get(hass)
    reg = er.async_get(hass)

    def device(model: str) -> dr.DeviceEntry:
        return devs.async_get_or_create(
            config_entry_id=entry.entry_id, identifiers={("bambu_lab", model)}, name=model, model=model
        )

    printer = device("H2C")
    device("Filament Manager")
    rack = device("Hotend Rack")
    ams = device("AMS")
    for sub in (rack, ams):
        devs.async_update_device(sub.id, via_device_id=printer.id)
    for dev, role, unique_id in [
        (printer, "left_nozzle_temp", "test_left"),
        (printer, "right_nozzle_temp", "test_right"),
        (printer, "target_chamber_temp", "test_target"),
        (printer, "chamber_temp", "test_chamber"),
        (rack, "hotend_rack_hotend", "test_HotendRack_hotend_16"),
        (rack, "hotend_rack_hotend_used_time", "test_HotendRack_hotend_16_used_time"),
    ]:
        reg.async_get_or_create(
            "sensor", "bambu_lab", unique_id, device_id=dev.id, translation_key=role, suggested_object_id=unique_id
        )
    for domain, role, value in [("binary_sensor", "drying", "on"), ("sensor", "remaining_drying_time", "1.5")]:
        entity = reg.async_get_or_create(domain, "bambu_lab", role, device_id=ams.id, translation_key=role)
        hass.states.async_set(entity.entity_id, value, {"unit_of_measurement": "h"} if domain == "sensor" else {})
    for dev, role in [(printer, "active_tray"), (rack, "hotend_rack_hotend"), (ams, "tray")]:
        entity = reg.async_get_or_create("sensor", "bambu_lab", role, device_id=dev.id, translation_key=role)
        hass.states.async_set(entity.entity_id, "PLA", {"type": "PLA", "color": "#eeeeee"})
    for role, value in [("ams_temp", "22"), ("drying_temperature", "55")]:
        entity = reg.async_get_or_create(
            "sensor",
            "bambu_lab",
            role,
            device_id=ams.id,
            translation_key=role,
            original_device_class="temperature",
            suggested_object_id=role,
        )
        hass.states.async_set(entity.entity_id, value)
    (machine,) = all_machines(hass, {})
    assert machine.device_id == printer.id
    assert machine.entities["chamber"] == "sensor.test_chamber"
    assert machine.equipment["left_nozzle_temp"] == "sensor.test_left"
    assert machine.equipment["right_nozzle_temp"] == "sensor.test_right"
    assert machine.equipment["hotend_16"] == "sensor.test_hotendrack_hotend_16"
    assert machine.equipment["hotend_16_used_time"] == "sensor.test_hotendrack_hotend_16_used_time"
    assert rack.id not in machine.sub_devices
    (unit,) = loaded_units(hass, machine)
    assert unit["name"] == "AMS" and len(unit["slots"]) == 1
    assert unit["temperature"] == 22
    assert unit["drying"] == {"active": True, "minutes": 90, "target": 55}


async def test_rfid_joins_only_unique_tags_and_preserves_zero(hass: HomeAssistant) -> None:
    spools = [
        {"id": 1, "rfid": "AA11", "remaining_g": 0, "total_g": 1000, "grams": 500},
        {"id": 2, "rfid": "BB22", "remaining_g": 40, "total_g": 500},
        {"id": 3, "rfid": "CC33", "remaining_g": 120, "remaining_pct": 12},
        {"id": 4, "rfid": "CC33", "remaining_g": 240},
        {"id": 5, "rfid": "0000"},
        {"id": 6, "rfid": "DD44"},
    ]
    hass.states.async_set("sensor.inventory", "6", {"spools": spools})
    tags = {}
    rows = stock(hass, ["filament_manager"], tags)
    slots = []
    for i, tag in enumerate(["aa11", "BB22", "CC33", "0000", "DD44", "DD44"]):
        entity_id = f"sensor.slot_{i}"
        hass.states.async_set(entity_id, "PLA", {"tray_uuid": tag})
        slots.append({"entity_id": entity_id, "empty": False})
    views = [{"integration": "bambu_lab", "hidden": False, "units": [{"slots": slots}]}]
    link_trays(hass, views, rows, tags)
    assert [s.get("stock_index") for s in slots] == [0, 1, None, None, None, None]
    assert (slots[0]["grams"], slots[0]["remain_pct"]) == (0, 0)
    assert (slots[1]["grams"], slots[1]["remain_pct"]) == (40, 8)
    assert rows[2]["pct"] == 12
    assert [row["remaining_g"] for row in rows if low_stock(row, 100)] == [40]
    assert "AA11" not in repr(rows) and "AA11" not in repr(views)


async def test_a_spool_listed_by_two_sources_counts_once(hass: HomeAssistant) -> None:
    hass.states.async_set("sensor.addon", "1", {"spools": [{"id": 7, "rfid": "EE55", "remaining_g": 300}]})
    hass.states.async_set("sensor.bambu_inventory", "1", {"spools": [{"id": "x", "rfid": "ee-55", "remaining_g": 290}]})
    tags = {}
    rows = stock(hass, ["filament_manager"], tags)
    assert len(rows) == 1
    assert tags == {"EE55": 0}


@pytest.mark.parametrize(
    ("value", "color"),
    [
        ("16A34AFF", "#16A34A"),
        ("#fff", "#fff"),
        ("teal", "teal"),
        ("rgb(1,2,3)", "rgb(1,2,3)"),
        ("no color", None),
    ],
)
def test_only_colors_are_kept(value: str, color: str | None) -> None:
    assert _color(value) == color


def _spooltracker(hass: HomeAssistant, spools: list[dict], active: dict | None = None) -> None:
    hass.states.async_set("sensor.spooltracker_available_spools", str(len(spools)), {"spools": spools})
    if active:
        hass.states.async_set("sensor.spooltracker_active_spool_remaining_g", "396", active)


def _slot(material: str, color: str, active: bool = False, empty: bool = False) -> dict:
    return {
        "material": material,
        "color": color,
        "active": active,
        "empty": empty,
        "grams": None,
        "remain_pct": None,
    }


def _printer(name: str, *slots: dict, hidden: bool = False, prefix: str = "") -> dict:
    return {
        "name": name,
        "integration": "bambu_lab",
        "hidden": hidden,
        "entities": {"status": f"sensor.{prefix or name.lower().replace(' ', '_')}_print_status"},
        "units": [{"slots": list(slots)}],
    }


GREEN = {
    "id": "a",
    "name": "PLA - Green",
    "filament_type": "PLA",
    "color": "Green",
    "color_hex": "#2d6a4f",
    "remaining_g": 396,
    "loaded_on_printer_id": "p",
    "loaded_on_printer_name": "P1S",
}


async def test_spooltracker_is_a_source_of_its_own(hass: HomeAssistant) -> None:
    grey = {"id": "b", "name": "ASA - Gray", "filament_type": "ASA", "color_hex": "#808080", "remaining_g": 85}
    _spooltracker(hass, [GREEN, grey, "broken"], {"spool_id": "a", "initial_grams": 1000, "percent_remaining": 40})
    assert stock(hass, ["filament_manager"]) == []
    green, other = stock(hass, ["filament_manager", "spooltracker"])
    assert (green["source"], green["material"], green["color"]) == ("spooltracker", "PLA", "#2d6a4f")
    assert (green["remaining_g"], green["pct"], green["location"], green["on_machine"]) == (396, 39.6, "P1S", True)
    # The app tells the initial weight of the active spool only
    assert (other["remaining_g"], other["pct"], other["location"], other["on_machine"]) == (85, None, "", False)


async def test_spooltracker_unavailable_has_no_spool(hass: HomeAssistant) -> None:
    assert stock(hass, ["spooltracker"]) == []
    hass.states.async_set("sensor.spooltracker_available_spools", "unavailable")
    assert stock(hass, ["spooltracker"]) == []


@pytest.mark.parametrize(
    ("printer", "slots", "linked"),
    [
        # Bambu's green is not the app's preset; between twins, the slot in use
        ("P1S", [_slot("PLA", "#00AE42"), _slot("PLA", "#00AE42", active=True)], 1),
        # Nothing printing, or another spool in use: the only slot that fits
        ("P1S", [_slot("PLA", "#00AE42"), _slot("PLA", "#C12E1F", active=True)], 0),
        # A variant of the app adds the slot to the printer's name
        ("P1S AMS 1", [_slot("PLA", "#00AE42")], 0),
        # The app named the only printer after its entities
        ("p1s_01p00a", [_slot("PLA", "#00AE42")], 0),
        # Twins at rest, another material, another colour, an empty slot: no guess
        ("P1S", [_slot("PLA", "#00AE42"), _slot("PLA", "#00AE42")], None),
        ("P1S", [_slot("PETG", "#00AE42", active=True)], None),
        ("P1S", [_slot("PLA", "#0A2989", active=True), _slot("PLA", "#8E9089"), _slot("PLA", "teal")], None),
        ("P1S", [_slot("PLA", "#00AE42", empty=True)], None),
    ],
)
async def test_spooltracker_links_only_a_clear_slot(
    hass: HomeAssistant, printer: str, slots: list[dict], linked: int | None
) -> None:
    slots = [dict(s) for s in slots]
    _spooltracker(hass, [{**GREEN, "loaded_on_printer_name": printer}], {"spool_id": "a", "initial_grams": 1000})
    rows = stock(hass, ["spooltracker"])
    link_spooltracker([_printer("P1S", *slots)], rows)
    assert [i for i, s in enumerate(slots) if "stock_index" in s] == ([] if linked is None else [linked])
    if linked is not None:
        assert (slots[linked]["grams"], slots[linked]["remain_pct"]) == (396, 39.6)


async def test_spooltracker_picks_the_named_printer(hass: HomeAssistant) -> None:
    _spooltracker(hass, [{**GREEN, "loaded_on_printer_name": "P1S office"}])
    rows = stock(hass, ["spooltracker"])
    shop, office = _slot("PLA", "#00AE42"), _slot("PLA", "#00AE42")
    link_spooltracker([_printer("P1S", shop), _printer("P1S office", office)], rows)
    assert "stock_index" not in shop and office["stock_index"] == 0
    # An unknown name among several printers, or a hidden printer: no guess
    for views in (
        [_printer("A", one := _slot("PLA", "#00AE42")), _printer("B")],
        [_printer("P1S office", one, hidden=True)],
    ):
        link_spooltracker(views, rows)
        assert "stock_index" not in one


async def test_spooltracker_tells_twin_printers_apart_by_their_entities(hass: HomeAssistant) -> None:
    for name, linked in (("p1s 01p00b", 1), ("p1s 01p00b AMS 1", 1), ("P1S", None), ("x1c 00m", None)):
        slots = [_slot("PLA", "#00AE42", active=True), _slot("PLA", "#00AE42", active=True)]
        views = [_printer("P1S", slots[0], prefix="p1s_01p00a"), _printer("P1S", slots[1], prefix="p1s_01p00b")]
        _spooltracker(hass, [{**GREEN, "loaded_on_printer_name": name}])
        link_spooltracker(views, stock(hass, ["spooltracker"]))
        assert [i for i, s in enumerate(slots) if "stock_index" in s] == ([] if linked is None else [linked])


async def test_spooltracker_finds_a_renamed_printer(hass: HomeAssistant) -> None:
    _spooltracker(hass, [{**GREEN, "loaded_on_printer_name": "p1s 01p00a"}])
    slot = _slot("PLA", "#00AE42")
    views = [_printer("Bench", slot, prefix="p1s_01p00a"), _printer("Office", prefix="x1c_00m")]
    link_spooltracker(views, stock(hass, ["spooltracker"]))
    assert slot["stock_index"] == 0


@pytest.mark.parametrize(
    ("colors", "linked"),
    [
        (["#FF6A13", "#F4EE2A"], 1),  # the orange in use is not the yellow spool
        (["#FF6A13"], None),
        (["#E4BD68", "#F4EE2A"], 0),  # clearly the nearest
        (["#F4EE2A", "#F7E64A"], None),  # two yellows: no guess, even with one in use
    ],
)
async def test_spooltracker_neighbouring_colors(hass: HomeAssistant, colors: list[str], linked: int | None) -> None:
    _spooltracker(hass, [{**GREEN, "color_hex": "#fcbf49"}])
    slots = [_slot("PLA", c, active=i == 0) for i, c in enumerate(colors)]
    link_spooltracker([_printer("P1S", *slots)], stock(hass, ["spooltracker"]))
    assert [i for i, s in enumerate(slots) if "stock_index" in s] == ([] if linked is None else [linked])


async def test_spooltracker_grams_never_sit_beside_the_printer_percentage(hass: HomeAssistant) -> None:
    _spooltracker(hass, [GREEN])
    slot = {**_slot("PLA", "#00AE42"), "remain_pct": 12}
    link_spooltracker([_printer("P1S", slot)], stock(hass, ["spooltracker"]))
    assert (slot["grams"], slot["remain_pct"]) == (396, None)


@pytest.mark.parametrize(
    ("filament", "preset", "fits"),
    [
        ("#000000", "#1a1a1a", True),
        ("#0A2989", "#1d3557", True),
        ("#C12E1F", "#d62828", True),
        ("#F55A74", "#ff69b4", True),
        ("#F4EE2A", "#fcbf49", True),
        ("#9D432C", "#6f4518", True),
        ("#808080", "#ffffff", False),
        ("#1d3557", "#d62828", False),
        ("#d62828", "#808080", False),
        ("#d62828", None, False),
    ],
)
def test_preset_colors(filament: str, preset: str | None, fits: bool) -> None:
    assert (_preset_gap(filament, preset) is not None) is fits


def test_base_material() -> None:
    names = ("PLA Basic", "PETG-CF", "PA6-CF", "Nylon", None)
    assert [_base_material(m) for m in names] == ["PLA", "PETG", "PA", "PA", ""]


@pytest.mark.parametrize(("integration", "name"), [("ha_creality_ws", "K2 Plus"), ("anycubic_cloud", "Kobra 3")])
async def test_spooltracker_links_other_multi_material_brands(
    hass: HomeAssistant, integration: str, name: str
) -> None:
    _spooltracker(hass, [{**GREEN, "loaded_on_printer_name": name}])
    slot = _slot("PLA", "#00AE42")
    view = {**_printer(name, slot), "integration": integration}
    link_spooltracker([view], stock(hass, ["spooltracker"]))
    assert slot["stock_index"] == 0 and slot["grams"] == 396
