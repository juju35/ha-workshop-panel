"""Materials: the spools loaded in the machines (AMS, CFS…) and the stock (Spoolman, Filament Manager, SpoolTracker)."""

from __future__ import annotations

import colorsys
import re
from collections.abc import Iterable, Mapping
from typing import Any

from homeassistant.core import HomeAssistant, State
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er

from .machines import Machine, finite, minutes, number, weight_key

TagIndex = dict[str, int | None]
AMS_HT_FIRST = 128  # Bambu Lab numbers the AMS from 1 and the AMS HT from 128
AMS_LITE_BUILT_IN = 17  # the only AMS Lite of an A2L: a bus address, not a count
AMS_LAST = 1000  # after the numbered units
# The two sensors that the HA Filament SpoolTracker app publishes, always under these ids.
SPOOLTRACKER_SPOOLS = "sensor.spooltracker_available_spools"
SPOOLTRACKER_ACTIVE = "sensor.spooltracker_active_spool_remaining_g"
GREY_CHROMA = 0.12  # under it a color is a white, a grey or a black


def _tag(value: Any) -> str:
    """Compare Bambu tray UUIDs and inventory RFID values, ignoring placeholder tags."""
    tag = str(value or "").strip().replace("-", "").upper()
    return tag if tag.strip("0") and tag not in {"UNKNOWN", "NONE", "UNAVAILABLE"} else ""


def low_stock(row: dict[str, Any], threshold: float) -> bool:
    """A depleted spool is empty, not a nearly empty spool."""
    grams = row["remaining_g"]
    return grams is not None and 0 < grams < threshold


def _color(value: Any) -> str | None:
    """#RRGGBB from #RRGGBBAA, RRGGBB or a CSS color; None when there is none."""
    if not value:
        return None
    text = str(value).strip()
    if not text.startswith("#") and len(text) in (6, 8) and all(c in "0123456789abcdefABCDEF" for c in text):
        text = f"#{text}"
    text = text[:7] if text.startswith("#") and len(text) >= 7 else text
    return text if re.fullmatch(r"#[0-9a-fA-F]{3,6}|[a-zA-Z]+|(rgb|hsl)a?\([\d\s.,%/]+\)", text) else None


def _pct(value: Any) -> float | None:
    pct = finite(value)
    return None if pct is None or pct < 0 else min(pct, 100.0)


def tray(state: State) -> dict[str, Any] | None:
    """A loaded spool from a tray entity of a multi-material unit (attributes color + type or material)."""
    a = state.attributes
    material = a.get("type") or a.get("material") or a.get("filament_type")
    if a.get("color") is None and material is None:
        return None
    empty = bool(a.get("empty")) or state.state == "Empty" or (material in (None, "", "Empty") and not a.get("color"))
    remain = _pct(a.get("remain", a.get("remaining_percent")))
    grams = finite(a.get("remaining_weight_g"))
    if grams is None and a.get("unit_of_measurement") == "g":
        grams = number(state)
    return {
        "entity_id": state.entity_id,
        "name": a.get("name") or a.get("filament_name") or material or "",
        "material": material or "",
        "color": _color(a.get("color") or a.get("color_hex")),
        "remain_pct": remain,
        "grams": grams if grams is not None and grams >= 0 else None,
        "active": bool(a.get("active") or a.get("in_use") or a.get("in_extruder")),
        "empty": empty,
    }


def _ams_name(device: dr.DeviceEntry) -> tuple[int, str] | None:
    """The place and the name of a Bambu Lab unit: its real model, then its number on the printer.

    The integration names it « H2C_<serial>_AMS_<number> ». None when that is not its name, or when the user named it.
    """
    match = re.search(r"(?:^|_)AMS_(\w+)$", device.name or "", re.IGNORECASE)
    if device.name_by_user or not match:
        return None
    model = device.model if (device.model or "").startswith("AMS") else None
    if not match[1].isdecimal():  # built into the printer and named after its model (AMS 3H, AMS 3P)
        return (AMS_LAST, model) if model else None
    number = int(match[1])
    if number >= AMS_HT_FIRST:
        return number, f"{model or 'AMS HT'} {number - AMS_HT_FIRST + 1}"
    if model == "AMS Lite" and number == AMS_LITE_BUILT_IN:
        return number, model
    return number, f"{model or 'AMS'} {number}"


