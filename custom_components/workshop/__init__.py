"""Workshop: the maker's workshop in one sidebar panel — 3D and resin printers, lasers, CNC, dryers, extractors."""

from __future__ import annotations

import voluptuous as vol
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.service import async_register_admin_service

from . import websocket
from .const import CONF_SOURCES, DOMAIN
from .manager import WorkshopManager
from .panel import async_register_panel, async_remove_panel

PLATFORMS: list[Platform] = [Platform.SENSOR]
SERVICE_MARK_TASK_DONE = "mark_task_done"
SERVICE_MACHINE_ACTION = "machine_action"
TASK_DONE_SCHEMA = vol.Schema({vol.Required("task"): str})
MACHINE_ACTION_SCHEMA = vol.Schema({vol.Required("machine"): str, vol.Required("action"): vol.In(websocket.ACTIONS)})

type WorkshopConfigEntry = ConfigEntry[WorkshopManager]


def _active_manager(hass: HomeAssistant) -> WorkshopManager:
    entries = hass.config_entries.async_entries(DOMAIN, include_ignore=False)
    if not entries or getattr(entries[0], "runtime_data", None) is None:
        raise HomeAssistantError("Workshop is not loaded")
    return entries[0].runtime_data


def _async_register_services(hass: HomeAssistant) -> None:
    """The actions of the panel, for administrators only like the panel; automations and scripts may call them."""

    async def handle_mark_task_done(call: ServiceCall) -> None:
        try:
            await _active_manager(hass).async_task("done", {"id": call.data["task"]})
        except (KeyError, ValueError) as err:
            raise HomeAssistantError(str(err)) from err

    async def handle_machine_action(call: ServiceCall) -> None:
        try:
            await _active_manager(hass).async_action(call.data["machine"], call.data["action"])
        except (KeyError, ValueError) as err:
            raise HomeAssistantError(str(err)) from err

    if not hass.services.has_service(DOMAIN, SERVICE_MARK_TASK_DONE):
        async_register_admin_service(
            hass, DOMAIN, SERVICE_MARK_TASK_DONE, handle_mark_task_done, schema=TASK_DONE_SCHEMA
        )
    if not hass.services.has_service(DOMAIN, SERVICE_MACHINE_ACTION):
        async_register_admin_service(
            hass, DOMAIN, SERVICE_MACHINE_ACTION, handle_machine_action, schema=MACHINE_ACTION_SCHEMA
        )


async def async_setup_entry(hass: HomeAssistant, entry: WorkshopConfigEntry) -> bool:
    manager = WorkshopManager(hass, entry)
    await manager.async_start()
    entry.runtime_data = manager
    data = hass.data.setdefault(DOMAIN, {})
    if not data.get("ws_registered"):
        websocket.async_register(hass)
        data["ws_registered"] = True
    await async_register_panel(hass)
    _async_register_services(hass)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    entry.async_on_unload(entry.add_update_listener(_async_options_updated))
    return True


async def async_migrate_entry(hass: HomeAssistant, entry: WorkshopConfigEntry) -> bool:
    """1.2: SpoolTracker's spools were read as Filament Manager's; saved sources keep showing them."""
    if entry.version > 1:
        return False
    if entry.minor_version < 2:
        options = dict(entry.options)
        sources = options.get(CONF_SOURCES)
        if sources and "filament_manager" in sources and "spooltracker" not in sources:
            options[CONF_SOURCES] = [*sources, "spooltracker"]
        hass.config_entries.async_update_entry(entry, options=options, minor_version=2)
    return True


async def _async_options_updated(hass: HomeAssistant, entry: WorkshopConfigEntry) -> None:
    entry.runtime_data.options_changed()
    await entry.runtime_data.async_refresh()


async def async_unload_entry(hass: HomeAssistant, entry: WorkshopConfigEntry) -> bool:
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unloaded:
        await entry.runtime_data.async_stop()
        async_remove_panel(hass)
        for service in (SERVICE_MARK_TASK_DONE, SERVICE_MACHINE_ACTION):
            hass.services.async_remove(DOMAIN, service)
    return unloaded
