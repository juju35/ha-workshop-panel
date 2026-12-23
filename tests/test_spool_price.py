"""A job costs the price of the spools it prints with, not the average of the whole stock."""

from __future__ import annotations

from datetime import timedelta
from types import SimpleNamespace
from typing import Any

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.workshop import const as k
from custom_components.workshop.const import DOMAIN
from custom_components.workshop.machines import weight_key
from custom_components.workshop.materials import job_kg_price

SPOOLS = (  # name, material, color, price
    ("Silk", "PLA", "ff0000", 50),
    ("Basic", "PLA", "0000ff", 15),
    ("Tough", "PETG", "00ff00", 30),
)
FREE = {k.CONF_ELECTRICITY_PRICE: 0, k.CONF_WEAR_PRICE: 0}  # only the material costs


def _sensor(hass: HomeAssistant, name: str, state: str, device: str, attributes: dict[str, Any], key: str = "") -> None:
    er.async_get(hass).async_get_or_create(
        "sensor", "bambu_lab", name, suggested_object_id=name, device_id=device, translation_key=key or None
    )
    hass.states.async_set(f"sensor.{name.lower()}", state, attributes)


async def _setup(hass: HomeAssistant, weights: dict[str, float], active: int = 1) -> MockConfigEntry:
    """An H2C at half of a 100 g job, its AMS and AMS HT, and the spools of Spoolman."""
    for i, (name, material, color, price) in enumerate(SPOOLS):
        er.async_get(hass).async_get_or_create("sensor", "spoolman", str(i), suggested_object_id=f"spool_{i}")
        hass.states.async_set(
            f"sensor.spool_{i}",
            "800",
            {
                "filament_name": name,
                "filament_material": material,
                "filament_color_hex": color,
                "remaining_weight": 800,
                "initial_weight": 1000,
                "price": price,
            },
        )
    bambu = MockConfigEntry(domain="bambu_lab")
    bambu.add_to_hass(hass)
    devs = dr.async_get(hass)
    printer, ams, ams_ht = (
        devs.async_get_or_create(
            config_entry_id=bambu.entry_id, identifiers={("bambu_lab", name)}, name=name, model=model
        ).id
        for name, model in (("H2C_1", "H2C"), ("H2C_1_AMS_1", "AMS 2 Pro"), ("H2C_1_AMS_128", "AMS HT"))
    )
    for sub in (ams, ams_ht):
        devs.async_update_device(sub, via_device_id=printer)
    _sensor(hass, "h2c_print_status", "running", printer, {})
    _sensor(hass, "h2c_print_progress", "50", printer, {})
    _sensor(hass, "h2c_print_weight", "100", printer, {"unit_of_measurement": "g", **weights})
    red, blue, green = ({"type": m, "color": f"#{c.upper()}FF"} for _, m, c, _ in SPOOLS)
    _sensor(hass, "H2C_1_AMS_X_tray_1", "Red", ams, {**red, "active": active == 1}, "tray")
    _sensor(hass, "H2C_1_AMS_X_tray_2", "Blue", ams, {**blue, "active": active == 2}, "tray")
    _sensor(hass, "H2C_1_AMS_Y_tray_1", "Green", ams_ht, green, "tray")
    entry = MockConfigEntry(domain=DOMAIN, data={}, options=FREE)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await entry.runtime_data.async_refresh()  # the job opened at the first evaluation
    return entry


@pytest.mark.parametrize(
    ("weights", "active", "cost"),
    [
        ({"AMS 1 Tray 1": 100}, 1, 2.5),  # 50 g at 50 / kg
        ({"AMS 1 Tray 2": 100}, 1, 0.75),  # the plate's spool, whatever is loaded right now
        ({"AMS 1 Tray 1": 20, "AMS HT 1": 80}, 1, 1.7),  # each spool for its share
        ({}, 2, 0.75),  # no weight per slot: the spool in use
    ],
)
async def test_a_job_costs_the_price_of_its_spools(
    hass: HomeAssistant, weights: dict[str, float], active: int, cost: float
) -> None:
    entry = await _setup(hass, weights, active)
    assert entry.runtime_data.view["machines"][0]["job_cost"] == pytest.approx(cost, abs=0.001)


