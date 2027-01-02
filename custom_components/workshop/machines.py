"""Machines of the workshop: found from their integrations' devices, or added by hand from entities.

Everything here reads the registries and the states only: the manager calls it at each evaluation.
"""

from __future__ import annotations

import re
import uuid
from collections import Counter
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from math import isfinite
from typing import Any

from homeassistant.core import HomeAssistant, State
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.util.unit_conversion import (
    DistanceConverter,
    EnergyConverter,
    MassConverter,
    PowerConverter,
    TemperatureConverter,
    VolumeConverter,
)

from . import const as k

# Roles found on an integration's entities, most specific first: a word of the role must appear in the entity's
# object id, translation key or original name (words joined by "_"). A target is tried before its temperature.
ROLE_WORDS: tuple[tuple[str, tuple[str, ...], tuple[str, ...]], ...] = (
    # (role, domains, words)
    (
        "nozzle_target",
        ("sensor", "number"),
        ("target_nozzle", "nozzle_target", "target_nozzle_temperature", "target_extruder"),
    ),
    (
        "bed_target",
        ("sensor", "number"),
        ("target_bed", "bed_target", "target_bed_temperature", "target_hotbed", "target_platform"),
    ),
    ("total_layers", ("sensor",), ("total_layer_count", "total_layers", "total_layer", "layer_count")),
    ("layer", ("sensor",), ("current_layer", "layer")),
    ("progress", ("sensor",), ("print_progress", "job_percentage", "percent_complete", "progress")),
    ("remaining", ("sensor",), ("remaining_time", "time_remaining", "print_time_left", "time_left", "remaining")),
    (
        "end_time",
        ("sensor",),
        ("end_time", "estimated_finish_time", "finish_time", "estimated_end", "job_end", "completion_time", "job_eta"),
    ),
    ("job_name", ("sensor",), ("task_name", "gcode_filename", "current_file", "file_name", "print_name", "job_name")),
    # The job's status before the machine's: Elegoo's print_status, Moonraker's current_print_state, Anycubic's
    # job_state and Dremel's job_phase tell paused, finished and failed; a current_status or Klipper's printer_state
    # only busy or not.
    (
        "status",
        ("sensor",),
        (
            "print_status",
            "print_state",
            "job_state",
            "job_phase",
            "current_stage",
            "printer_state",
            "current_state",
            "status",
            "state",
        ),
    ),
    (
        "nozzle",
        ("sensor",),
        ("nozzle_temperature", "nozzle_temp", "extruder_temperature", "hotend", "tool0", "nozzle", "extruder"),
    ),
    ("bed", ("sensor",), ("bed_temperature", "heater_bed", "bed_temp", "bed", "hotbed_temp", "platform_temperature")),
    ("chamber", ("sensor",), ("chamber_temperature", "chamber_temp", "chamber", "enclosure", "box_temp")),
    ("weight", ("sensor",), ("print_weight", "filament_used", "used_weight", "print_volume")),
    ("error", ("binary_sensor", "sensor"), ("print_error", "hms_errors", "hms", "error")),
    ("light", ("light",), ("chamber_light", "light")),
    ("camera", ("camera",), ("camera", "chamber", "")),
    ("cover", ("image",), ("cover_image", "cover", "thumbnail", "preview")),
    ("running", ("binary_sensor",), ("running", "is_busy", "job_in_progress")),
    ("pause", ("button",), ("pause",)),
    ("resume", ("button",), ("resume",)),
    ("stop", ("button",), ("stop", "cancel")),
    ("speed", ("sensor", "select"), ("speed_profile", "print_speed", "speed")),
    ("air_quality", ("sensor",), ("air_quality", "pm25", "pm2_5", "tvoc", "voc")),
)

