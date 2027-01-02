"""Finding the machines of the known integrations, their roles and their state."""

from __future__ import annotations

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.workshop import const as k
from custom_components.workshop.machines import (
    Machine,
    all_machines,
    machine_state,
    manual_machine,
    normalise,
    rack_heads,
    snapshot,
)


def _printer(
    hass: HomeAssistant, name: str = "P1S atelier", model: str = "P1S", domain: str = "bambu_lab"
) -> dr.DeviceEntry:
    entry = MockConfigEntry(domain=domain)
    entry.add_to_hass(hass)
    dev = dr.async_get(hass).async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={(domain, name)}, name=name, model=model, manufacturer="Bambu Lab"
    )
    reg = er.async_get(hass)
    for platform_domain, object_id in (
        ("sensor", "print_status"),
        ("sensor", "print_progress"),
        ("sensor", "remaining_time"),
        ("sensor", "nozzle_temperature"),
        ("sensor", "nozzle_target_temperature"),
        ("sensor", "bed_temperature"),
        ("sensor", "current_layer"),
        ("sensor", "total_layer_count"),
        ("light", "chamber_light"),
        ("button", "pause"),
        ("button", "stop"),
        ("camera", "camera"),
    ):
        reg.async_get_or_create(
            platform_domain,
            domain,
            f"{name}_{object_id}",
            suggested_object_id=f"{name.replace(' ', '_')}_{object_id}",
            device_id=dev.id,
        )
    return dev


async def test_rack_follows_unique_physical_heads(hass: HomeAssistant) -> None:
    machine = Machine(id="h2c", name="H2C", kind=k.KIND_PRINTER)

    def put(slot: int, serial: str, hours: str) -> None:
        key = f"hotend_{slot + 15}"
        machine.equipment[key] = f"sensor.head_{slot}"
        machine.equipment[f"{key}_used_time"] = f"sensor.hours_{slot}"
        hass.states.async_set(f"sensor.head_{slot}", "docked", {"serial": serial, "slot": slot})
        hass.states.async_set(f"sensor.hours_{slot}", hours, {"unit_of_measurement": "h"})

    put(1, "alpha", "0")
    first = rack_heads(hass, machine)[0]
    assert first["hours"] == 0 and first["ref"]
    put(2, "alpha", "10")
    assert not any(h["ref"] for h in rack_heads(hass, machine))
    put(1, "beta", "unavailable")
    a, b = rack_heads(hass, machine)
    assert a["hours"] is None and b["ref"] == first["ref"] and b["hours"] == 10


async def test_found_printer_and_roles(hass: HomeAssistant) -> None:
    _printer(hass)
    machines = all_machines(hass, {})
    assert len(machines) == 1
    m = machines[0]
    assert m.kind == k.KIND_PRINTER and m.integration == "bambu_lab"
    for role in (
        "status",
        "progress",
        "remaining",
        "nozzle",
        "nozzle_target",
        "bed",
        "layer",
        "total_layers",
        "light",
        "pause",
        "stop",
        "camera",
    ):
        assert role in m.entities, role
    assert m.entities["nozzle_target"] != m.entities["nozzle"]


async def test_state_and_snapshot(hass: HomeAssistant) -> None:
    _printer(hass)
    m = all_machines(hass, {})[0]
    hass.states.async_set(m.entities["status"], "printing")
    hass.states.async_set(m.entities["progress"], "60")
    hass.states.async_set(m.entities["remaining"], "1.25", {"unit_of_measurement": "h"})
    assert machine_state(hass, m) == k.STATE_RUNNING
    view = snapshot(hass, m, k.STATE_RUNNING)
    assert view["progress"] == 60 and view["remaining_min"] == 75
    hass.states.async_set(m.entities["status"], "finish")
    assert machine_state(hass, m) == k.STATE_FINISHED


async def test_resin_model_and_manual_machine(hass: HomeAssistant) -> None:
    _printer(hass, "Saturn 4", "Saturn 4 Ultra", "elegoo_printer")
    overrides = {
        "manual_laser": {
            "manual": True,
            "name": "xTool P2",
            "kind": "laser",
            "entities": {"power": "sensor.laser_power", "switch": "switch.laser"},
        }
    }
    machines = all_machines(hass, overrides)
    assert [m.kind for m in machines] == [k.KIND_RESIN, k.KIND_LASER]
    laser = machines[1]
    hass.states.async_set("switch.laser", "on")
    hass.states.async_set("sensor.laser_power", "900")
    assert machine_state(hass, laser) == k.STATE_RUNNING
    hass.states.async_set("sensor.laser_power", "4")
    assert machine_state(hass, laser) == k.STATE_IDLE
    laser.settings["power_threshold"] = 0
    assert machine_state(hass, laser) == k.STATE_RUNNING
    hass.states.async_set("sensor.laser_power", "0")
    assert machine_state(hass, laser) == k.STATE_IDLE
    hass.states.async_set("switch.laser", "off")
    assert machine_state(hass, laser) == k.STATE_OFFLINE