def loaded_units(hass: HomeAssistant, machine: Machine) -> list[dict[str, Any]]:
    """The units of a machine and their slots: its own trays (external spool) and those of its sub-devices."""
    dev_reg = dr.async_get(hass)
    ent_reg = er.async_get(hass)
    units: list[tuple[int, dict[str, Any]]] = []
    for device_id in [machine.device_id, *machine.sub_devices]:
        if not device_id:
            continue
        device = dev_reg.async_get(device_id)
        slots: list[dict[str, Any]] = []
        temperature = humidity = None
        sensors: dict[str, str] = {}
        drying: dict[str, Any] = {}
        for entry in sorted(er.async_entries_for_device(ent_reg, device_id), key=lambda e: e.entity_id):
            state = hass.states.get(entry.entity_id)
            if state is None:
                continue
            if entry.platform == "bambu_lab" and entry.translation_key == "drying":
                if state.state in ("on", "off"):
                    drying["active"] = state.state == "on"
                continue
            if entry.domain != "sensor":
                continue
            if entry.platform == "bambu_lab":
                if entry.translation_key == "remaining_drying_time":
                    drying["minutes"] = minutes(state)
                elif entry.translation_key == "drying_temperature":
                    drying["target"] = number(state)
                elif entry.translation_key == "drying_duration":
                    drying["duration"] = minutes(state)
            # Only actual trays carry filament. The active-tray mirror, hotends and
            # extruder sensors also have material attributes. A drying target is
            # not a measurement of the AMS enclosure.
            if entry.platform == "bambu_lab" and entry.translation_key not in {
                None,
                "tray",
                "external_spool",
                "ams_temp",
                "humidity",
            }:
                continue
            dc = entry.device_class or entry.original_device_class
            if device_id != machine.device_id and dc == "humidity":
                humidity = number(state)
                sensors["humidity"] = entry.entity_id
            elif device_id != machine.device_id and dc == "temperature":
                temperature = number(state)
                sensors["temperature"] = entry.entity_id
            elif (slot := tray(state)) is not None:
                if entry.translation_key == "external_spool":
                    if slot["empty"]:
                        continue
                    slot["external"] = True
                slot["weight_key"] = weight_key(entry, device)
                slots.append(slot)
        if slots:
            name = (device.name_by_user or device.name) if device and device_id != machine.device_id else None
            order = AMS_LAST
            if name and device and machine.integration == "bambu_lab" and (known := _ams_name(device)):
                order, name = known
            unit = {"name": name, "temperature": temperature, "humidity": humidity, "slots": slots}
            unit["sensors"] = sensors
            if "active" in drying:
                if device and device_id != machine.device_id and device.model in ("AMS 2 Pro", "AMS HT", "AMS 3H"):
                    drying.update(device=device_id, model=device.model)
                unit["drying"] = drying
            units.append((order, unit))
    return [unit for _, unit in sorted(units, key=lambda u: u[0])]


def _spoolman(states: Iterable[State], ent_reg: er.EntityRegistry) -> list[dict[str, Any]]:
    rows = []
    for state in states:
        entry = ent_reg.async_get(state.entity_id)
        if entry is None or entry.platform != "spoolman" or state.domain != "sensor":
            continue
        a = state.attributes
        if "remaining_weight" not in a and "filament_name" not in a:
            continue
        remaining = number(state) if a.get("remaining_weight") is None else finite(a.get("remaining_weight"))
        initial = finite(a.get("initial_weight") or a.get("filament_weight"))
        rows.append(
            {
                "source": "spoolman",
                "entity_id": state.entity_id,
                "name": a.get("filament_name") or a.get("friendly_name") or "",
                "vendor": a.get("filament_vendor_name") or "",
                "material": a.get("filament_material") or "",
                "color": _color(a.get("filament_color_hex")),
                "remaining_g": remaining,
                "initial_g": initial,
                "price": finite(a.get("price") or a.get("filament_price")),
                "location": a.get("location") or "",
            }
        )
    return rows


def _filament_manager(states: Iterable[State]) -> list[dict[str, Any]]:
    """Rows of a `spools` list attribute (the Filament Manager add-on, the Bambu Lab inventory sensor)."""
    rows = []
    seen: set[tuple[str, str, str]] = set()
    # The same RFID spool can be listed by two sources (the add-on and the Bambu inventory).
    tag_owner: dict[str, str] = {}
    for state in states:
        spools = state.attributes.get("spools")
        if state.domain != "sensor" or not isinstance(spools, list) or "low_stock" in state.entity_id:
            continue
        if state.entity_id == SPOOLTRACKER_SPOOLS:  # a source of its own
            continue
        for position, spool in enumerate(spools):
            if not isinstance(spool, dict):
                continue
            tag = _tag(spool.get("rfid"))
            # Identical colours and materials are not proof of identity.
            if spool.get("id") is not None:
                key = (state.entity_id, "id", str(spool["id"]))
            elif tag:
                key = (state.entity_id, "tag", tag)
            else:
                key = (state.entity_id, "position", str(position))
            if key in seen or (tag and tag_owner.setdefault(tag, state.entity_id) != state.entity_id):
                continue
            seen.add(key)
            remaining = next(
                (spool[k] for k in ("remaining_g", "current_weight_g", "grams") if spool.get(k) is not None),
                None,
            )
            rows.append(
                {
                    "source": "filament_manager",
                    "entity_id": state.entity_id,
                    "_tag": tag,
                    "spool_id": spool.get("id"),
                    "name": spool.get("name") or " ".join(str(spool.get(x) or "") for x in ("brand", "type")).strip(),
                    "vendor": spool.get("brand") or spool.get("vendor") or "",
                    "material": spool.get("type") or spool.get("material") or "",
                    "color": _color(spool.get("color") or spool.get("color_hex")),
                    "remaining_g": finite(remaining),
                    "initial_g": finite(spool.get("total_g") or spool.get("initial_g") or spool.get("weight_g")),
                    "pct": _pct(spool.get("remaining_pct")),
                    "price": finite(spool.get("price")),
                    "location": spool.get("location") or "",
                }
            )
    return rows