# The first state whose words a status holds. Offline comes first ("printer_offline" is not printing), preparing before
# finished ("preheating_completed"); a negated status ("not_printing") is idle (see normalise).
STATE_WORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    (k.STATE_OFFLINE, ("offline", "unavailable", "disconnect")),
    (k.STATE_ERROR, ("error", "fault")),
    (k.STATE_FAILED, ("fail",)),
    (k.STATE_PAUSED, ("pause",)),
    (
        k.STATE_PREPARING,
        (
            "prepar",
            "heat",
            "slic",
            "init",
            "level",
            "calibrat",
            "homing",
            "change_filament",
            "check",
            "load",
            "transfer",
            "resonance",
            "testing",
            "feeding",
        ),
    ),
    (k.STATE_FINISHED, ("finish", "complete", "done", "success")),
    (
        k.STATE_RUNNING,
        (
            "print",
            "running",
            "busy",
            "work",
            "engrav",
            "cut",
            "mill",
            "carv",
            "expos",
            "dry",
            "build",
            "drop",
            "lift",
            "resum",
        ),
    ),
    (
        k.STATE_IDLE,
        ("idle", "standby", "ready", "operational", "cancel", "stop", "abort", "available", "unknown", "off"),
    ),
)


@dataclass
class Machine:
    """A machine or a piece of equipment, and the entities that describe it."""

    id: str
    name: str
    kind: str
    brand: str = ""
    model: str = ""
    integration: str = ""
    manual: bool = False
    device_id: str | None = None
    entities: dict[str, str] = field(default_factory=dict)
    sub_devices: list[str] = field(default_factory=list)  # e.g. the AMS units of a Bambu Lab printer
    settings: dict[str, Any] = field(default_factory=dict)
    equipment: dict[str, str] = field(default_factory=dict)  # read-only sensors, not configurable actions
    planned_weight: bool = False  # the weight is the slicer's for the whole job, not what was used so far


def _bambu_sensors(machine: Machine, entries: Iterable[er.RegistryEntry]) -> None:
    """Keep the two tools and the rack separate from the printer's generic roles."""
    for entry in entries:
        if entry.platform != "bambu_lab" or entry.disabled_by or entry.domain not in ("sensor", "binary_sensor"):
            continue
        key = entry.translation_key or ""
        if key in ("hotend_rack_hotend", "hotend_rack_hotend_used_time"):
            # Both sensors share the same internal slot suffix even after an entity rename.
            if match := re.search(r"_(hotend_\d+(?:_used_time)?)$", entry.unique_id):
                machine.equipment[match[1]] = entry.entity_id
        elif key in (
            "active_nozzle",
            "total_usage_hours",
            "developer_lan_mode",
            "mqtt_encryption",
            "hybrid_mode_blocks_control",
        ) or re.fullmatch(
            r"(left|right)_(nozzle_temp|target_nozzle_temp|nozzle_diameter|extruder_tray|extruder_filament_state)", key
        ):
            machine.equipment[key] = entry.entity_id


def weight_key(entry: er.RegistryEntry, device: dr.DeviceEntry | None) -> str | None:
    """The attribute of Bambu Lab's print weight that tells the grams printed from this slot.

    None for an external spool: which one is « External Spool » depends on the number of nozzles, but it is always
    the spool in use.
    """
    if entry.platform != "bambu_lab":
        return None
    slot = re.search(r"_tray_(\d+)$", entry.unique_id)
    unit = re.search(r"_(AMS_\w+)$", (device and device.name) or "")
    if slot is None or unit is None:
        return None
    number = unit[1].removeprefix("AMS_")
    if number.isdigit() and int(number) >= 128:  # an AMS HT holds one spool, and is numbered from 128
        return f"AMS HT {int(number) - 127}"
    if number == "17":  # the AMS Lite of an A2L
        return f"AMS Lite Tray {slot[1]}"
    return f"{unit[1].replace('_', ' ')} Tray {slot[1]}"


def _words(entry: er.RegistryEntry) -> str:
    object_id = entry.entity_id.split(".", 1)[1]
    parts = [object_id, entry.translation_key or "", (entry.original_name or "").lower().replace(" ", "_")]
    return " ".join(parts)


