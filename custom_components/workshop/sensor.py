"""Sensors: machines running, alerts, low stock and this month's cost, for dashboards and automations."""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime
from typing import Any

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorStateClass
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.util import dt as dt_util

from . import WorkshopConfigEntry
from .const import DOMAIN, SIGNAL_UPDATE, VERSION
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


SENSORS: tuple[tuple[str, str, Callable[[dict[str, Any]], Any]], ...] = (
    ("running", "mdi:printer-3d-nozzle", _running),
    ("alerts", "mdi:alert-circle-outline", _alerts),
    ("low_stock", "mdi:printer-3d-nozzle-alert-outline", _low),
    ("month_cost", "mdi:cash", _cost),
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
        else:
            self._attr_state_class = SensorStateClass.MEASUREMENT

    @property
    def native_value(self) -> Any:
        return self._value(self._manager.view)

    @property
    def last_reset(self) -> datetime | None:
        """The month cost starts again at zero on the first of each month."""
        if self._attr_translation_key != "month_cost":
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
        return None

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(async_dispatcher_connect(self.hass, SIGNAL_UPDATE, self._updated))

    @callback
    def _updated(self) -> None:
        self.async_write_ha_state()
