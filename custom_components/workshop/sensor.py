"""Sensors: machines running, alerts, low stock and this month's cost, for dashboards and automations."""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorStateClass
from homeassistant.const import UnitOfEnergy
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.util import dt as dt_util

from . import WorkshopConfigEntry
from .const import ACTIVE_STATES, DOMAIN, SIGNAL_UPDATE, VERSION
from .history import start_of_month
from .manager import WorkshopManager


def _running(view: dict[str, Any]) -> Any:
    return view.get("running", 0)


def _alerts(view: dict[str, Any]) -> Any:
    return len(view.get("alerts", []))


def _low(view: dict[str, Any]) -> Any:
    return len(view.get("low_stock", []))


def _cost(view: dict[str, Any]) -> Any:
    return view.get("stats", {}).get("month", {}).get("cost")


def _energy(view: dict[str, Any]) -> Any:
    return view.get("stats", {}).get("month", {}).get("energy_kwh")


def _overdue_tasks(view: dict[str, Any]) -> list[dict[str, Any]]:
    shown_ids = {m["id"] for m in view.get("machines", []) if not m.get("hidden")}
    return [t for t in view.get("tasks", []) if t.get("state") == "overdue" and t.get("machine") in shown_ids]


def _overdue_upkeep(view: dict[str, Any]) -> int:
    return len(_overdue_tasks(view))


def _next_end_info(view: dict[str, Any]) -> tuple[datetime | None, str | None, str | None]:
    now = dt_util.parse_datetime(view.get("now") or "") or dt_util.utcnow()
    earliest: datetime | None = None
    machine_name: str | None = None
    job_name: str | None = None
    for m in view.get("machines", []):
        if m.get("hidden") or m.get("state") not in ACTIVE_STATES:
            continue
        end = dt_util.parse_datetime(m.get("end_time") or "")
        if end is None and m.get("remaining_min") is not None:
            end = now + timedelta(minutes=float(m["remaining_min"]))
        if end is not None and (earliest is None or end < earliest):
            earliest = end
            machine_name = m.get("name")
            job_name = m.get("job")
    return earliest, machine_name, job_name


def _next_end(view: dict[str, Any]) -> datetime | None:
    return _next_end_info(view)[0]


SENSORS: tuple[tuple[str, str, Callable[[dict[str, Any]], Any]], ...] = (
    ("running", "mdi:printer-3d-nozzle", _running),
    ("alerts", "mdi:alert-circle-outline", _alerts),
    ("low_stock", "mdi:printer-3d-nozzle-alert-outline", _low),
    ("month_cost", "mdi:cash", _cost),
    ("month_energy", "mdi:lightning-bolt-outline", _energy),
    ("overdue_upkeep", "mdi:wrench-clock", _overdue_upkeep),
    ("next_end", "mdi:clock-check-outline", _next_end),
)


async def async_setup_entry(hass: HomeAssistant, entry: WorkshopConfigEntry, add: AddEntitiesCallback) -> None:
    add(WorkshopSensor(entry.runtime_data, key, icon, value) for key, icon, value in SENSORS)


class WorkshopSensor(SensorEntity):
    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(self, manager: WorkshopManager, key: str, icon: str, value: Callable[[dict[str, Any]], Any]) -> None:
        self._manager = manager
        self._value = value
        self._attr_translation_key = key
        self._attr_unique_id = f"{DOMAIN}_{key}"
        self._attr_icon = icon
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, "workshop")}, name="Workshop", entry_type=DeviceEntryType.SERVICE, sw_version=VERSION
        )
        if key == "month_cost":
            self._attr_device_class = SensorDeviceClass.MONETARY
            self._attr_state_class = SensorStateClass.TOTAL
            self._attr_native_unit_of_measurement = manager.hass.config.currency
        elif key == "month_energy":
            self._attr_device_class = SensorDeviceClass.ENERGY
            self._attr_state_class = SensorStateClass.TOTAL
            self._attr_native_unit_of_measurement = UnitOfEnergy.KILO_WATT_HOUR
        elif key == "next_end":
            self._attr_device_class = SensorDeviceClass.TIMESTAMP
        else:
            self._attr_state_class = SensorStateClass.MEASUREMENT

    @property
    def native_value(self) -> Any:
        return self._value(self._manager.view)

    @property
    def last_reset(self) -> datetime | None:
        """The month cost and energy start again at zero on the first of each month."""
        if self._attr_translation_key not in ("month_cost", "month_energy"):
            return None
        return start_of_month(dt_util.utcnow())

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        key = self._attr_translation_key
        view = self._manager.view
        if key == "running":
            return {
                "machines": [
                    m["name"]
                    for m in view.get("machines", [])
                    if not m["hidden"] and m["state"] in ("running", "preparing", "paused")
                ],
                "badge": bool(view.get("options", {}).get("badge", True)),
            }
        if key == "alerts":
            return {"alerts": [{"name": a["name"], "kind": a["kind"]} for a in view.get("alerts", [])]}
        if key == "overdue_upkeep":
            tasks = [{"machine": t["machine_name"], "name": t["name"] or t["key"]} for t in _overdue_tasks(view)]
            return {"tasks": tasks}
        if key == "next_end":
            earliest, machine_name, job_name = _next_end_info(view)
            return {"machine": machine_name, "job": job_name} if earliest is not None else None
        return None

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(async_dispatcher_connect(self.hass, SIGNAL_UPDATE, self._updated))

    @callback
    def _updated(self) -> None:
        self.async_write_ha_state()