def match_roles(entries: Iterable[er.RegistryEntry]) -> dict[str, str]:
    """The role of each entity of a device: the first role whose words it holds, one entity per role."""
    roles: dict[str, str] = {}
    pending = sorted(entries, key=lambda e: e.entity_id)
    taken: set[str] = set()
    for role, domains, words in ROLE_WORDS:
        # The words in their order of priority, then the entities: print_status wins over current_status.
        found = next(
            (
                entry
                for w in words
                for entry in pending
                if entry.entity_id not in taken
                and entry.domain in domains
                and (w == "" or re.search(rf"(^|[_ ]){re.escape(w)}($|[_ ])", _words(entry)))
            ),
            None,
        )
        if found is not None:
            roles[role] = found.entity_id
            taken.add(found.entity_id)
    for entry in pending:
        if entry.entity_id in taken:
            continue
        dc = entry.device_class or entry.original_device_class
        if entry.domain == "sensor" and dc == "power" and "power" not in roles:
            roles["power"] = entry.entity_id
        elif entry.domain == "sensor" and dc == "energy" and "energy" not in roles:
            roles["energy"] = entry.entity_id
        elif entry.domain == "sensor" and dc == "humidity" and "humidity" not in roles:
            roles["humidity"] = entry.entity_id
        elif (
            entry.domain == "sensor"
            and dc == "temperature"
            and "temperature" not in roles
            and not (entry.platform == "bambu_lab" and (entry.translation_key or "").endswith("_temp"))
        ):
            roles["temperature"] = entry.entity_id
        elif (
            entry.domain == "sensor"
            and dc in ("pm25", "volatile_organic_compounds", "volatile_organic_compounds_parts", "aqi")
            and "air_quality" not in roles
        ):
            roles["air_quality"] = entry.entity_id
        elif (
            entry.domain == "switch"
            and "switch" not in roles
            and re.search(r"power|plug|outlet|socket", entry.entity_id)
        ):
            roles["switch"] = entry.entity_id
    return roles


def machine_kind(domain: str, model: str) -> str:
    kind = k.KNOWN_INTEGRATIONS[domain][0]
    if kind == k.KIND_PRINTER and any(word in f"{model.lower()} " for word in k.RESIN_MODELS):
        return k.KIND_RESIN
    return kind


def discover(hass: HomeAssistant) -> list[Machine]:
    """The machines of the integrations the workshop knows, one per device (sub-devices joined to their printer)."""
    dev_reg = dr.async_get(hass)
    ent_reg = er.async_get(hass)
    found: dict[str, tuple[dr.DeviceEntry, str]] = {}
    for entry in hass.config_entries.async_entries():
        if entry.domain not in k.KNOWN_INTEGRATIONS:
            continue
        for device in dr.async_entries_for_config_entry(dev_reg, entry.entry_id):
            found.setdefault(device.id, (device, entry.domain))
    machines: dict[str, Machine] = {}
    subs: list[dr.DeviceEntry] = []
    for device, domain in found.values():
        if device.disabled_by:
            continue
        # These Bambu devices describe inventory and tooling, not printers or AMS units.
        if domain == "bambu_lab" and device.model in {"Filament Manager", "Filament Inventory"}:
            continue
        if device.via_device_id:
            subs.append(device)
            continue
        if domain == "bambu_lab" and device.model == "Hotend Rack":
            continue
        model = device.model or ""
        machine = Machine(
            id=f"device_{device.id}",
            name=device.name_by_user or device.name or model or domain,
            kind=machine_kind(domain, model),
            brand=k.KNOWN_INTEGRATIONS[domain][1]
            if domain not in ("octoprint", "moonraker")
            else (device.manufacturer or ""),
            model=model,
            integration=domain,
            device_id=device.id,
        )
        entries = [e for e in er.async_entries_for_device(ent_reg, device.id) if not e.disabled_by]
        if domain == "bambu_lab":
            _bambu_sensors(machine, entries)
            generated = re.fullmatch(rf"{re.escape(model)}_[A-Za-z0-9]{{10,}}", machine.name)
            if not device.name_by_user and model and generated:
                machine.name = model
            # Extra targets and tool sensors must not be mistaken for chamber or ambient temperature.
            entries = [
                e
                for e in entries
                if e.entity_id not in machine.equipment.values() and e.translation_key != "target_chamber_temp"
            ]
        machine.entities = match_roles(entries)
        # An extractor or a dryer is its fan. The fans of a printer cool the print: they never tell nor cut its power.
        if machine.kind in (k.KIND_EXTRACTOR, k.KIND_DRYER) and "switch" not in machine.entities:
            fan = min((e.entity_id for e in entries if e.domain == "fan"), default=None)
            if fan is not None:
                machine.entities["switch"] = fan
        if domain == "bambu_lab":
            for sensor in entries:
                if sensor.domain == "sensor" and sensor.translation_key in ("bed_temp", "chamber_temp", "nozzle_temp"):
                    machine.entities[sensor.translation_key.removesuffix("_temp")] = sensor.entity_id
        machines[device.id] = machine
    for device in subs:
        if (parent := machines.get(device.via_device_id or "")) is not None:
            if parent.integration == "bambu_lab" and device.model == "Hotend Rack":
                _bambu_sensors(parent, er.async_entries_for_device(ent_reg, device.id))
                continue
            parent.sub_devices.append(device.id)
    return list(machines.values())