async def test_a_finished_job_keeps_the_price_of_a_spool_taken_out(hass: HomeAssistant) -> None:
    entry = await _setup(hass, {"AMS 1 Tray 1": 100})
    manager = entry.runtime_data
    (job,) = manager.data["open"].values()
    job["start"] = (dt_util.utcnow() - timedelta(hours=1)).isoformat()
    hass.states.async_set("sensor.h2c_1_ams_x_tray_1", "Empty", {"type": "Empty", "empty": True, "color": "#00000000"})
    await manager.async_refresh()
    hass.states.async_set("sensor.h2c_print_status", "finish")
    await manager.async_refresh()
    assert manager.data["jobs"][-1]["cost"] == pytest.approx(5)  # 100 g at 50 / kg


async def test_a_job_keeps_its_price_when_the_stock_goes_silent(hass: HomeAssistant) -> None:
    entry = await _setup(hass, {"AMS 1 Tray 1": 100})
    for i in range(len(SPOOLS)):  # Spoolman's server stopped, or not loaded yet after a restart
        hass.states.async_set(f"sensor.spool_{i}", "unavailable")
    await entry.runtime_data.async_refresh()
    assert entry.runtime_data.view["machines"][0]["job_cost"] == pytest.approx(2.5)


async def test_two_nozzles_count_the_external_spool_in_use(hass: HomeAssistant) -> None:
    """Bambu Lab calls « External Spool » the one of its ExternalSpool2 device when the printer has two nozzles."""
    entry = await _setup(hass, {"External Spool": 100}, active=0)
    status = er.async_get(hass).async_get("sensor.h2c_print_status")
    assert status is not None and status.device_id is not None
    for suffix, (_, material, color, _), active in (("", SPOOLS[0], False), ("2", SPOOLS[1], True)):
        spool = {"type": material, "color": f"#{color}FF", "active": active}
        _sensor(hass, f"H2C_1_ExternalSpool{suffix}_external_spool", "Spool", status.device_id, spool, "external_spool")
    await entry.runtime_data.async_refresh()
    assert entry.runtime_data.view["machines"][0]["job_cost"] == pytest.approx(0.75)


@pytest.mark.parametrize(
    ("device", "key"),
    [
        ("H2C_1_AMS_2", "AMS 2 Tray 3"),
        ("H2C_1_AMS_129", "AMS HT 2"),
        ("A2L_1_AMS_17", "AMS Lite Tray 3"),
        ("H3C_1_AMS_3H", "AMS 3H Tray 3"),
        ("H2C_1_ExternalSpool", None),
    ],
)
async def test_the_weight_of_a_slot_is_found_by_its_unit(hass: HomeAssistant, device: str, key: str | None) -> None:
    entry = er.async_get(hass).async_get_or_create("sensor", "bambu_lab", "X_1_AMS_Z_tray_3")
    assert weight_key(entry, SimpleNamespace(name=device)) == key  # type: ignore[arg-type]


def _row(material: str, color: str | None, price: float | None) -> dict[str, Any]:
    return {"material": material, "color": color, "price": price, "initial_g": 1000}


def test_the_price_comes_from_the_closest_spools() -> None:
    rows = [_row("PLA", "#ff0000", 50), _row("PLA", "#0000ff", 10), _row("PETG", None, 30), _row("PLA", "#ff0000", 22)]

    def price(**slot: Any) -> float | None:
        slots = [{"material": "PLA", "color": "#FF0000", "active": True, "empty": False, **slot}]
        return job_kg_price([{"slots": slots}], {}, rows)

    assert price(stock_index=3) == 22  # the spool itself, known by its tag
    assert price() == 36  # same material and color
    assert price(color="#00ff00") == pytest.approx(82 / 3)  # same material
    assert price(material="TPU") == 28  # nothing like it: the stock's average
    assert price(active=False) is None and price(empty=True) is None
    assert job_kg_price([{"slots": [{**rows[0], "active": True, "empty": False}]}], {}, []) is None