def _spooltracker(hass: HomeAssistant) -> list[dict[str, Any]]:
    """The spools of the HA Filament SpoolTracker app; only its active spool tells its initial weight."""
    state = hass.states.get(SPOOLTRACKER_SPOOLS)
    spools = state.attributes.get("spools") if state else None
    if not isinstance(spools, list):
        return []
    active = hass.states.get(SPOOLTRACKER_ACTIVE)
    details = active.attributes if active else {}
    rows = []
    for spool in spools:
        if not isinstance(spool, dict):
            continue
        in_use = spool.get("id") is not None and spool["id"] == details.get("spool_id")
        printer = str(spool.get("loaded_on_printer_name") or "")
        rows.append(
            {
                "source": "spooltracker",
                "entity_id": SPOOLTRACKER_SPOOLS,
                "spool_id": spool.get("id"),
                "name": spool.get("name") or spool.get("filament_type") or "",
                "vendor": "",
                "material": spool.get("filament_type") or "",
                "color": _color(spool.get("color_hex") or spool.get("color")),
                "remaining_g": finite(spool.get("remaining_g")),
                "initial_g": finite(details.get("initial_grams")) if in_use else None,
                "price": None,
                "location": printer,
                "on_machine": bool(printer),
            }
        )
    return rows


def stock(hass: HomeAssistant, sources: Iterable[str], tags: TagIndex | None = None) -> list[dict[str, Any]]:
    """The spools in stock from the sources turned on."""
    sources = set(sources)
    states = hass.states.async_all("sensor")
    rows: list[dict[str, Any]] = []
    if "spoolman" in sources:
        rows += _spoolman(states, er.async_get(hass))
    if "filament_manager" in sources:
        rows += _filament_manager(states)
    if "spooltracker" in sources:
        rows += _spooltracker(hass)
    for index, row in enumerate(rows):
        # Only the row index travels to the browser. Never expose a raw RFID.
        tag = row.pop("_tag", None)
        if tag and tags is not None:
            tags[tag] = index if tag not in tags else None
        initial, remaining = row["initial_g"], row["remaining_g"]
        if row.get("pct") is None:
            row["pct"] = _pct(round(100 * remaining / initial, 1)) if initial and remaining is not None else None
    return rows


def link_trays(hass: HomeAssistant, views: list[dict[str, Any]], rows: list[dict[str, Any]], tags: TagIndex) -> None:
    """Link only unambiguous one-to-one Bambu matches within this refresh."""
    matches: dict[int, dict[str, Any] | None] = {}
    for view in views:
        if view["integration"] != "bambu_lab" or view["hidden"]:
            continue
        for unit in view["units"]:
            for slot in unit["slots"]:
                state = hass.states.get(slot["entity_id"])
                if slot["empty"] or state is None or state.state in ("unknown", "unavailable"):
                    continue
                index = tags.get(_tag(state.attributes.get("tray_uuid")))
                if index is not None:
                    matches[index] = slot if index not in matches else None
    for index, slot in matches.items():
        if slot is None:
            continue
        row = rows[index]
        slot["stock_index"] = index
        if row["remaining_g"] is not None:
            slot["grams"] = row["remaining_g"]
        if row["pct"] is not None:
            slot["remain_pct"] = row["pct"]


def _hls(color: str | None) -> tuple[float, float, float] | None:
    """Hue (degrees), lightness and chroma of a #RRGGBB color."""
    if not color or not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
        return None
    red, green, blue = (int(color[i : i + 2], 16) / 255 for i in (1, 3, 5))
    hue, lightness, _ = colorsys.rgb_to_hls(red, green, blue)
    return hue * 360, lightness, max(red, green, blue) - min(red, green, blue)


