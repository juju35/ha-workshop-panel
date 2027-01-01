"""Constants of the Workshop integration."""

from __future__ import annotations

from typing import Final

DOMAIN: Final = "workshop"
VERSION: Final = "1.10.1"
PANEL_URL: Final = "workshop"
PANEL_ICON: Final = "mdi:hammer-wrench"
STORAGE_VERSION: Final = 1
STORAGE_KEY: Final = f"{DOMAIN}.data"
SIGNAL_UPDATE: Final = f"{DOMAIN}_update"
UPDATE_INTERVAL: Final = 30  # seconds between two evaluations of the machines (also follows their state changes)

# Sidebar title by Home Assistant language (the panel's own texts follow the user's language).
TITLES: Final = {
    "en": "Workshop",
    "fr": "Atelier",
    "de": "Werkstatt",
    "es": "Taller",
    "it": "Officina",
    "nl": "Werkplaats",
    "pt": "Oficina",
    "pl": "Warsztat",
    "sr": "Радионица",
    "sr-Latn": "Radionica",
    "ro": "Atelier",
    "da": "Værksted",
    "sv": "Verkstad",
    "bg": "Работилница",
    "ru": "Мастерская",
    "uk": "Майстерня",
    "hu": "Műhely",
    "sk": "Dielňa",
    "cs": "Dílna",
    "sl": "Delavnica",
    "lv": "Darbnīca",
    "el": "Εργαστήριο",
}

# Kinds of machines and equipment.
KIND_PRINTER: Final = "printer"
KIND_RESIN: Final = "resin"
KIND_LASER: Final = "laser"
KIND_CNC: Final = "cnc"
KIND_DRYER: Final = "dryer"
KIND_EXTRACTOR: Final = "extractor"
KINDS: Final = (KIND_PRINTER, KIND_RESIN, KIND_LASER, KIND_CNC, KIND_DRYER, KIND_EXTRACTOR)
MACHINE_KINDS: Final = (KIND_PRINTER, KIND_RESIN, KIND_LASER, KIND_CNC)  # those that run jobs

# Normalised states of a machine.
STATE_OFFLINE: Final = "offline"
STATE_IDLE: Final = "idle"
STATE_PREPARING: Final = "preparing"
STATE_RUNNING: Final = "running"
STATE_PAUSED: Final = "paused"
STATE_FINISHED: Final = "finished"
STATE_FAILED: Final = "failed"
STATE_ERROR: Final = "error"
ACTIVE_STATES: Final = (STATE_PREPARING, STATE_RUNNING, STATE_PAUSED)
ALERT_STATES: Final = (STATE_ERROR, STATE_FAILED)

# Integrations whose devices are found by themselves: domain → (kind, brand). A device of Elegoo or Anycubic whose
# model names a resin printer becomes a resin printer (RESIN_MODELS).
KNOWN_INTEGRATIONS: Final = {
    "bambu_lab": (KIND_PRINTER, "Bambu Lab"),
    "octoprint": (KIND_PRINTER, "OctoPrint"),
    "moonraker": (KIND_PRINTER, "Klipper"),
    "prusalink": (KIND_PRINTER, "Prusa"),
    "prusa_connect": (KIND_PRINTER, "Prusa"),
    "ha_creality_ws": (KIND_PRINTER, "Creality"),
    "creality_control": (KIND_PRINTER, "Creality"),
    "snapmaker": (KIND_PRINTER, "Snapmaker"),
    "elegoo_printer": (KIND_PRINTER, "Elegoo"),
    "anycubic_cloud": (KIND_PRINTER, "Anycubic"),
    "dremel_3d_printer": (KIND_PRINTER, "Dremel"),
    "flashforge": (KIND_PRINTER, "FlashForge"),
    "flashforge_adventurer_5": (KIND_PRINTER, "FlashForge"),
    "ultimaker": (KIND_PRINTER, "UltiMaker"),
    "xtool": (KIND_LASER, "xTool"),
    "ac_infinity": (KIND_EXTRACTOR, "AC Infinity"),
}
RESIN_MODELS: Final = ("saturn", "mars", "jupiter", "photon", "halot", "sonic", "form ")