def test_normalise() -> None:
    assert normalise("PRINTING") == k.STATE_RUNNING
    assert normalise("Print finished") == k.STATE_FINISHED
    assert normalise("paused") == k.STATE_PAUSED
    assert normalise("heating") == k.STATE_PREPARING
    assert normalise("Operational") == k.STATE_IDLE
    assert normalise("failed") == k.STATE_FAILED
    assert normalise("") is None


def _bambu(hass: HomeAssistant) -> Machine:
    _printer(hass)
    m = all_machines(hass, {})[0]
    m.entities["error"] = "binary_sensor.p1s_print_error"
    return m


async def test_warning_while_printing_keeps_the_job(hass: HomeAssistant) -> None:
    """An HMS warning (AMS humidity…) in the middle of a print is an alert, not the end of the job."""
    m = _bambu(hass)
    hass.states.async_set(m.entities["status"], "running")
    hass.states.async_set(m.entities["error"], "on")
    assert machine_state(hass, m) == k.STATE_RUNNING
    view = snapshot(hass, m, k.STATE_RUNNING)
    assert view["has_error"] and view["error"] is None  # a binary sensor has no text
    hass.states.async_set(m.entities["status"], "idle")
    assert machine_state(hass, m) == k.STATE_ERROR


async def test_octoprint_progress_is_a_percentage(hass: HomeAssistant) -> None:
    m = manual_machine(
        "manual_1", {"name": "Ender", "kind": k.KIND_PRINTER, "entities": {"progress": "sensor.ender_job_percentage"}}
    )
    m.integration = "octoprint"
    hass.states.async_set("sensor.ender_job_percentage", "1")
    assert snapshot(hass, m, k.STATE_RUNNING)["progress"] == 1


async def test_cleared_role_removes_the_found_entity(hass: HomeAssistant) -> None:
    m = _bambu(hass)
    assert "light" in m.entities
    machines = all_machines(hass, {m.id: {"entities": {"light": None}}})
    assert "light" not in machines[0].entities


def _device(hass: HomeAssistant, domain: str, name: str, model: str, entities: list[tuple[str, str]]) -> None:
    entry = MockConfigEntry(domain=domain)
    entry.add_to_hass(hass)
    dev = dr.async_get(hass).async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={(domain, name)}, name=name, model=model
    )
    reg = er.async_get(hass)
    for platform_domain, object_id in entities:
        reg.async_get_or_create(platform_domain, domain, object_id, suggested_object_id=object_id, device_id=dev.id)


async def test_job_status_wins_over_machine_status(hass: HomeAssistant) -> None:
    """Elegoo, Anycubic, Dremel and Moonraker: the job's status is the one read, whatever the alphabet says."""
    _device(
        hass,
        "elegoo_printer",
        "CC",
        "Centauri Carbon",
        [
            ("sensor", "cc_current_status"),
            ("sensor", "cc_print_status"),
            ("sensor", "cc_remaining_print_time"),
            ("sensor", "cc_box_temp"),
        ],
    )
    _device(
        hass,
        "anycubic_cloud",
        "Kobra",
        "Kobra 3",
        [
            ("sensor", "kobra_current_status"),
            ("sensor", "kobra_job_state"),
            ("sensor", "kobra_curr_hotbed_temp"),
            ("sensor", "kobra_target_hotbed_temp"),
            ("sensor", "kobra_job_eta"),
        ],
    )
    _device(
        hass,
        "dremel_3d_printer",
        "D45",
        "3D45",
        [
            ("sensor", "d45_job_phase"),
            ("sensor", "d45_extruder"),
            ("sensor", "d45_target_extruder_temperature"),
            ("sensor", "d45_platform_temperature"),
            ("sensor", "d45_completion_time"),
            ("binary_sensor", "d45_running"),
        ],
    )
    _device(
        hass,
        "moonraker",
        "Voron",
        "Klipper",
        [("sensor", "voron_current_print_state"), ("sensor", "voron_printer_state")],
    )
    by = {m.integration: m for m in all_machines(hass, {})}
    assert by["elegoo_printer"].entities["status"] == "sensor.cc_print_status"
    assert by["elegoo_printer"].entities["chamber"] == "sensor.cc_box_temp"
    assert by["anycubic_cloud"].entities["status"] == "sensor.kobra_job_state"
    assert by["anycubic_cloud"].entities["bed"] == "sensor.kobra_curr_hotbed_temp"
    assert by["anycubic_cloud"].entities["bed_target"] == "sensor.kobra_target_hotbed_temp"
    assert by["anycubic_cloud"].entities["end_time"] == "sensor.kobra_job_eta"
    d45 = by["dremel_3d_printer"].entities
    assert d45["status"] == "sensor.d45_job_phase" and d45["nozzle"] == "sensor.d45_extruder"
    assert (
        d45["nozzle_target"] == "sensor.d45_target_extruder_temperature"
        and d45["bed"] == "sensor.d45_platform_temperature"
    )
    assert d45["end_time"] == "sensor.d45_completion_time" and d45["running"] == "binary_sensor.d45_running"
    assert by["moonraker"].entities["status"] == "sensor.voron_current_print_state"
    # Elegoo's time left is in milliseconds.
    hass.states.async_set("sensor.cc_remaining_print_time", "3120000", {"unit_of_measurement": "ms"})
    assert snapshot(hass, by["elegoo_printer"], k.STATE_RUNNING)["remaining_min"] == 52