def manual_machine(machine_id: str, conf: Mapping[str, Any]) -> Machine:
    """A machine added by hand: its kind, name and the entities of its roles."""
    entities = {role: eid for role, eid in (conf.get("entities") or {}).items() if role in k.ROLES and eid}
    return Machine(
        id=machine_id,
        name=str(conf.get("name") or machine_id),
        kind=conf.get("kind") if conf.get("kind") in k.KINDS else k.KIND_PRINTER,
        brand=str(conf.get("brand") or ""),
        model=str(conf.get("model") or ""),
        manual=True,
        entities=entities,
    )


def all_machines(hass: HomeAssistant, overrides: Mapping[str, Mapping[str, Any]]) -> list[Machine]:
    """Found machines with their overrides (name, kind, entities, settings), then the ones added by hand."""
    found = discover(hass)
    known = {m.id for m in found}
    result: list[Machine] = []
    for machine in found:
        conf = overrides.get(machine.id) or {}
        machine.settings = dict(conf)
        if conf.get("name"):
            machine.name = str(conf["name"])
        if conf.get("kind") in k.KINDS:
            machine.kind = conf["kind"]
        machine.brand = str(conf.get("brand") or machine.brand)
        machine.model = str(conf.get("model") or machine.model)
        for role, entity_id in (conf.get("entities") or {}).items():
            if role not in k.ROLES:
                continue
            if entity_id:
                machine.entities[role] = entity_id
            else:  # cleared in the editor: the entity found for this role is not used
                machine.entities.pop(role, None)
        result.append(machine)
    for machine_id, conf in overrides.items():
        if machine_id not in known and conf.get("manual"):
            machine = manual_machine(machine_id, conf)
            machine.settings = dict(conf)
            result.append(machine)
    ent_reg = er.async_get(hass)
    for machine in result:
        entry = ent_reg.async_get(machine.entities.get("weight", ""))
        machine.planned_weight = entry is not None and "print_weight" in _words(entry)
    order = {kind: i for i, kind in enumerate(k.KINDS)}
    return sorted(result, key=lambda m: (order.get(m.kind, 99), m.name.lower()))


# ── State ──


def finite(value: Any) -> float | None:
    """A number, or None: "nan" and "inf" are numbers for float(), but would break the sums and the rounding."""
    try:
        result = float(value)
    except (TypeError, ValueError):
        return None
    return result if isfinite(result) else None


def number(state: State | None) -> float | None:
    return None if state is None else finite(state.state)


def _converted(state: State | None, converter: Any, unit: str) -> float | None:
    """A measure in `unit`; as it is when its own unit is missing or of another kind."""
    value = number(state)
    if value is None or state is None:
        return None
    own = state.attributes.get("unit_of_measurement")
    return converter.convert(value, own, unit) if own in converter.VALID_UNITS else value


def energy_kwh(state: State | None) -> float | None:
    return _converted(state, EnergyConverter, "kWh")


def power_w(state: State | None) -> float | None:
    return _converted(state, PowerConverter, "W")


def material(state: State | None) -> float | None:
    """Material in grams (millilitres for resin). A length of filament (Klipper) is weighed as 1.75 mm PLA."""
    unit = None if state is None else state.attributes.get("unit_of_measurement")
    if unit in DistanceConverter.VALID_UNITS:
        metres = _converted(state, DistanceConverter, "m")
        return None if metres is None else metres * k.GRAMS_PER_METRE
    if unit in VolumeConverter.VALID_UNITS:
        return _converted(state, VolumeConverter, "mL")
    return _converted(state, MassConverter, "g")


