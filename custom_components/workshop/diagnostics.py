"""Diagnostics: the machines found, their roles and the counts of jobs and tasks (no entity states, no names)."""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant

from . import WorkshopConfigEntry


async def async_get_config_entry_diagnostics(hass: HomeAssistant, entry: WorkshopConfigEntry) -> dict[str, Any]:
    options = {key: value for key, value in entry.options.items() if key not in ("notify", "machines")}
    return {"options": options, **entry.runtime_data.diagnostics()}
