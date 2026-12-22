"""Setting up the entry, its sensors and the panel's WebSocket commands."""

from __future__ import annotations

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.workshop.const import DOMAIN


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
    await client.send_json({"id": 90, "type": f"{DOMAIN}/settings", "settings": {"phone_header": "tall"}})
    assert (await _result(client, 90))["success"]
    assert entry.options["phone_header"] == "tall"
    await client.send_json({"id": 91, "type": f"{DOMAIN}/settings", "settings": {"phone_header": "huge"}})
    assert not (await _result(client, 91))["success"]
    await hass.async_block_till_done()

    task = entry.runtime_data.view["tasks"][0]["id"]
    await client.send_json({"id": 4, "type": f"{DOMAIN}/task", "op": "done", "task": task})
    assert (await _result(client, 4))["success"]

    await client.send_json({"id": 5, "type": f"{DOMAIN}/action", "machine": "nope", "action": "pause"})
    assert not (await _result(client, 5))["success"]


async def test_single_instance(hass: HomeAssistant) -> None:
    await _setup(hass)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] == "abort" and result["reason"] == "single_instance_allowed"
