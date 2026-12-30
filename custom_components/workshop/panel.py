"""Sidebar panel: a web component served from frontend/, registered for administrators, and its sidebar badge."""

from __future__ import annotations

import json
from pathlib import Path

from homeassistant.core import HomeAssistant

from .const import DOMAIN, PANEL_ICON, PANEL_URL, TITLES

STATIC_URL = f"/{DOMAIN}_static"
FRONTEND_DIR = Path(__file__).parent / "frontend"
MODULE = "workshop-panel.js"
# Loaded on every page: the count of running machines and alerts on the panel's sidebar item.
BADGE_MODULE = "workshop-badge.js"
ELEMENT = "workshop-panel"


def _version() -> str:
    manifest = json.loads((Path(__file__).parent / "manifest.json").read_text(encoding="utf-8"))
    return str(manifest.get("version", "0"))


def sidebar_title(language: str | None) -> str:
    lang = language or "en"
    return TITLES.get(lang) or TITLES.get(lang.split("-")[0]) or TITLES["en"]


async def async_register_panel(hass: HomeAssistant) -> None:
    if "frontend" not in hass.config.components:
        return
    from homeassistant.components import frontend

    data = hass.data.setdefault(DOMAIN, {})
    version = await hass.async_add_executor_job(_version)
    if not data.get("static_registered"):
        from homeassistant.components.http import StaticPathConfig

        await hass.http.async_register_static_paths([StaticPathConfig(STATIC_URL, str(FRONTEND_DIR), True)])
        data["static_registered"] = True
    if not data.get("badge_registered"):
        badge_url = f"{STATIC_URL}/{BADGE_MODULE}?v={version}"
        frontend.add_extra_js_url(hass, badge_url)
        data["badge_url"] = badge_url
        data["badge_registered"] = True
    if PANEL_URL in hass.data.get(frontend.DATA_PANELS, {}):
        return
    frontend.async_register_built_in_panel(
        hass,
        component_name="custom",
        sidebar_title=sidebar_title(hass.config.language),
        sidebar_icon=PANEL_ICON,
        frontend_url_path=PANEL_URL,
        require_admin=True,
        config={
            "_panel_custom": {
                "name": ELEMENT,
                "module_url": f"{STATIC_URL}/{MODULE}?v={version}",
                "embed_iframe": False,
                "trust_external": False,
            }
        },
    )


def async_remove_panel(hass: HomeAssistant) -> None:
    if "frontend" not in hass.config.components:
        return
    from homeassistant.components import frontend

    if PANEL_URL in hass.data.get(frontend.DATA_PANELS, {}):
        frontend.async_remove_panel(hass, PANEL_URL)
    data = hass.data.get(DOMAIN, {})
    badge_url = data.pop("badge_url", None)
    if badge_url and hasattr(frontend, "remove_extra_js_url"):
        frontend.remove_extra_js_url(hass, badge_url)
        data["badge_registered"] = False
