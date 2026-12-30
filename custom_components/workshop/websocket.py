"""WebSocket commands of the panel: follow the workshop, act on a machine, keep the settings and the upkeep tasks."""

from __future__ import annotations

import uuid
from typing import Any

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect

from . import const as k

ACTIONS = ("pause", "resume", "stop", "light", "power_on", "power_off")
# Bounded: "inf" and "nan" are numbers for Python, but cannot be saved.
NUMBER = vol.All(vol.Coerce(float), vol.Range(min=0, max=1e9))
OPTIONAL_NUMBER = vol.Any(None, NUMBER)


def _strict_int(value: Any) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise vol.Invalid("expected integer")
    return value


OPTIONAL_INT = vol.Any(None, vol.All(_strict_int, vol.Range(min=0, max=1_000_000)))
TIME_HHMM = vol.Any("", vol.Match(r"^([01]\d|2[0-3]):[0-5]\d$"))
SETTINGS = {
    vol.Optional(k.CONF_ELECTRICITY_PRICE): NUMBER,
    vol.Optional(k.CONF_ELECTRICITY_PRICE_ENTITY): str,
    vol.Optional(k.CONF_FILAMENT_PRICE): NUMBER,
    vol.Optional(k.CONF_RESIN_PRICE): NUMBER,
    vol.Optional(k.CONF_WEAR_PRICE): NUMBER,
    vol.Optional(k.CONF_NOTIFY): str,
    vol.Optional(k.CONF_NOTIFY_END): bool,
    vol.Optional(k.CONF_NOTIFY_ERROR): bool,
    vol.Optional(k.CONF_NOTIFY_LOW_STOCK): bool,
    vol.Optional(k.CONF_NOTIFY_UPKEEP): bool,
    vol.Optional(k.CONF_QUIET_START): TIME_HHMM,
    vol.Optional(k.CONF_QUIET_END): TIME_HHMM,
    vol.Optional(k.CONF_QUIET_ALLOW_ERRORS): bool,
    vol.Optional(k.CONF_LOW_STOCK_GRAMS): NUMBER,
    vol.Optional(k.CONF_AUTO_OFF): bool,
    vol.Optional(k.CONF_AUTO_OFF_TEMP): vol.All(vol.Coerce(float), vol.Range(min=0, max=150)),
    vol.Optional(k.CONF_AUTO_OFF_DELAY): vol.All(vol.Coerce(float), vol.Range(min=0, max=240)),
    vol.Optional(k.CONF_EXTRACTOR_FOLLOW): bool,
    vol.Optional(k.CONF_EXTRACTOR_DELAY): vol.All(vol.Coerce(float), vol.Range(min=0, max=120)),
    vol.Optional(k.CONF_AIR_QUALITY_THRESHOLD): vol.All(vol.Coerce(float), vol.Range(min=0, max=10000)),
    vol.Optional(k.CONF_HIDE_HEADER): vol.In(("off", "everyone")),
    vol.Optional(k.CONF_PHONE_HEADER): vol.In(k.PHONE_HEADERS),
    vol.Optional(k.CONF_BADGE): bool,
    vol.Optional(k.CONF_SOURCES): [vol.In(k.SOURCES)],
}
MACHINE = {
    vol.Optional("name"): str,
    vol.Optional("kind"): vol.In(k.KINDS),
    vol.Optional("brand"): str,
    vol.Optional("model"): str,
    vol.Optional("drawing"): str,
    vol.Optional(k.CONF_HIDDEN): bool,
    vol.Optional("entities"): {vol.In(k.ROLES): vol.Any(str, None)},
    vol.Optional("power_threshold"): OPTIONAL_NUMBER,
    vol.Optional(k.CONF_WEAR_PRICE): OPTIONAL_NUMBER,
    vol.Optional(k.CONF_AUTO_OFF): bool,
    vol.Optional("needs_extraction"): bool,
}


def _entry(hass: HomeAssistant) -> ConfigEntry | None:
    entries = hass.config_entries.async_entries(k.DOMAIN, include_ignore=False)
    return entries[0] if entries else None


def _manager(hass: HomeAssistant) -> Any:
    entry = _entry(hass)
    if entry is None or entry.state not in (ConfigEntryState.LOADED, ConfigEntryState.SETUP_IN_PROGRESS):
        return None
    return getattr(entry, "runtime_data", None)


@callback
def async_register(hass: HomeAssistant) -> None:
    for command in (ws_subscribe, ws_action, ws_settings, ws_machine, ws_machine_delete, ws_task, ws_job):
        websocket_api.async_register_command(hass, command)


