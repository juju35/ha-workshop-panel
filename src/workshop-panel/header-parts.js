// ── Parts of the illustrated headers: shapes, lights, a machine on its base, spools, people ──
import { DRAWINGS } from "./drawings-data.js";
import { drawingKey, drawingSvg } from "./drawings.js";
import { wsEsc } from "./format.js";

export const HS_LED = { ok: "#22b573", warn: "#f5a524", bad: "#ef4444", info: "#4c8dff", idle: "#94a3b8" };

// Ids of the gradients and clips: counted again from 0 at each scene, so that a scene that has not changed is the same text.
let hsCount = 0;
export const hsReset = () => {
  hsCount = 0;
};
export const hsId = () => `wsh${(hsCount++).toString(36)}`;

export const hsRect = (x, y, w, h, fill, rx = 0, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${rx ? ` rx="${rx}"` : ""} ${extra}/>`;
export const hsDot = (x, y, r, fill, extra = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
export const hsFill = (d, fill, extra = "") => `<path d="${d}" fill="${fill}" ${extra}/>`;
export const hsLine = (d, stroke, w = 1.4, extra = "") => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
export const hsAt = (x, y, scale, body) => `<g transform="translate(${x} ${y})${scale !== 1 ? ` scale(${scale})` : ""}">${body}</g>`;
/** A short text, made smaller when it would be wider than `max`. */
export const hsText = (x, y, size, fill, text, max = 0) => {
  const fit = max ? Math.min(size, max / (String(text).length * 0.56)) : size;
  return `<text x="${x}" y="${y}" font-size="${Number(fit.toFixed(2))}" font-weight="700" fill="${fill}" text-anchor="middle">${wsEsc(text)}</text>`;
};
export const hsGradient = (from, to, use) => {
  const id = hsId();
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>${use(`url(#${id})`)}`;
};
export const hsGlow = (x, y, rx, ry, color, opacity) => {
  const id = hsId();
  return `<defs><radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${opacity}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${id})"/>`;
};

export const hsMachineWidth = (m, h) => {
  const [, , w, vh] = DRAWINGS[drawingKey(m)].vb.split(" ").map(Number);
  return Math.round((h * w) / vh);
};
/** A machine's drawing standing on `y`, centred on `x`. */
export const hsMachine = (m, x, y, h, running) => {
  const w = hsMachineWidth(m, h);
  return drawingSvg(m, `x="${Math.round(x - w / 2)}" y="${y - h}" width="${w}" height="${h}"`, running);
};

/** A spool seen from its side, `left` (0 to 1) of its filament on it. */
export const hsSpool = (x, y, r, color, left = 1) => {
  const n = (v) => Number(v.toFixed(2));
  return `${hsDot(x, y, r, "#2b3440")}${hsDot(x, y, n(r - 0.9), "#cfd8de", 'opacity=".35"')}${left > 0 ? hsDot(x, y, n(r * (0.4 + 0.5 * Math.min(1, left))), wsEsc(color)) : ""}${hsLine(`M${n(x - r * 0.55)} ${n(y - r * 0.3)}A${n(r * 0.62)} ${n(r * 0.62)} 0 0 1 ${n(x + r * 0.1)} ${n(y - r * 0.62)}`, "#fff", n(r * 0.12), 'opacity=".55"')}${hsDot(x, y, n(r * 0.33), "#e6ecef")}${hsDot(x, y, n(r * 0.16), "#364555")}`;
};

/** Somebody standing on (x, y); `arm`: "up", "tool" (a spanner in hand), else at rest. */
export const hsPerson = (x, y, scale, { shirt = "#2f7d73", hair = "#4a3328", skin = "#d9a27c", apron = "", arm = "", flip = false, cap = "" } = {}) => {
  const legs = hsRect(-4, -15, 3.5, 15, "#33415a", 1) + hsRect(0.5, -15, 3.5, 15, "#33415a", 1) + hsRect(-5, -2, 5, 2.2, "#1d2430", 1) + hsRect(0.3, -2, 5, 2.2, "#1d2430", 1);
  const body = hsFill("M-6 -13V-25Q-6 -31 0 -31T6 -25V-13Z", shirt) + (apron ? hsFill("M-4 -13V-26H4V-13L3 -8H-3Z", apron) : "");
  const right =
    arm === "up"
      ? hsLine("M5 -27L12 -36", shirt, 3.4) + hsDot(12.4, -36.6, 1.9, skin)
      : arm === "tool"
        ? hsLine("M5 -27L13 -24", shirt, 3.4) + hsDot(14, -24, 1.9, skin) + hsLine("M14 -24L19 -29", "#aab6c2", 1.8) + hsLine("M17.6 -30.6A2.4 2.4 0 1 0 21 -28.6", "#aab6c2", 1.7)
        : hsLine("M5 -27L7.5 -17", shirt, 3) + hsDot(7.6, -16, 1.6, skin);
  const left = hsLine("M-5 -27L-7.5 -17", shirt, 3) + hsDot(-7.6, -16, 1.6, skin);
  const head = hsRect(-1.5, -33, 3, 3, skin) + hsDot(0, -37, 4.9, skin) + hsFill("M-5.1 -37Q-5.3 -42.6 0 -42.7T5.1 -37Q2 -40.2 -5.1 -37Z", hair) + (cap ? hsFill("M-5.2 -38.5Q-5 -43.4 0 -43.4T5.2 -38.5H8.6V-37.4H-5.2Z", cap) : "");
  return `<g transform="translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})">${legs}${body}${right}${left}${head}</g>`;
};

/** A hanging lamp and, at night, its light. */
export const hsLamp = (x, night) =>
  hsLine(`M${x} 0V6`, night ? "#7d9297" : "#66787c", 1.2) +
  (night ? hsFill(`M${x - 8} 13L${x - 44} 80H${x + 44}L${x + 8} 13Z`, "#ffe3a1", 'opacity=".13"') + hsGlow(x, 15, 34, 22, "#ffdf98", 0.5) : "") +
  hsFill(`M${x - 11} 13Q${x - 9} 6 ${x} 6T${x + 11} 13Z`, "#e5a11f") +
  hsFill(`M${x - 4} 13a4 3.4 0 0 0 8 0Z`, night ? "#fff1c4" : "#fff8e0");