def cooled_down(hass: HomeAssistant, machine: Machine, limit: float) -> bool:
    """Every nozzle and the bed are under `limit` °C. One that says nothing may still be hot."""
    ids = [machine.entities[role] for role in ("nozzle", "bed") if role in machine.entities]
    ids += [eid for key, eid in machine.equipment.items() if key in ("left_nozzle_temp", "right_nozzle_temp")]
    temps = [_converted(hass.states.get(eid), TemperatureConverter, "°C") for eid in ids]
    return all(temp is not None and temp < limit for temp in temps)


def max_nozzle_temp(hass: HomeAssistant, machine: Machine) -> float | None:
    """Highest reported nozzle temperature in °C, or None when unavailable."""
    ids = [machine.entities["nozzle"]] if "nozzle" in machine.entities else []
    ids += [eid for key, eid in machine.equipment.items() if key in ("left_nozzle_temp", "right_nozzle_temp")]
    temps = [t for eid in ids if (t := _converted(hass.states.get(eid), TemperatureConverter, "°C")) is not None]
    return max(temps) if temps else None


def rack_heads(hass: HomeAssistant, machine: Machine) -> list[dict[str, Any]]:
    """Match counters to physical heads. Never persist or expose their serial numbers."""
    heads = []
    for key, entity in machine.equipment.items():
        if not re.fullmatch(r"hotend_\d+", key):
            continue
        state = hass.states.get(entity)
        if state is None or state.attributes.get("slot") is None:
            continue
        serial = str(state.attributes.get("serial") or "").strip()
        ref = None
        if state.state in ("mounted", "docked") and serial.strip("0") and serial.lower() not in ("unknown", "none"):
            ref = uuid.uuid5(uuid.NAMESPACE_URL, f"workshop:{machine.id}:{serial}").hex
        eid = machine.equipment.get(f"{key}_used_time")
        usage = hass.states.get(eid) if eid else None
        hours = number(usage)
        if (
            usage is None
            or usage.attributes.get("unit_of_measurement", "h") != "h"
            or not (hours is not None and hours >= 0)
        ):
            hours = None
        heads.append({"ref": ref, "slot": state.attributes["slot"], "hours": hours, "entity": entity})
    counts = Counter(h["ref"] for h in heads)
    for head in heads:
        if counts[head["ref"]] > 1:
            head["ref"] = None
    return sorted(heads, key=lambda h: h["slot"])


def normalise(text: str | None) -> str | None:
    """A status text of any integration → one of the workshop's states (None when it says nothing)."""
    if text is None:
        return None
    value = str(text).strip().lower().replace(" ", "_").replace("-", "_")
    if value in ("", "none"):
        return None
    if re.search(r"(^|_)(not|no|non)_", value):
        return k.STATE_IDLE
    for state, words in STATE_WORDS:
        if any(w in value for w in words):
            return state
    return None


def has_error(state: State | None) -> bool:
    return state is not None and (state.state == "on" or (number(state) or 0) > 0)


def machine_state(hass: HomeAssistant, machine: Machine) -> str:
    """The normalised state: the status entity first, else activity (binary sensor, power, progress)."""
    get = hass.states.get
    ents = machine.entities
    status = get(ents["status"]) if "status" in ents else None
    error = get(ents["error"]) if "error" in ents else None
    switch = get(ents["switch"]) if "switch" in ents else None
    said = None if status is None or status.state in ("unavailable", "unknown") else normalise(status.state)
    # A machine still at work stays at work: many errors are warnings (a Bambu Lab HMS about the AMS humidity)
    # that must not end the job; they still show as an alert.
    if said in k.ACTIVE_STATES:
        return said
    if switch is not None and switch.state == "off":
        return k.STATE_OFFLINE
    if status is not None and status.state == "unavailable":
        return k.STATE_OFFLINE
    if has_error(error):
        return k.STATE_ERROR
    if said is not None:
        return said
    running = get(ents["running"]) if "running" in ents else None
    if running is not None:
        if running.state == "unavailable":
            return k.STATE_OFFLINE
        return k.STATE_RUNNING if running.state == "on" else k.STATE_IDLE
    power = power_w(get(ents["power"])) if "power" in ents else None
    if power is not None:
        configured = machine.settings.get("power_threshold")
        threshold = float(configured) if configured is not None else 20
        # At zero, any power at all: a machine that draws nothing is at rest.
        running_now = power >= threshold if threshold else power > 0
        return k.STATE_RUNNING if running_now else k.STATE_IDLE
    progress = number(get(ents["progress"])) if "progress" in ents else None
    if progress is not None and 0 < progress < 100:
        return k.STATE_RUNNING
    if status is not None or switch is not None:
        return k.STATE_IDLE
    return k.STATE_OFFLINE if not ents else k.STATE_IDLE