# Options (settings tab), stored in the entry's options.
CONF_MACHINES: Final = "machines"  # overrides of found machines and machines added by hand, keyed by id
CONF_HIDDEN: Final = "hidden"
CONF_ELECTRICITY_PRICE: Final = "electricity_price"  # per kWh
CONF_ELECTRICITY_PRICE_ENTITY: Final = "electricity_price_entity"  # optional sensor entity overriding fixed price
CONF_FILAMENT_PRICE: Final = "filament_price"  # per kg
CONF_RESIN_PRICE: Final = "resin_price"  # per litre
CONF_WEAR_PRICE: Final = "wear_price"  # per machine hour
CONF_MONTHLY_BUDGET: Final = "monthly_budget"  # optional monthly cost alert threshold (0 = off)
CONF_CURRENCY_DECIMALS: Final = "currency_decimals"
CONF_NOTIFY: Final = "notify"  # notify service ("notify.mobile_app_x"), empty: none
CONF_NOTIFY_END: Final = "notify_end"
CONF_NOTIFY_ERROR: Final = "notify_error"
CONF_NOTIFY_LOW_STOCK: Final = "notify_low_stock"
CONF_NOTIFY_UPKEEP: Final = "notify_upkeep"
CONF_QUIET_START: Final = "quiet_start"
CONF_QUIET_END: Final = "quiet_end"
CONF_QUIET_ALLOW_ERRORS: Final = "quiet_allow_errors"
CONF_LOW_STOCK_GRAMS: Final = "low_stock_grams"
CONF_AUTO_OFF: Final = "auto_off"  # turn the plug off once the machine has cooled down after a job
CONF_AUTO_OFF_TEMP: Final = "auto_off_temp"
CONF_AUTO_OFF_DELAY: Final = "auto_off_delay"  # minutes
CONF_EXTRACTOR_FOLLOW: Final = "extractor_follow"  # run the extractors while a laser or an enclosed print runs
CONF_EXTRACTOR_DELAY: Final = "extractor_delay"  # minutes after the end
CONF_AIR_QUALITY_THRESHOLD: Final = "air_quality_threshold"  # run extractors when sensor >= threshold (0 = off)
CONF_DRYER_AUTO_OFF: Final = "dryer_auto_off"
CONF_DRYER_HUMIDITY: Final = "dryer_humidity"  # target % humidity to stop a dryer (0 = off)
CONF_DRYER_MAX_HOURS: Final = "dryer_max_hours"  # safety timeout in hours (0 = off)
CONF_PAUSE_ALERT_MIN: Final = "pause_alert_min"  # alert if paused longer than minutes (0 = off)
CONF_HOT_IDLE_TEMP: Final = "hot_idle_temp"  # alert if idle nozzle >= °C (0 = off)
CONF_HIDE_HEADER: Final = "hide_header"  # "off" | "everyone" (the panel is for administrators only)
# The header on phones: "normal" (90 px) or "tall" (118 px, the scene under the title)
CONF_PHONE_HEADER: Final = "phone_header"
PHONE_HEADERS: Final = ("normal", "tall")
CONF_BADGE: Final = "badge"
CONF_SOURCES: Final = "sources"  # material sources turned on: ams, spoolman, filament_manager, spooltracker

# Home Assistant bus events emitted by the integration.
EVENT_JOB_FINISHED: Final = f"{DOMAIN}_job_finished"
EVENT_JOB_FAILED: Final = f"{DOMAIN}_job_failed"
EVENT_UPKEEP_DUE: Final = f"{DOMAIN}_upkeep_due"
EVENT_SAFETY_ALERT: Final = f"{DOMAIN}_safety_alert"
EVENT_BUDGET_EXCEEDED: Final = f"{DOMAIN}_budget_exceeded"

SOURCES: Final = ("ams", "spoolman", "filament_manager", "spooltracker")

DEFAULTS: Final = {
    CONF_MACHINES: {},
    CONF_ELECTRICITY_PRICE: 0.25,
    CONF_ELECTRICITY_PRICE_ENTITY: "",
    CONF_FILAMENT_PRICE: 20.0,
    CONF_RESIN_PRICE: 30.0,
    CONF_WEAR_PRICE: 0.30,
    CONF_MONTHLY_BUDGET: 0.0,
    CONF_CURRENCY_DECIMALS: 2,
    CONF_NOTIFY: "",
    CONF_NOTIFY_END: True,
    CONF_NOTIFY_ERROR: True,
    CONF_NOTIFY_LOW_STOCK: True,
    CONF_NOTIFY_UPKEEP: False,
    CONF_QUIET_START: "",
    CONF_QUIET_END: "",
    CONF_QUIET_ALLOW_ERRORS: True,
    CONF_LOW_STOCK_GRAMS: 100,
    CONF_AUTO_OFF: False,
    CONF_AUTO_OFF_TEMP: 50,
    CONF_AUTO_OFF_DELAY: 10,
    CONF_EXTRACTOR_FOLLOW: False,
    CONF_EXTRACTOR_DELAY: 5,
    CONF_AIR_QUALITY_THRESHOLD: 0,
    CONF_DRYER_AUTO_OFF: False,
    CONF_DRYER_HUMIDITY: 15,
    CONF_DRYER_MAX_HOURS: 6,
    CONF_PAUSE_ALERT_MIN: 0,
    CONF_HOT_IDLE_TEMP: 0,
    CONF_HIDE_HEADER: "off",
    CONF_PHONE_HEADER: "normal",
    CONF_BADGE: True,
    CONF_SOURCES: list(SOURCES),
}

# Roles an entity can play for a machine; a found machine's entities are matched by these words in their
# entity id or translation key, a machine added by hand names them.
ROLES: Final = (
    "status",
    "progress",
    "remaining",
    "end_time",
    "job_name",
    "layer",
    "total_layers",
    "nozzle",
    "nozzle_target",
    "bed",
    "bed_target",
    "chamber",
    "temperature",
    "humidity",
    "power",
    "energy",
    "switch",
    "light",
    "camera",
    "cover",
    "pause",
    "resume",
    "stop",
    "error",
    "weight",
    "running",
    "air_quality",
    "speed",
)

# Bambu Lab: `code` of the print error sensor when the user stops a job, whose status is then the one of a failure.
CANCELLED_CODE: Final = "0300_400C"

# 1 m of 1.75 mm filament: 2.405 cm³ of PLA at 1.24 g/cm³.
GRAMS_PER_METRE: Final = 2.98

# Longest gap counted between two evaluations (machine hours, energy from power): Home Assistant stopped
# during a job does not add the time it was off.
MAX_GAP_S: Final = 120
# A machine offline in the middle of a job (Wi-Fi drop, integration reload) keeps its job this long.
OFFLINE_GRACE_S: Final = 1800
SAVE_INTERVAL_S: Final = 300  # longest time the hours and the energy of a job at work stay unsaved
HISTORY_MAX: Final = 500  # jobs kept in the store
