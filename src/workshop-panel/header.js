// ── Illustrated top bar ──
// The workshop on its bench, at the right of the 90 px bar: a pegboard with its tools, a shelf of the spools loaded
// in the machines, then the machines themselves (their drawings, animated while they run) and a status light each.
import { WS_ACTIVE, WS_TONE } from "./constants.js";
import { drawingKey, drawingSvg } from "./drawings.js";
import { DRAWINGS } from "./drawings-data.js";
import { wsEsc } from "./format.js";

const WS_LED = { ok: "#34d399", warn: "#fbbf24", info: "#60a5fa", bad: "#f87171", idle: "#94a3b8" };
const WS_HEIGHT = { printer: 56, resin: 52, laser: 44, cnc: 54, dryer: 44, extractor: 44 };

export const wsSpoolColors = (machines) => {
  const colors = [];
  for (const m of machines) for (const u of m.units || []) for (const s of u.slots) if (s.color && !s.empty) colors.push(s.color);
  return colors.length ? colors.slice(0, 7) : ["#ea580c", "#16a34a", "#f1f5f9", "#2563eb", "#111827"];
};

/** `tall`: the scene of the phones' tall header, drawn at 70 % so the machines fit; `side`: the room kept at its right. */
export const wsHeaderScene = (machines, night, width = 1280, { tall = false, side = 0 } = {}) => {
  const W = Math.max(360, Math.round(tall ? width / 0.7 : width));
  const small = W < 600 && !tall;
  const wall = night ? "#0d1f24" : "#17343b";
  const peg = night ? "#18363d" : "#24474f";
  // Right to left from the round button: as many machines as fit in the right half, then the shelf and the tools.
  let x = W - (tall ? 16 + side / 0.7 : (small ? 70 : 130) + side);
  const limit = tall ? W * 0.3 : small ? W - 200 : W * 0.5;
  const placed = [];
  for (const m of small ? [] : machines) {
    const [, , vw, vh] = DRAWINGS[drawingKey(m)].vb.split(" ").map(Number);
    const h = WS_HEIGHT[m.kind] || 50;
    const w = Math.round((h * vw) / vh);
    if (x - w < limit) break;
    x -= w;
    const tone = WS_TONE[m.state] || "idle";
    placed.push(
      `${drawingSvg(m, `x="${x}" y="${78 - h}" width="${w}" height="${h}"`, WS_ACTIVE.includes(m.state))}<circle cx="${x + w - 4}" cy="${74}" r="2.6" fill="${WS_LED[tone]}"/>`,
    );
    x -= 12;
  }
  const colors = wsSpoolColors(machines);
  const shelfX = x - colors.length * 18 - 10;
  const shelf = small ? "" : `<rect x="${shelfX - 12}" y="22" width="${colors.length * 18 + 20}" height="4" rx="2" fill="#8a6a4c"/>${colors
    .map((c, i) => `<g transform="translate(${shelfX + i * 18} 14)"><circle r="8" fill="${wsEsc(c)}"/><circle r="5.5" fill="none" stroke="rgba(255,255,255,.28)"/><circle r="2.6" fill="#d9e2e4"/><circle r="1.4" fill="#364555"/><path d="M-5 -3Q-3 -6 1 -6" stroke="#fff" stroke-width="1.3" opacity=".56" fill="none"/></g>`)
    .join("")}<g stroke="#5f8a92" stroke-width="2" fill="none" stroke-linecap="round" transform="translate(${shelfX - 60} 0)"><path d="M10 8v18M6 26h8"/><path d="M28 8l-4 16M32 8l4 16"/><path d="M10 9v8M24 24l2 -7m10 7 -2 -7" stroke="#f59b43" stroke-width="3.6"/><path d="M27 6l6 7m0 -7 -6 7" stroke="#bacad0"/><circle cx="30" cy="10" r="1.4" fill="#fff"/></g>`;
  const pegFrom = small ? W * 0.45 : shelfX - 90;
  return `<svg class="scene" aria-hidden="true" width="100%" height="${tall ? 63 : 90}" viewBox="0 0 ${W} 90" preserveAspectRatio="xMaxYMax slice">
    <defs><pattern id="ws-peg" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="1.1" fill="${peg}"/></pattern></defs>
    <rect width="${W}" height="90" fill="${wall}"/><rect x="${pegFrom}" y="0" width="${W - pegFrom}" height="78" fill="url(#ws-peg)"/>
    ${shelf}${placed.join("")}
    <rect x="0" y="78" width="${W}" height="12" fill="${night ? "#6e5038" : "#a97c55"}"/><rect x="0" y="78" width="${W}" height="2" fill="${night ? "#8a6748" : "#c99a6e"}"/><rect x="0" y="88" width="${W}" height="2" fill="${night ? "#4f3826" : "#8a6343"}"/>
  </svg>`;
};
