"""Materials: the spools loaded in the machines (AMS, CFS, ACE…) and the stock (Spoolman, Filament Manager)."""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from homeassistant.core import HomeAssistant, State
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er

from .machines import Machine, number


def _color(value: Any) -> str | None:
    """#RRGGBB from #RRGGBBAA, RRGGBB or a CSS color; None when there is none."""
    if not value:
        return None
    text = str(value).strip()
    if not text.startswith("#") and len(text) in (6, 8) and all(c in "0123456789abcdefABCDEF" for c in text):
        text = f"#{text}"
    return text[:7] if text.startswith("#") and len(text) >= 7 else text


def _pct(value: Any) -> float | None:
    try:
        pct = float(value)
    except (TypeError, ValueError):
        return None
    return None if pct < 0 else min(pct, 100.0)


def tray(state: State) -> dict[str, Any] | None:
    """A loaded spool from a tray entity of a multi-material unit (attributes color + type or material)."""
    a = state.attributes
    material = a.get("type") or a.get("material") or a.get("filament_type")
    if a.get("color") is None and material is None:
        return None
    empty = bool(a.get("empty")) or (material in (None, "", "Empty") and not a.get("color"))
    remain = _pct(a.get("remain", a.get("remaining_percent")))
    return {
        "entity_id": state.entity_id,
        "name": a.get("name") or a.get("filament_name") or material or "",
        "material": material or "",
        "color": _color(a.get("color") or a.get("color_hex")),
        "remain_pct": remain,
        "grams": number(state) if state.attributes.get("unit_of_measurement") == "g" else None,
        "active": bool(a.get("active") or a.get("in_use")),
        "empty": empty,
    }


def loaded_units(hass: HomeAssistant, machine: Machine) -> list[dict[str, Any]]:
    """The units of a machine and their slots: its own trays (external spool) and those of its sub-devices."""
    dev_reg = dr.async_get(hass)
    ent_reg = er.async_get(hass)
    units: list[dict[str, Any]] = []
    for device_id in [machine.device_id, *machine.sub_devices]:
        if not device_id:
            continue
        device = dev_reg.async_get(device_id)
        slots: list[dict[str, Any]] = []
        temperature = humidity = None
        for entry in sorted(er.async_entries_for_device(ent_reg, device_id), key=lambda e: e.entity_id):
            state = hass.states.get(entry.entity_id)
            if state is None or entry.domain != "sensor":
                continue
            dc = entry.device_class or entry.original_device_class
            if device_id != machine.device_id and dc == "humidity":
                humidity = number(state)
            elif device_id != machine.device_id and dc == "temperature":
                temperature = number(state)
            elif (slot := tray(state)) is not None:
                slots.append(slot)
        if slots:
            name = (device.name_by_user or device.name) if device and device_id != machine.device_id else None
            units.append({"name": name, "temperature": temperature, "humidity": humidity, "slots": slots})
    return units


def _spoolman(states: Iterable[State], ent_reg: er.EntityRegistry) -> list[dict[str, Any]]:
    rows = []
    for state in states:
        entry = ent_reg.async_get(state.entity_id)
        if entry is None or entry.platform != "spoolman" or state.domain != "sensor":
            continue
        a = state.attributes
        if "remaining_weight" not in a and "filament_name" not in a:
            continue
        remaining = number(state) if a.get("remaining_weight") is None else _float(a.get("remaining_weight"))
        initial = _float(a.get("initial_weight") or a.get("filament_weight"))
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
                "price": _float(a.get("price") or a.get("filament_price")),
                "location": a.get("location") or "",
            }
        )
    return rows


def _float(value: Any) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _filament_manager(states: Iterable[State]) -> list[dict[str, Any]]:
    """Rows of a `spools` list attribute (the Filament Manager add-on, the Bambu Lab inventory sensor)."""
    rows = []
    seen: set[str] = set()
    for state in states:
        spools = state.attributes.get("spools")
        if state.domain != "sensor" or not isinstance(spools, list) or "low_stock" in state.entity_id:
            continue
        for spool in spools:
            if not isinstance(spool, dict):
                continue
            key = str(spool.get("id") or spool.get("rfid") or (spool.get("name"), spool.get("color")))
            if key in seen:
                continue
            seen.add(key)
            rows.append(
                {
                    "source": "filament_manager",
                    "entity_id": state.entity_id,
                    "name": spool.get("name") or " ".join(str(spool.get(x) or "") for x in ("brand", "type")).strip(),
                    "vendor": spool.get("brand") or spool.get("vendor") or "",
                    "material": spool.get("type") or spool.get("material") or "",
                    "color": _color(spool.get("color") or spool.get("color_hex")),
                    "remaining_g": _float(
                        spool.get("remaining_g") or spool.get("current_weight_g") or spool.get("grams")
                    ),
                    "initial_g": _float(spool.get("initial_g") or spool.get("weight_g")),
                    "price": _float(spool.get("price")),
                    "location": spool.get("location") or "",
                }
            )
    return rows


def stock(hass: HomeAssistant, sources: Iterable[str]) -> list[dict[str, Any]]:
    """The spools in stock from the sources turned on."""
    sources = set(sources)
    states = hass.states.async_all("sensor")
    rows: list[dict[str, Any]] = []
    if "spoolman" in sources:
        rows += _spoolman(states, er.async_get(hass))
    if "filament_manager" in sources:
        rows += _filament_manager(states)
    for row in rows:
        initial, remaining = row["initial_g"], row["remaining_g"]
        row["pct"] = round(100 * remaining / initial, 1) if initial and remaining is not None else None
    return rows


def kg_price(rows: list[dict[str, Any]], default: float) -> float:
    """Average price per kg of the stock that tells it (Spoolman), else the default price."""
    priced = [(r["price"], r["initial_g"]) for r in rows if r.get("price") and r.get("initial_g")]
    if not priced:
        return default
    return sum(p for p, _ in priced) / sum(g for _, g in priced) * 1000