def test_state_words_of_the_new_integrations() -> None:
    for text, state in (
        ("building", k.STATE_RUNNING),  # Dremel
        ("lifting", k.STATE_RUNNING),  # Elegoo resin
        ("dropping", k.STATE_RUNNING),
        ("resuming", k.STATE_RUNNING),
        ("file_checking", k.STATE_PREPARING),
        ("downloading", k.STATE_PREPARING),  # Anycubic
        ("preheating_completed", k.STATE_PREPARING),
        ("resonance_testing_completed", k.STATE_PREPARING),
        ("complete", k.STATE_FINISHED),
        ("abort", k.STATE_IDLE),
        ("available", k.STATE_IDLE),
        ("printer_offline", k.STATE_OFFLINE),
        ("not_printing", k.STATE_IDLE),
    ):
        assert normalise(text) == state, text


async def test_disabled_entity_is_ignored_on_other_integrations(hass: HomeAssistant) -> None:
    entry = MockConfigEntry(domain="elegoo_printer")
    entry.add_to_hass(hass)
    dev = dr.async_get(hass).async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={("elegoo_printer", "cc2")}, name="CC2", model="Centauri Carbon"
    )
    reg = er.async_get(hass)
    reg.async_get_or_create(
        "sensor",
        "elegoo_printer",
        "cc2_print_status",
        suggested_object_id="cc2_print_status",
        device_id=dev.id,
        disabled_by=er.RegistryEntryDisabler.USER,
    )
    reg.async_get_or_create(
        "sensor",
        "elegoo_printer",
        "cc2_current_status",
        suggested_object_id="cc2_current_status",
        device_id=dev.id,
    )
    (machine,) = all_machines(hass, {})
    assert machine.entities["status"] == "sensor.cc2_current_status"


async def test_off_switch_and_unavailable_status_override_stale_state(hass: HomeAssistant) -> None:
    m = manual_machine(
        "manual_off",
        {
            "name": "P1S",
            "kind": k.KIND_PRINTER,
            "entities": {"status": "sensor.s", "error": "binary_sensor.e", "switch": "switch.p"},
        },
    )
    hass.states.async_set("switch.p", "off")
    hass.states.async_set("sensor.s", "idle")
    hass.states.async_set("binary_sensor.e", "on")
    assert machine_state(hass, m) == k.STATE_OFFLINE
    hass.states.async_set("switch.p", "on")
    hass.states.async_set("sensor.s", "unavailable")
    assert machine_state(hass, m) == k.STATE_OFFLINE
    hass.states.async_set("sensor.s", "idle")
    assert machine_state(hass, m) == k.STATE_ERROR


async def test_air_quality_and_speed_roles_are_discovered(hass: HomeAssistant) -> None:
    _device(
        hass,
        "bambu_lab",
        "X1",
        "X1C",
        [("select", "x1_speed_profile"), ("sensor", "x1_pm2_5")],
    )
    _device(hass, "xtool", "P2", "P2", [])
    entry = MockConfigEntry(domain="moonraker")
    entry.add_to_hass(hass)
    dev = dr.async_get(hass).async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={("moonraker", "k1")}, name="K1", model="K1"
    )
    er.async_get(hass).async_get_or_create(
        "sensor",
        "moonraker",
        "k1_particles",
        suggested_object_id="k1_particles",
        original_device_class="pm25",
        device_id=dev.id,
    )
    by = {m.integration: m for m in all_machines(hass, {})}
    assert by["bambu_lab"].entities["speed"] == "select.x1_speed_profile"
    assert by["bambu_lab"].entities["air_quality"] == "sensor.x1_pm2_5"
    assert by["moonraker"].entities["air_quality"] == "sensor.k1_particles"
    hass.states.async_set("select.x1_speed_profile", "sport")
    hass.states.async_set("sensor.x1_pm2_5", "42")
    view = snapshot(hass, by["bambu_lab"], k.STATE_RUNNING)
    assert view["speed"] == "sport" and view["air_quality"] == 42


