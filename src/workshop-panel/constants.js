// ── Constants ──
// Kept equal to the integration's version (manifest.json, const.py): checked by validate.yml and release.yml.
export const WORKSHOP_PANEL_VERSION = "1.10.1";
export const WS_ACCENT = "#2f7d73";
export const WS_KINDS = ["printer", "resin", "laser", "cnc", "dryer", "extractor"];
export const WS_MACHINE_KINDS = ["printer", "resin", "laser", "cnc"];
// Integration (its domain) → the name people know it by.
export const WS_INTEGRATIONS = {
  bambu_lab: "Bambu Lab",
  octoprint: "OctoPrint",
  moonraker: "Moonraker",
  prusalink: "PrusaLink",
  prusa_connect: "Prusa Connect",
  ha_creality_ws: "Creality",
  creality_control: "Creality",
  snapmaker: "Snapmaker",
  elegoo_printer: "Elegoo",
  anycubic_cloud: "Anycubic",
  dremel_3d_printer: "Dremel 3D Printer",
  flashforge: "FlashForge",
  flashforge_adventurer_5: "FlashForge",
  ultimaker: "UltiMaker",
  xtool: "xTool",
  ac_infinity: "AC Infinity",
};
export const WS_ACTIVE = ["preparing", "running", "paused"];
export const WS_TABS = [
  { id: "workshop", icon: "M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z" },
  { id: "machines", icon: "M4 3h16v18H4zM8 15h8M10 7h4" },
  { id: "materials", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 6a3 3 0 1 1 0 6 3 3 0 0 1 0-6z" },
  { id: "history", icon: "M3 17l6-6 4 4 8-8" },
  { id: "upkeep", icon: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" },
  { id: "settings", icon: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" },
];
// State → tone of the status pill and dot (charter colours: green OK, amber active, blue done, red alert, grey idle).
export const WS_TONE = {
  running: "ok",
  preparing: "warn",
  paused: "warn",
  finished: "info",
  failed: "bad",
  error: "bad",
  idle: "idle",
  offline: "idle",
};
// Material colours when a spool tells none (as ha-filament-card does).
export const WS_MATERIAL_COLORS = { PLA: "#f97316", PETG: "#3b82f6", ABS: "#6b7280", ASA: "#64748b", TPU: "#a855f7", PA: "#eab308", PC: "#94a3b8" };
export const WS_ROLES_BY_KIND = {
  printer: ["status", "progress", "remaining", "job_name", "nozzle", "bed", "chamber", "power", "energy", "switch", "light", "camera", "weight", "speed", "air_quality"],
  resin: ["status", "progress", "remaining", "job_name", "temperature", "power", "energy", "switch", "camera", "weight", "speed", "air_quality"],
  laser: ["running", "status", "progress", "remaining", "power", "energy", "switch", "camera", "air_quality"],
  cnc: ["running", "status", "progress", "remaining", "power", "energy", "switch", "air_quality"],
  dryer: ["running", "temperature", "humidity", "remaining", "power", "switch"],
  extractor: ["running", "power", "switch", "air_quality"],
};
