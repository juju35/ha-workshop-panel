"""Workshop: the maker's workshop in one sidebar panel — 3D and resin printers, lasers, CNC, dryers, extractors."""

from __future__ import annotations

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant

from . import websocket
from .const import CONF_SOURCES, DOMAIN
from .manager import WorkshopManager
from .panel import async_register_panel, async_remove_panel

PLATFORMS: list[Platform] = [Platform.SENSOR]

type WorkshopConfigEntry = ConfigEntry[WorkshopManager]


async def async_setup_entry(hass: HomeAssistant, entry: WorkshopConfigEntry) -> bool:
    manager = WorkshopManager(hass, entry)
    await manager.async_start()
    entry.runtime_data = manager
    data = hass.data.setdefault(DOMAIN, {})
    if not data.get("ws_registered"):
        websocket.async_register(hass)
        data["ws_registered"] = True
    await async_register_panel(hass)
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
    return unloaded