async def test_new_known_integrations_discovery(hass: HomeAssistant) -> None:
    _device(
        hass,
        "flashforge",
        "FF",
        "Adventurer 4",
        [("sensor", "ff_print_status"), ("sensor", "ff_nozzle_temperature"), ("sensor", "ff_bed_temperature")],
    )
    _device(
        hass,
        "flashforge_adventurer_5",
        "AD5M",
        "Adventurer 5M",
        [("sensor", "ad5m_print_status"), ("sensor", "ad5m_nozzle_temperature"), ("sensor", "ad5m_bed_temperature")],
    )
    _device(
        hass,
        "ultimaker",
        "UM",
        "S5",
        [("sensor", "um_printer_status"), ("sensor", "um_hotend_1_temperature")],
    )
    _device(
        hass,
        "prusa_connect",
        "MK4S",
        "MK4S",
        [("sensor", "mk4s_state"), ("sensor", "mk4s_progress")],
    )
    reg = er.async_get(hass)
    ac_entry = MockConfigEntry(domain="ac_infinity")
    ac_entry.add_to_hass(hass)
    ac_dev = dr.async_get(hass).async_get_or_create(
        config_entry_id=ac_entry.entry_id,
        identifiers={("ac_infinity", "ac1")},
        name="CLOUDLINE T6",
        model="CLOUDLINE T6",
    )
    reg.async_get_or_create("fan", "ac_infinity", "ac_fan", suggested_object_id="ac_fan", device_id=ac_dev.id)
    reg.async_get_or_create(
        "sensor",
        "ac_infinity",
        "ac_temp",
        suggested_object_id="ac_temp",
        original_device_class="temperature",
        device_id=ac_dev.id,
    )
    reg.async_get_or_create(
        "sensor",
        "ac_infinity",
        "ac_hum",
        suggested_object_id="ac_hum",
        original_device_class="humidity",
        device_id=ac_dev.id,
    )
    by = {m.integration: m for m in all_machines(hass, {})}
    assert by["flashforge"].kind == k.KIND_PRINTER and by["flashforge"].brand == "FlashForge"
    assert by["flashforge"].entities["status"] == "sensor.ff_print_status"
    assert by["flashforge"].entities["nozzle"] == "sensor.ff_nozzle_temperature"
    assert by["flashforge"].entities["bed"] == "sensor.ff_bed_temperature"
    assert by["flashforge_adventurer_5"].kind == k.KIND_PRINTER
    assert by["flashforge_adventurer_5"].brand == "FlashForge"
    assert by["ultimaker"].kind == k.KIND_PRINTER and by["ultimaker"].brand == "UltiMaker"
    assert by["ultimaker"].entities["status"] == "sensor.um_printer_status"
    assert by["ultimaker"].entities["nozzle"] == "sensor.um_hotend_1_temperature"
    assert by["prusa_connect"].kind == k.KIND_PRINTER and by["prusa_connect"].brand == "Prusa"
    assert by["prusa_connect"].entities["status"] == "sensor.mk4s_state"
    assert by["prusa_connect"].entities["progress"] == "sensor.mk4s_progress"
    assert by["ac_infinity"].kind == k.KIND_EXTRACTOR and by["ac_infinity"].brand == "AC Infinity"
    assert by["ac_infinity"].entities["switch"] == "fan.ac_fan"
    assert by["ac_infinity"].entities["temperature"] == "sensor.ac_temp"
    assert by["ac_infinity"].entities["humidity"] == "sensor.ac_hum"


async def test_the_fans_of_a_printer_are_not_its_power(hass: HomeAssistant) -> None:
    """A part cooling fan at rest made an idle printer look offline, and was « turned off » in place of its plug."""
    _device(
        hass,
        "bambu_lab",
        "P1S",
        "P1S",
        [("sensor", "p1s_print_status"), ("fan", "p1s_aux_fan"), ("switch", "p1s_smart_plug")],
    )
    hass.states.async_set("sensor.p1s_print_status", "idle")
    hass.states.async_set("fan.p1s_aux_fan", "off")
    (printer,) = all_machines(hass, {})
    assert printer.entities["switch"] == "switch.p1s_smart_plug"
    assert machine_state(hass, printer) == k.STATE_IDLE