def _close_color(one: str | None, other: str | None) -> bool:
    """SpoolTracker only knows 17 preset colors: compare the shade with the filament's real one, not the code."""
    a, b = _hls(one), _hls(other)
    if a is None or b is None:
        return False
    if (a[2] < GREY_CHROMA) != (b[2] < GREY_CHROMA):
        return False
    if a[2] < GREY_CHROMA:
        return abs(a[1] - b[1]) <= 0.25
    gap = abs(a[0] - b[0])
    return min(gap, 360 - gap) <= 25 and abs(a[1] - b[1]) <= 0.4


def _base_material(material: Any) -> str:
    """PLA from « PLA Basic », PETG from « PETG-CF », PA (Nylon) from « PA6-CF »."""
    base = re.split(r"[-+ ]", str(material or "").strip().upper())[0].rstrip("0123456789")
    return "PA" if base == "NYLON" else base


def _on_printer(printer: str, name: str) -> bool:
    """SpoolTracker's printer is this machine; a variant of the app adds the slot after the name."""
    printer, name = printer.casefold().strip(), name.casefold().strip()
    return bool(name) and (printer == name or printer.startswith(f"{name} "))


def link_spooltracker(views: list[dict[str, Any]], rows: list[dict[str, Any]]) -> None:
    """Link the spools SpoolTracker says are loaded to their slot, so that they count once.

    It tells the printer but not the slot: the slot in use when it holds that material and color, else the only one
    that does. Without a clear slot the spool keeps its own card.
    """
    loaded = [(i, r) for i, r in enumerate(rows) if r["source"] == "spooltracker" and r["on_machine"]]
    printers = [v for v in views if v["integration"] == "bambu_lab"]
    alone = len(printers) == 1 and len({r["location"] for _, r in loaded}) == 1
    for index, row in loaded:
        # The longest name first: « P1S » is also the start of « P1S office ».
        named = sorted(
            (v for v in printers if _on_printer(row["location"], v["name"])), key=lambda v: len(v["name"]), reverse=True
        )
        view = named[0] if named else printers[0] if alone else None
        if view is None or view["hidden"]:
            continue
        slots = [
            slot
            for unit in view["units"]
            for slot in unit["slots"]
            if not slot["empty"]
            and slot.get("stock_index") is None
            and _base_material(slot["material"]) == _base_material(row["material"])
            and _close_color(slot["color"], row["color"])
        ]
        slots = [slot for slot in slots if slot["active"]] or slots
        if len(slots) != 1:
            continue
        slots[0]["stock_index"] = index
        if row["remaining_g"] is not None:
            slots[0]["grams"] = row["remaining_g"]
        if row["pct"] is not None:
            slots[0]["remain_pct"] = row["pct"]


def kg_price(rows: list[dict[str, Any]], default: float) -> float:
    """Average price per kg of the spools that tell it (Spoolman), else the default price."""
    priced = [(r["price"], r["initial_g"]) for r in rows if r.get("price") and r.get("initial_g")]
    if not priced:
        return default
    return sum(p for p, _ in priced) / sum(g for _, g in priced) * 1000


def _slot_price(slot: dict[str, Any], rows: list[dict[str, Any]]) -> float:
    """Price per kg of a loaded spool: its own, else that of the spools most like it, else the stock's average."""
    index = slot.get("stock_index")
    linked = [rows[index]] if index is not None else []
    material, color = str(slot["material"]).lower(), (slot["color"] or "").lower()
    alike = [r for r in rows if material and str(r["material"]).lower() == material]
    same = [r for r in alike if color and (r["color"] or "").lower() == color]
    for group in (linked, same, alike):
        if price := kg_price(group, 0):
            return price
    return kg_price(rows, 0)


def job_kg_price(units: list[dict[str, Any]], weights: Mapping[str, Any], rows: list[dict[str, Any]]) -> float | None:
    """Price per kg of what a job prints with, each spool counting for its share of the weight.

    `weights`: the attributes of the machine's weight sensor, which tell the grams of each slot (Bambu Lab). Without
    them, the spools in use. None when the spools cannot be told, when one ran out and is no longer described, or when
    the stock tells no price (Spoolman stopped, or not loaded yet).
    """
    if not kg_price(rows, 0):
        return None
    slots = [slot for unit in units for slot in unit["slots"]]
    shares = [(slot, finite(weights.get(slot.get("weight_key") or "")) or 0) for slot in slots]
    used = [(slot, grams) for slot, grams in shares if grams > 0] or [(slot, 1.0) for slot in slots if slot["active"]]
    if not used or any(slot["empty"] for slot, _ in used):
        return None
    return sum(_slot_price(slot, rows) * grams for slot, grams in used) / sum(grams for _, grams in used)