def _not_loaded(connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    connection.send_error(msg["id"], "not_loaded", "Workshop is not loaded")


async def _run_manager_op(connection: websocket_api.ActiveConnection, msg_id: int, coro: Any) -> None:
    try:
        await coro
    except ValueError as err:
        connection.send_error(msg_id, "invalid", str(err))
        return
    except KeyError as err:
        connection.send_error(msg_id, "not_found", str(err))
        return
    connection.send_result(msg_id)


@websocket_api.require_admin
@websocket_api.websocket_command(
    {vol.Required("type"): f"{k.DOMAIN}/subscribe", vol.Optional("changes", default=False): bool}
)
@callback
def ws_subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Everything the panel shows, sent now and again at each evaluation.

    `changes`: the jobs, most of the message, are left out while they are the ones already sent.
    """
    if _manager(hass) is None:
        _not_loaded(connection, msg)
        return

    sent: list[dict[str, Any]] | None = None

    @callback
    def forward() -> None:
        nonlocal sent
        if (manager := _manager(hass)) is None:
            return
        view = manager.view
        if msg["changes"] and view["jobs"] is sent:
            view = {key: value for key, value in view.items() if key != "jobs"}
        else:
            sent = view["jobs"]
        connection.send_message(websocket_api.event_message(msg["id"], view))

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(hass, k.SIGNAL_UPDATE, forward)
    connection.send_result(msg["id"])
    forward()


@websocket_api.require_admin
@websocket_api.websocket_command(
    {vol.Required("type"): f"{k.DOMAIN}/action", vol.Required("machine"): str, vol.Required("action"): vol.In(ACTIONS)}
)
@websocket_api.async_response
async def ws_action(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    if (manager := _manager(hass)) is None:
        _not_loaded(connection, msg)
        return
    try:
        await manager.async_action(msg["machine"], msg["action"])
    except (KeyError, ValueError) as err:
        connection.send_error(msg["id"], "invalid", str(err))
        return
    connection.send_result(msg["id"])


def _save(hass: HomeAssistant, entry: ConfigEntry, options: dict[str, Any]) -> None:
    hass.config_entries.async_update_entry(entry, options=options)


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): f"{k.DOMAIN}/settings", vol.Required("settings"): SETTINGS})
@callback
def ws_settings(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    if (entry := _entry(hass)) is None:
        _not_loaded(connection, msg)
        return
    _save(hass, entry, {**entry.options, **msg["settings"]})
    connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command(
    {vol.Required("type"): f"{k.DOMAIN}/machine", vol.Optional("machine"): str, vol.Required("settings"): MACHINE}
)
@callback
def ws_machine(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Change a machine found by itself, or add / change one added by hand (no `machine`: a new one)."""
    if (entry := _entry(hass)) is None:
        _not_loaded(connection, msg)
        return
    machines = dict(entry.options.get(k.CONF_MACHINES, {}))
    machine_id = msg.get("machine") or f"manual_{uuid.uuid4().hex[:8]}"
    conf = {**machines.get(machine_id, {}), **msg["settings"]}
    if machine_id.startswith("manual_"):
        conf["manual"] = True
    if "entities" in conf:  # an empty role is kept as None: it removes the entity found for that role
        conf["entities"] = {r: (e.strip() if e else None) or None for r, e in conf["entities"].items()}
    machines[machine_id] = conf
    _save(hass, entry, {**entry.options, k.CONF_MACHINES: machines})
    connection.send_result(msg["id"], {"machine": machine_id})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): f"{k.DOMAIN}/machine/delete", vol.Required("machine"): str})
@websocket_api.async_response
async def ws_machine_delete(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Forget a machine added by hand, or the changes made to a found one."""
    if (entry := _entry(hass)) is None:
        _not_loaded(connection, msg)
        return
    if msg["machine"].startswith("manual_") and (manager := _manager(hass)) is not None:
        await manager.async_forget_machine(msg["machine"])
    machines = {key: value for key, value in entry.options.get(k.CONF_MACHINES, {}).items() if key != msg["machine"]}
    _save(hass, entry, {**entry.options, k.CONF_MACHINES: machines})
    connection.send_result(msg["id"])


async def _run_item_op(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
    id_key: str,
    runner: Any,
) -> None:
    if (manager := _manager(hass)) is None:
        _not_loaded(connection, msg)
        return
    payload = {key: value for key, value in msg.items() if key not in ("type", "op", "id", id_key)}
    if id_key in msg:
        payload["id"] = msg[id_key]
    if msg["op"] == "add" and not payload.get("machine"):
        connection.send_error(msg["id"], "invalid", "machine is required")
        return
    if msg["op"] != "add" and not payload.get("id"):
        connection.send_error(msg["id"], "invalid", f"{id_key} is required")
        return
    await _run_manager_op(connection, msg["id"], runner(manager)(msg["op"], payload))


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{k.DOMAIN}/task",
        vol.Required("op"): vol.In(("add", "done", "delete", "update")),
        vol.Optional("task"): str,
        vol.Optional("head"): vol.Match(r"^[0-9a-f]{32}$"),
        vol.Optional("machine"): str,
        vol.Optional("name"): str,
        vol.Optional("every_hours"): OPTIONAL_NUMBER,
        vol.Optional("every_jobs"): OPTIONAL_INT,
        vol.Optional("every_days"): OPTIONAL_INT,
    }
)
@websocket_api.async_response
async def ws_task(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    await _run_item_op(hass, connection, msg, "task", lambda manager: manager.async_task)


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{k.DOMAIN}/job",
        vol.Required("op"): vol.In(("add", "update", "delete")),
        vol.Optional("job"): str,
        vol.Optional("machine"): str,
        vol.Optional("result"): vol.In(("finished", "failed", "cancelled")),
        vol.Optional("name"): str,
        vol.Optional("note"): str,
        vol.Optional("duration_min"): OPTIONAL_NUMBER,
        vol.Optional("material_g"): OPTIONAL_NUMBER,
        vol.Optional("energy_kwh"): OPTIONAL_NUMBER,
        vol.Optional("end"): str,
        vol.Optional("cost"): OPTIONAL_NUMBER,
    }
)
@websocket_api.async_response
async def ws_job(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    await _run_item_op(hass, connection, msg, "job", lambda manager: manager.async_job)