def says_nothing(hass: HomeAssistant, machine: Machine) -> bool:
    """The entity that tells the machine's activity has no reading (Home Assistant or the integration is starting)."""
    role = next((r for r in ("status", "running", "power", "progress") if r in machine.entities), None)
    if role is None:
        return False
    state = hass.states.get(machine.entities[role])
    return state is None or state.state in ("unknown", "unavailable")


def minutes(state: State | None) -> float | None:
    """A remaining time in minutes (sensors in min, h or s)."""
    value = number(state)
    if value is None or state is None:
        return None
    unit = str(state.attributes.get("unit_of_measurement") or "min").lower()
    factor = {
        "ms": 1 / 60000,
        "milliseconds": 1 / 60000,
        "s": 1 / 60,
        "seconds": 1 / 60,
        "h": 60,
        "hours": 60,
        "d": 1440,
    }
    return value * factor.get(unit, 1)


def snapshot(hass: HomeAssistant, machine: Machine, state: str) -> dict[str, Any]:
    """What the panel shows of a machine."""
    get = hass.states.get
    ents = machine.entities

    def val(role: str) -> float | None:
        return number(get(ents[role])) if role in ents else None

    def text(role: str) -> str | None:
        st = get(ents[role]) if role in ents else None
        return None if st is None or st.state in ("unknown", "unavailable", "") else st.state

    progress = val("progress")
    error = get(ents["error"]) if "error" in ents else None
    warned = has_error(error)
    light = get(ents["light"]) if "light" in ents else None
    switch = get(ents["switch"]) if "switch" in ents else None
    return {
        "id": machine.id,
        "name": machine.name,
        "kind": machine.kind,
        "brand": machine.brand,
        "model": machine.model,
        "integration": machine.integration,
        "manual": machine.manual,
        "hidden": bool(machine.settings.get(k.CONF_HIDDEN)),
        "drawing": machine.settings.get("drawing") or None,
        "device_id": machine.device_id,
        "entities": dict(ents),
        "equipment": dict(machine.equipment),
        "heads": rack_heads(hass, machine),
        "state": state,
        "status_text": text("status"),
        "progress": None if progress is None else round(max(0.0, min(100.0, progress)), 1),
        "remaining_min": minutes(get(ents["remaining"])) if "remaining" in ents else None,
        "end_time": text("end_time"),
        "job": text("job_name"),
        "layer": val("layer"),
        "total_layers": val("total_layers"),
        "nozzle": val("nozzle"),
        "nozzle_target": val("nozzle_target"),
        "bed": val("bed"),
        "bed_target": val("bed_target"),
        "chamber": val("chamber"),
        "temperature": val("temperature"),
        "humidity": val("humidity"),
        "power_w": power_w(get(ents["power"])) if "power" in ents else None,
        "air_quality": val("air_quality"),
        "speed": text("speed"),
        "light_on": None if light is None else light.state == "on",
        "switch_on": None if switch is None else switch.state == "on",
        "camera": ents.get("camera"),
        "cover": ents.get("cover"),
        "has_error": warned,
        "cancelled": error is not None and error.attributes.get("code") == k.CANCELLED_CODE,
        # The text of an error sensor; a binary sensor has none ("on").
        "error": (text("error") if text("error") not in ("on", "off") else None) if warned else None,
        "actions": [a for a in ("pause", "resume", "stop") if a in ents],
    }
