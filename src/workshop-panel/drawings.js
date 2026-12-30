// ── Picking and drawing a machine ──
import { DRAWINGS } from "./drawings-data.js";

const has = (text, ...words) => words.some((w) => text.includes(w));

// The drawing of a machine: its own choice (Settings), else by its integration, brand and model, else its kind's.
export const drawingKey = (m) => {
  if (m.drawing && DRAWINGS[m.drawing]) return m.drawing;
  const model = `${m.brand || ""} ${m.model || ""} ${m.name || ""}`.toLowerCase();
  const flat = model.replace(/[^a-z0-9]/g, "");
  switch (m.kind) {
    case "printer":
      if (m.integration === "bambu_lab" || has(model, "bambu")) {
        if (/a1mini|a1m/.test(flat)) return "a1mini";
        if (/a1/.test(flat)) return "a1";
        if (/p1p/.test(flat)) return "p1p";
        if (/x[12]/.test(flat)) return "x1";
        if (/h[23]/.test(flat)) return "h2d";
        return "p1s";
      }
      if (m.integration === "ha_creality_ws" || has(model, "creality", "k1", "k2", "ender")) {
        if (/k1max/.test(flat)) return "k1max";
        if (/k1c/.test(flat)) return "k1c";
        if (/k1/.test(flat)) return "k1";
        if (/k2plus/.test(flat)) return "k2plus";
        if (/k2/.test(flat)) return "k2";
        if (/ender3v3|e3v3/.test(flat)) return "e3v3";
        if (/hi/.test(flat)) return "hi";
      }
      if (m.integration === "snapmaker" || has(model, "snapmaker")) {
        if (/u1/.test(flat)) return "u1";
        if (/artisan/.test(flat)) return "artisan";
        if (/j1/.test(flat)) return "j1";
        if (/a[123]50/.test(flat)) return "a350";
      }
      if (m.integration === "elegoo_printer" || has(model, "elegoo", "centauri", "neptune")) {
        if (/centauri/.test(flat)) return "centauri";
        if (/neptune4(max|plus)/.test(flat)) return "neptune4max";
        if (/neptune/.test(flat)) return "neptune4";
      }
      if (m.integration === "anycubic_cloud" || has(model, "anycubic", "kobra")) {
        if (/kobras1/.test(flat)) return "kobras1";
        if (/kobra3max/.test(flat)) return "kobra3max";
        if (/kobra3/.test(flat)) return "kobra3";
        if (/kobra/.test(flat)) return "kobra2";
      }
      if (m.integration === "dremel_3d_printer" || has(model, "dremel")) {
        if (/3d45/.test(flat)) return "dremel3d45";
        if (/3d40/.test(flat)) return "dremel3d40";
        if (/3d20/.test(flat)) return "dremel3d20";
      }
      return "generic";
    case "resin":
      if (has(model, "saturn")) return "saturn4";
      if (has(model, "mars")) return "mars5";
      if (has(model, "photon")) return "photon";
      if (has(model, "form ", "formlabs")) return "form4";
      if (has(model, "halot")) return "halot";
      if (has(model, "mercury", "wash", "cure")) return "mercury";
      return "resin_generic";
    case "laser":
      if (has(model, "glowforge")) return "glowforge";
      if (has(model, "falcon")) return "falcon";
      if (/xtool|x tool/.test(model)) return /s1/.test(flat) ? "xtool_s1" : /f1/.test(flat) ? "xtool_f1" : "xtool_p2";
      if (/h2d/.test(flat)) return "h2d";
      return "laser_generic";
    case "cnc":
      if (has(model, "shapeoko")) return "shapeoko";
      if (has(model, "onefinity")) return "onefinity";
      if (has(model, "longmill", "sienci")) return "longmill";
      if (has(model, "x-carve", "xcarve")) return "xcarve";
      if (has(model, "genmitsu", "3018", "4040")) return "genmitsu";
      if (has(model, "carvera", "makera")) return "carvera";
      return "cnc_generic";
    case "dryer":
      if (/s4|s1plus/.test(flat) && has(model, "sunlu", "filadryer")) return "sunlu_s4";
      if (has(model, "sunlu", "filadryer")) return "sunlu_s2";
      if (has(model, "polydryer", "polymaker")) return "polydryer";
      if (has(model, "space pi", "spacepi")) return "spacepi";
      if (has(model, "ebox", "esun")) return "ebox";
      return "dryer_generic";
    default:
      if (has(model, "xtool")) return "xtool_purifier";
      if (has(model, "cloudline", "ac infinity")) return "cloudline";
      if (has(model, "snapmaker")) return "snap_air";
      if (has(model, "nevermore")) return "nevermore";
      return "wallfan";
  }
};

// The drawing as an <svg>, `running` for its animations; extra attributes place it (x, y, width, height…).
export const drawingSvg = (m, attrs = "", running = false) => {
  const key = drawingKey(m);
  const d = DRAWINGS[key];
  const cls = `ws-draw${running ? " is-running" : ""}${key === "generic" ? " printer" : ""}`;
  let defs = "";
  let svg = d.svg;
  if (d.card) {
    const gid = `ws-glow-${String(m.id || key).replace(/[^a-zA-Z0-9_-]/g, "_")}-${attrs.length}`;
    defs = `<defs><radialGradient id="${gid}" cx="50%" cy="20%" r="75%"><stop offset="0" stop-color="#fff2b8" stop-opacity=".9"/><stop offset="1" stop-color="#ffe08a" stop-opacity="0"/></radialGradient></defs>`;
    svg = svg.replaceAll("url(#ws-glow)", `url(#${gid})`);
  }
  return `<svg class="${cls}" viewBox="${d.vb}" preserveAspectRatio="xMidYMax meet" aria-hidden="true" ${attrs}>${defs}${svg}</svg>`;
};

export const DRAWING_KEYS = Object.keys(DRAWINGS);
