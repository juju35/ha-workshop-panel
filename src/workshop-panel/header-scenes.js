// ── The six illustrated headers, one per tab ──
// Each scene is drawn at the right of the bar, in a space 90 high whose right edge is 1100 whatever the panel's width;
// `min` is the left edge it may use (the title and the machines' chips are before it): what does not fit is left out.
// They show the workshop as it is: the machines and their state, the spools, the jobs and their cost, the tasks, the settings.
import { WS_ACTIVE, WS_MATERIAL_COLORS, WS_TONE } from "./constants.js";
import { wsMoney } from "./format.js";
import { hsAt, hsDot, hsFill, hsGlow, hsGradient, hsId, HS_LED, hsLamp, hsLine, hsMachine, hsMachineWidth, hsPerson, hsRect, hsSpool, hsText } from "./header-parts.js";

const HS_RIGHT = 1040; // the round button is after it
const hsActive = (m) => WS_ACTIVE.includes(m.state);
const hsTone = (m) => ({ info: "ok" })[WS_TONE[m.state]] || WS_TONE[m.state] || "idle";
const hsUrgent = (m) => (hsTone(m) === "bad" ? 0 : hsActive(m) ? 1 : 2);
const hsRange = (n) => Array.from({ length: Math.max(0, n) }, (_, i) => i);
const hsRound = (v) => Number(v.toFixed(1));

/** The spools loaded in the machines, in their order. */
const hsLoaded = (machines) => machines.flatMap((m) => (m.units || []).flatMap((u) => u.slots || [])).filter((s) => !s.empty);
const hsColor = (row) => row.color || WS_MATERIAL_COLORS[String(row.material || "").toUpperCase().split(/[-+ ]/)[0]] || "#9ca3af";
const hsLeft = (pct) => (pct === null || pct === undefined ? 0.8 : pct / 100);
const hsBox = (x, y, w, h) => hsRect(x, y - h, w, h, "#d9a566", 1) + hsRect(x + w / 2 - 1.5, y - h, 3, h, "#f0cf9c") + hsRect(x, y - h, w, 1, "#eabf85");

// 1. Workshop: the bench at work, the machines on it, the loaded spools on the shelf above
const hsWorkshop = ({ machines, night: n, min }) => {
  const room = HS_RIGHT - min;
  const limit = min + (room > 560 ? 190 : room > 420 ? 50 : 0);
  const size = { laser: 36, cnc: 38, dryer: 32, extractor: 34, resin: 42 };
  let picked = [];
  let used = 0;
  // The machines in their order, unless they do not all fit: then those in error and at work first.
  const total = machines.reduce((sum, m) => sum + hsMachineWidth(m, size[m.kind] || 46) + 17, 0);
  for (const m of total <= 1030 - limit ? machines : [...machines].sort((a, b) => hsUrgent(a) - hsUrgent(b))) {
    const w = hsMachineWidth(m, size[m.kind] || 46) + 17;
    if (used + w > 1030 - limit) continue;
    used += w;
    picked.push(m);
  }
  picked = machines.filter((m) => picked.includes(m));
  const from = 1030 - used;
  let s = hsLine("M-3000 62H1100", n ? "#24474f" : "#c3dcd4", 1.2);
  if (from - 146 - 66 >= min) s += hsWindow(from - 220, n);
  if (from - 136 >= min) s += hsPegboard(from - 134, n);
  const spools = hsLoaded(machines).slice(0, Math.min(9, Math.floor((used - 20) / 19)));
  const shelf = spools.length * 19 + 9;
  if (spools.length) s += hsRect(from, 21, shelf, 3, n ? "#8a6748" : "#a97c55", 1) + hsLine(`M${from + 8} 24V29M${from + shelf - 8} 24V29`, n ? "#8a6748" : "#a97c55", 2) + spools.map((r, i) => hsSpool(from + 13 + i * 19, 12.6, 8.2, hsColor(r), hsLeft(r.remain_pct))).join("");
  s += [884, 990].filter((x) => x - 16 > from + (spools.length ? shelf : 0)).map((x) => hsLamp(x, n)).join("");
  const left = Math.max(min, from - 238);
  s += hsRect(left, 74, HS_RIGHT - left, 5, n ? "#8a6445" : "#c8935f", 1.5) + hsRect(left, 74, HS_RIGHT - left, 1.4, n ? "#ab8059" : "#e6b685", 1) + [left + 10, 1022].map((x) => hsRect(x, 79, 7, 11, n ? "#5d4330" : "#9a6d43")).join("");
  if (used > 90) s += hsRect(from + 16, 79, 60, 9, n ? "#6b4c34" : "#b07f50", 1) + hsRect(from + 40, 82, 12, 2, "#e9d9b8", 1);
  let x = 1030;
  for (const m of picked) {
    const h = size[m.kind] || 46;
    const w = hsMachineWidth(m, h);
    x -= w + 17;
    if (n && hsActive(m)) s += hsGlow(hsRound(x + w / 2), 52, hsRound(w * 0.75), 26, "#ffe7a8", 0.28);
    s += hsMachine(m, x + w / 2, 74, h, hsActive(m)) + hsDot(x + w + 3, 71, 2.3, HS_LED[hsTone(m)], hsActive(m) ? 'class="hs-blink"' : "");
  }
  if (from - 40 >= min) s += hsPerson(from - 22, 88, 1.02, { shirt: "#d5663a", apron: "#2c5f59", arm: "up" });
  if (left + 90 < from - 40) s += hsRect(left + 12, 60, 34, 14, n ? "#22303a" : "#3a4854", 1.5) + hsRect(left + 14, 62, 30, 10, "#7fe0c5", 1) + hsLine(`M${left + 17} 69l5 -4 4 2 6 -4 4 2 5 -2`, "#0c6a57", 1.3) + hsRect(left + 56, 66, 16, 8, "#e9b44c", 1) + hsRect(left + 59, 60, 15, 7, "#d5663a", 1);
  return s;
};

const hsWindow = (x, n) => {
  const id = hsId();
  const frame = n ? "#3e5a60" : "#fff";
  const sky = n
    ? `${hsDot(x + 45, 23, 5, "#f4e7c4")}${hsDot(x + 47.4, 21.4, 4.4, "#13243f")}${[[9, 18], [22, 26], [31, 16], [15, 33], [55, 33]].map(([a, b]) => hsDot(x + a, b, 0.8, "#fff", 'class="hs-blink"')).join("")}`
    : hsDot(x + 46, 22, 5.5, "#ffc93d") + hsAt(x + 21, 26, 0.5, hsDot(-9, 0, 8, "#fff") + hsDot(3, -5, 10, "#fff") + hsDot(14, 1, 7, "#fff") + hsRect(-17, 0, 38, 8, "#fff", 4));
  return `${hsRect(x - 3, 8, 68, 42, frame, 2)}<clipPath id="${id}"><rect x="${x}" y="11" width="62" height="36"/></clipPath><g clip-path="url(#${id})">${hsGradient(n ? "#0d1c33" : "#9ad4f0", n ? "#2b4a68" : "#e6f6f5", (f) => hsRect(x, 11, 62, 36, f))}${sky}${hsFill(`M${x} 40Q${x + 19} 33 ${x + 37} 39T${x + 62} 36V47H${x}Z`, n ? "#1c3a3a" : "#8fcb9b")}</g>${hsRect(x + 30, 11, 1.8, 36, frame)}${hsRect(x - 5, 50, 72, 2.6, n ? "#56757b" : "#d9e4e4", 1)}`;
};

const hsPegboard = (x, n) => {
  const id = hsId();
  const tools = [
    [12, hsLine("M0 0V16", "#8b98a3", 2) + hsRect(-2.6, 16, 5.2, 13, "#e5484d", 2.2)],
    [26, hsLine("M0 8V27", "#b07b46", 3) + hsFill("M-7 0H6L8 3V7H-7Z", "#5f6b76")],
    [44, hsLine("M-4 0L2 12M4 0L-2 12", "#75828d", 2.4) + hsLine("M2 12L5 26M-2 12L-5 26", "#f59b43", 3)],
    [62, hsLine("M0 4V28", "#8b98a3", 3) + hsLine("M-3.4 -.6A3.9 3.9 0 1 0 3.4 -.6", "#8b98a3", 2.4)],
    [78, hsFill("M-5 0H9V9H4L3 20H-3L-4 9H-5Z", "#2f7d73") + hsRect(9, 3, 6, 2.6, "#5f6b76") + hsRect(-4, 20, 8, 5, "#22303a", 1)],
  ];
  return `<defs><pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r=".8" fill="${n ? "#5b432f" : "#b98e60"}"/></pattern></defs>${hsRect(x, 7, 94, 45, n ? "#7a5a3e" : "#dcb588", 2.5)}${hsRect(x, 7, 94, 45, `url(#${id})`, 2.5)}${tools.map(([dx, tool]) => hsAt(x + dx, 14, 1, tool)).join("")}`;
};

// 2. Machines: the hall, one plinth and one stack light per machine, windows behind, a travelling crane
const hsMachines = ({ machines, night: n, min: edge, tr, num }) => {
  // No wider than the machines need, and than the other scenes
  const min = Math.max(edge, Math.min(452, HS_RIGHT - machines.length * 69));
  const room = HS_RIGHT - min;
  const fit = Math.max(1, Math.floor(room / 69));
  const picked = machines.length > fit ? machines.filter((m) => [...machines].sort((a, b) => hsUrgent(a) - hsUrgent(b)).slice(0, fit).includes(m)) : machines;
  const step = Math.min(96, Math.max(69, Math.floor(room / Math.max(1, picked.length))));
  const rail = 1100 - Math.floor((1100 - min) / 20) * 20;
  const frame = n ? "#54708c" : "#5f7890";
  const clip = hsId();
  const panes = hsRange(Math.floor((1100 - min) / 70)).map((i) => 1028 - i * 70);
  const cloud = (x, y, k) => {
    const c = n ? "#2f4a69" : "#fff";
    return hsAt(x, y, k, hsDot(-10, 0, 7, c) + hsDot(1, -5, 9.5, c) + hsDot(13, 0, 7, c) + hsRect(-17, 0, 37, 7, c, 3.5));
  };
  const first = panes.at(-1) ?? 1028;
  const sky = n ? hsDot(first + 104, 12, 5.5, "#f4e7c4") + hsDot(first + 106.8, 10.2, 4.9, "#10203b") + panes.map((x, i) => hsDot(x + 14, 9 + (i % 3) * 3, i % 2 ? 0.8 : 1.2, "#fff", i % 2 ? "" : 'class="hs-blink"') + hsDot(x + 41, 21 - (i % 2) * 11, 0.8, "#fff")).join("") : hsDot(first + 104, 12, 6, "#ffc93d");
  let s = `<clipPath id="${clip}">${panes.map((x) => `<rect x="${x}" y="4" width="58" height="25"/>`).join("")}</clipPath>${panes.map((x) => hsRect(x - 2.5, 1.5, 63, 30, n ? "#2b415a" : "#fff", 1.5)).join("")}<g clip-path="url(#${clip})">${hsGradient(n ? "#0b1830" : "#8ccbef", n ? "#28476a" : "#dff2fb", (f) => hsRect(first, 0, 1100 - first, 30, f))}${sky}${panes.filter((_, i) => i % 2 === 0).map((x, i) => cloud(x + [20, 48, 30, 8][i % 4], [21, 14, 20, 15][i % 4], [0.65, 0.75, 0.7, 0.8][i % 4])).join("")}</g>`;
  s += panes.map((x) => `${hsLine(`M${x + 14.5} 4V29M${x + 29} 4V29M${x + 43.5} 4V29M${x} 16.5H${x + 58}`, frame, 1.1)}<rect x="${x}" y="4" width="58" height="25" fill="none" stroke="${frame}" stroke-width="1.6"/>${hsRect(x - 4, 30.2, 66, 2.2, n ? "#6d86a0" : "#c2ced8", 0.8)}`).join("");
  s += hsRect(rail, 34, 1100 - rail, 3.6, "#f0a51e") + hsRange((1100 - rail) / 20).map((i) => hsFill(`M${rail + 2 + i * 20} 34h6l-3.6 3.6h-6z`, "#2a323c", 'opacity=".75"')).join("");
  const steel = n ? "#c9d4de" : "#4c5a68";
  if (room > 300) s += `<g class="hs-crane">${hsRect(858, 31, 26, 8, steel, 1.5)}${hsDot(864, 31, 2.2, "#222")}${hsDot(878, 31, 2.2, "#222")}${hsLine("M871 39V46", steel, 1.2)}${hsLine("M871 46v2.5a2.8 2.8 0 1 1 -2.8 2.8", "#e5484d", 1.8)}</g>`;
  s += hsLine(`M${rail} 86.5H1100`, "#f5c22e", 1.8, 'stroke-dasharray="14 9"');
  // Few machines stand in the middle of the hall, between crates
  const start = Math.min(1003, Math.round((min + HS_RIGHT) / 2 + ((picked.length - 1) * step) / 2));
  if (start < 940) s += hsBox(996, 80, 30, 20) + hsBox(1000, 60, 20, 13) + hsBox(960, 80, 32, 14);
  if (start - (picked.length - 1) * step - 150 > min) s += hsBox(min + 26, 80, 32, 19) + hsBox(min + 62, 80, 22, 13);
  picked.forEach((m, i) => {
    const x = start - i * step;
    const tone = hsTone(m);
    const h = { laser: 27, cnc: 29, dryer: 30, extractor: 30, resin: 33 }[m.kind] || 36;
    const label = tone === "bad" ? tr(`state_${m.state}`) : m.progress !== null && m.progress !== undefined && hsActive(m) ? `${num(m.progress)} %` : m.kind === "dryer" && m.temperature !== null && m.temperature !== undefined ? `${num(m.temperature)} °C` : "";
    if (n && hsActive(m)) s += hsGlow(x, 58, 34, 22, tone === "warn" ? "#ffb36a" : "#ffe7a8", 0.26);
    s += hsMachine(m, x, 72, h, hsActive(m)) + hsFill(`M${x - 28} 72H${x + 28}L${x + 31} 82H${x - 31}Z`, n ? "#46586a" : "#f7fafc") + hsRect(x - 28, 72, 56, 1.4, n ? "#6d8296" : "#fff");
    s += label ? hsText(x, 80, 7, tone === "bad" ? (n ? "#ff9a9a" : "#b91c1c") : n ? "#e6eef5" : "#23323f", label, 52) : hsRect(x - 9, 76.5, 18, 1.8, n ? "#7d91a5" : "#a9b7c3", 0.9);
    const pole = x + 31;
    const lights = ["bad", "warn", "ok"];
    s += hsLine(`M${pole} 72V57`, n ? "#8fa2b3" : "#6a7a88", 1.6) + lights.map((t, j) => hsRect(pole - 2.7, hsRound(44.5 + j * 4.3), 5.4, 3.8, t === tone ? HS_LED[t] : n ? "#33465a" : "#cdd7df", 1, t === tone && hsActive(m) ? 'class="hs-blink"' : "")).join("");
    if (tone !== "idle") s += hsGlow(pole, hsRound(46.5 + lights.indexOf(tone) * 4.3), 10, 9, HS_LED[tone], n ? 0.7 : 0.35);
  });
  return s;
};

// 3. Materials: the filament store, every spool with its colour and what is left; the AMS and the dryer at the right
const hsMaterials = ({ view, machines, spools, night: n, min, num }) => {
  const low = view.options?.low_stock_grams ?? 100;
  const rows = spools.map((r) => ({ color: hsColor(r), left: hsLeft(r.pct), grams: r.remaining_g, low: r.remaining_g !== null && r.remaining_g !== undefined && r.remaining_g < low }));
  const max = Math.floor((814 - min) / 22.3);
  let s = "";
  if (max >= 4) {
    const cols = Math.min(max, Math.max(5, Math.ceil(rows.length / 3)));
    const shown = rows.length > cols * 3 ? [...rows.filter((r) => r.low), ...rows.filter((r) => !r.low)].slice(0, cols * 3) : rows;
    const w = hsRound(cols * 22.3 + 5);
    const x = hsRound(814 - w);
    const shelves = [27, 53.5, 80];
    const side = n ? "#77573b" : "#a97648";
    s += hsRect(x - 4, 2, w + 8, 79, n ? "#1f1710" : "#efd9b8", 1.5);
    const tags = [];
    shown.forEach((r, i) => {
      // From the bottom shelf up, each one filled as much as the others
      const shelf = shelves[2 - (i % 3)];
      const cx = hsRound(x + 14 + Math.floor(i / 3) * 22.3);
      s += hsSpool(cx, shelf - 12.5, 10, r.color, r.low ? 0.06 : r.left);
      if (r.low) tags.push(hsRect(cx - 10, shelf - 1.4, 20, 7.6, "#dc2626", 1) + hsText(cx, shelf + 4.6, 6, "#fff", `${num(r.grams)} g`, 18));
    });
    s += shelves.map((y) => hsRect(x - 4, y - 2, w + 8, 3, n ? "#8a6748" : "#b98758", 0.5) + hsRect(x - 4, y - 2, w + 8, 1, n ? "#ab8059" : "#dcae7f")).join("") + hsRect(x - 6, 0, 4, 82, side) + hsRect(814 + 2, 0, 4, 82, side) + tags.join("");
    if (cols > 7) {
      const wood = n ? "#d3a06b" : "#8a5a32";
      s += hsLine("M744 4L766 86M756 4L778 86", wood, 2.4) + [16, 29, 42, 55, 68, 80].map((y) => hsLine(`M${hsRound(744 + (y - 4) * 0.268)} ${y}h12`, wood, 1.8)).join("") + hsDot(767, 87, 2.6, "#3a2a1c") + hsDot(779, 87, 2.6, "#3a2a1c");
      s += hsPerson(800, 88, 1.08, { shirt: "#2f7d73", hair: "#23150e", skin: "#a8714d", arm: "up", flip: true }) + hsSpool(785.5, 45, 7.5, shown[0]?.color || "#ea580c", 1);
    } else if (x - 44 >= min) s += hsPerson(x - 26, 88, 1.08, { shirt: "#2f7d73", hair: "#23150e", skin: "#a8714d" });
  }
  const wood = n ? "#4b3a2b" : "#e2c49b";
  if (min < 836) {
    s += hsRect(836, 64, 92, 18, wood, 1.5) + [840, 884].map((x) => hsRect(x, 67, 40, 13, n ? "#5c4735" : "#efd6b2", 1) + hsRect(x + 16, 72.5, 8, 1.8, "#7b5a3a", 1)).join("");
    const units = machines.flatMap((m) => m.units || []);
    const unit = units.find((u) => u.slots?.some((x) => x.active)) || units[0];
    if (unit) {
      if (unit.drying?.active) s += hsGlow(882, 48, 56, 30, "#ff9a4d", n ? 0.4 : 0.28);
      const slots = unit.slots.slice(0, 4);
      s += hsGradient(n ? "#46515c" : "#5b6873", n ? "#262e36" : "#39444e", (f) => hsFill("M842 64V46Q842 36 853 36H911Q922 36 922 46V64Z", f)) + hsFill("M848 55V47Q848 41 855 41H909Q916 41 916 47V55Z", "#cfe9f2", `opacity="${n ? 0.3 : 0.45}"`);
      s += slots.map((r, i) => hsSpool(hsRound(858 + i * 16.2), 49.5, 7, hsColor(r), r.empty ? 0 : hsLeft(r.remain_pct)) + hsDot(hsRound(858 + i * 16.2), 60, 1.5, r.active ? "#34d399" : "#7b8894", r.active ? 'class="hs-blink"' : "")).join("");
      if (unit.drying?.active) s += [866, 882, 898].map((x) => hsLine(`M${x} 32q-3 -3.500 0 -6.500t0 -6.500`, "#f97316", 1.6, 'class="hs-heat"')).join("");
    } else s += hsBox(850, 64, 26, 20) + hsBox(884, 64, 30, 14) + hsBox(888, 50, 20, 12);
  }
  s += hsRect(944, 72, 62, 10, wood, 1.5);
  const dryer = machines.find((m) => m.kind === "dryer" && hsActive(m)) || machines.find((m) => m.kind === "dryer");
  if (dryer) {
    if (hsActive(dryer)) s += hsGlow(974, 60, 50, 34, "#ff9a4d", n ? 0.4 : 0.2) + [958, 974, 990].map((x) => hsLine(`M${x} 25q-3.5 -4 0 -7.5t0 -7.5`, "#f97316", 1.7, 'class="hs-heat"')).join("");
    s += hsMachine(dryer, 975, 72, Math.min(42, Math.floor((42 * 62) / Math.max(62, hsMachineWidth(dryer, 42)))), hsActive(dryer));
    if (dryer.temperature !== null && dryer.temperature !== undefined) s += hsRect(1003, 40, 27, 13, "#fff", 2, `opacity="${n ? 0.92 : 1}"`) + hsText(1016.5, 49.3, 7.5, "#b45309", `${num(dryer.temperature)} °C`, 24);
  } else s += hsBox(950, 72, 30, 22) + hsBox(983, 72, 20, 14);
  return s;
};

// 4. History and costs: the week on a board, the latest jobs as finished parts with their price, the week's total
const HS_PARTS = [
  (x) => hsLayers(x - 13, 40, 27, 20, "#2f9e6e") + hsRect(x - 15, 36.5, 31, 5, "#267f59", 1.5),
  (x) => hsAt(x, 0, 1, hsFill("M-10 60Q-14 44 -6 36H6Q14 44 10 60Z", "#e8622c") + hsLine("M-9 40Q0 42 9 40M-10 46Q0 48 10 46M-10 52Q0 54 10 52", "#000", 0.6, 'opacity=".2"') + hsLine("M0 36V25M0 30q-7 -1 -8 -7q7 0 8 7M0 28q6 -1 7 -6q-6 0 -7 6", "#2f9e6e", 1.8)),
  (x) => hsAt(x, 45, 1, `<g class="hs-spin">${hsRange(10).map((i) => `<rect x="-2.6" y="-15" width="5.2" height="6" rx="1" fill="#3b82f6" transform="rotate(${i * 36})"/>`).join("")}${hsDot(0, 0, 11, "#3b82f6")}${hsDot(0, 0, 7.5, "#60a5fa")}${hsDot(0, 0, 3.2, "#1e3a8a")}</g>`),
  (x) => hsAt(x, 0, 1, hsFill("M-18 50H18L12 60H-12Z", "#f5b400") + hsRect(-5, 40, 13, 10, "#f5b400", 1) + hsRect(-2.5, 42.5, 8, 4.5, "#fff6d8", 1) + hsRect(0, 34, 5, 6.5, "#d99a00", 1) + hsLine("M-18 50H18", "#c98e00", 1.4)),
  (x) => hsAt(x, 0, 1, hsLine("M0 59V31", "#9b5de5", 4.5) + hsFill("M-10 60H10V57H-10Z", "#7b3fc9") + hsLine("M-13 47V36Q-13 24 0 24T13 36V47", "#475569", 3) + hsRect(-17, 42, 7, 13, "#64748b", 3) + hsRect(10, 42, 7, 13, "#64748b", 3)),
  (x) => hsLayers(x - 11, 46, 22, 14, "#e11d78") + hsAt(x, 0, 1, hsDot(0, 39, 6.5, "#e11d78") + hsDot(-2.5, 38, 1, "#fff") + hsDot(2.5, 38, 1, "#fff") + hsRect(-8, 58, 5, 2.5, "#a21155") + hsRect(3, 58, 5, 2.5, "#a21155")),
];
const hsLayers = (x, y, w, h, color) => hsRect(x, y, w, h, color, 1.5) + hsRange(Math.floor(h / 3)).map((i) => hsLine(`M${x + 0.6} ${y + 2.5 + i * 3}h${w - 1.2}`, "#000", 0.5, 'opacity=".16"')).join("");
/** A failed job: the filament went everywhere. */
const hsTangle = (x) => hsAt(x, 0, 1, hsLine("M-13 59Q-16 48 -5 50T3 42T10 52T-6 57T-2 46T13 57T-9 60", "#94a3b8", 2) + hsLine("M-8 56Q2 40 6 55T-3 59", "#cbd5e1", 1.6));

const hsHistory = ({ view, night: n, min, locale, zone }) => {
  const jobs = view.jobs || [];
  const money = (v) => wsMoney(v, locale, view.currency);
  let s = "";
  // The till: the last 7 days
  s += hsRect(936, 60, 98, 22, n ? "#4a4480" : "#c9c1ea", 2) + hsFill("M950 60V46H986L992 60Z", n ? "#8b95a8" : "#55607a") + hsGradient("#2b3440", "#141a22", (f) => hsRect(942, 21, 58, 21, f, 2.5)) + hsRect(968, 41, 6, 6, "#3b4658") + hsText(971, 36, 12, "#7df0c4", money(view.stats?.week?.cost ?? 0), 52) + hsRange(3).map((i) => hsRect(954 + i * 9, 49, 6, 3, "#e8edf4", 0.8) + hsRect(955 + i * 9, 54, 6, 3, "#f5a524", 0.8)).join("");
  s += hsFill("M1004 60V43H1022V60L1019 57.5L1016 60L1013 57.5L1010 60L1007 57.5Z", "#fff", `stroke="${n ? "#8b95a8" : "#b7afd9"}" stroke-width=".8"`) + hsLine("M1007 47h12M1007 50.5h8M1007 54h10", "#8892a6", 1.1);
  // The latest jobs on the counter, the newest at the right; a failed one is a tangle
  const space = 914 - min; // the board comes first when both do not fit
  const count = Math.min(6, Math.max(0, Math.floor((space - (space > 280 ? 194 : 0)) / 42)));
  const latest = jobs.filter((j) => j.result !== "cancelled").slice(0, count).reverse();
  const from = 914 - count * 42;
  if (count) {
    s += hsRect(from, 60, 914 - from, 22, n ? "#3a3566" : "#fff", 2) + hsRect(from, 60, 914 - from, 2.2, n ? "#6e66a8" : "#d9d3f2", 1) + hsRect(from + 8, 66, 914 - from - 16, 11, n ? "#2a264d" : "#f0edfb", 1.5) + hsRect(from + 10, 3, 914 - from - 20, 3.5, n ? "#6e66a8" : "#a79fd0", 1.5);
    const spots = hsRange(Math.ceil(count * 0.7)).map((i) => hsRound(from + ((i + 0.5) * (914 - from)) / Math.ceil(count * 0.7)));
    if (n) s += spots.map((x) => hsFill(`M${x - 5} 7L${x - 24} 60H${x + 24}L${x + 5} 7Z`, "#fff0c0", 'opacity=".12"')).join("");
    s += spots.map((x) => hsRect(x - 5, 5.5, 10, 3, "#ffe08a", 1)).join("");
    latest.forEach((j, i) => {
      const x = from + 21 + (count - latest.length + i) * 42;
      const pick = [...String(j.id)].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 7) % HS_PARTS.length;
      s += j.result === "failed" ? hsTangle(x) : HS_PARTS[pick](x);
      if (j.cost !== null && j.cost !== undefined) s += hsRect(x - 18, 65.5, 36, 11.5, n ? "#ffe9a8" : "#fff4cf", 2, 'stroke="#d9a520" stroke-width=".9"') + hsText(x, 73.8, 7.5, "#5c4300", money(j.cost), 32);
    });
  }
  const left = from - 192;
  if (left < min) return s;
  // The board: finished and failed jobs of each of the last 7 days, and what they cost
  const key = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
  const weekday = new Intl.DateTimeFormat(locale, { timeZone: zone, weekday: "narrow" });
  const now = Date.parse(view.now) || Date.now();
  const days = hsRange(7).map((i) => ({ at: now - (6 - i) * 86400000, done: 0, failed: 0, cost: 0 }));
  const byDay = new Map(days.map((d) => [key.format(d.at), d]));
  for (const j of jobs) {
    const day = byDay.get(key.format(Date.parse(j.end)));
    if (!day) continue;
    if (j.result === "finished") day.done += 1;
    if (j.result === "failed") day.failed += 1;
    day.cost += j.cost || 0;
  }
  const most = Math.max(4, ...days.map((d) => d.done + d.failed));
  const dear = Math.max(0.01, ...days.map((d) => d.cost));
  s += hsRect(left, 6, 172, 62, n ? "#0f1b22" : "#fff", 3, `stroke="${n ? "#5a6a78" : "#b7afd9"}" stroke-width="2"`) + hsLine(`M${left + 30} 68L${left + 24} 82M${left + 142} 68L${left + 148} 82`, n ? "#8a94a8" : "#8d84b5", 2.2);
  const points = [];
  days.forEach((d, i) => {
    const x = left + 12 + i * 22;
    const [done, failed] = [hsRound((d.done * 40) / most), hsRound((d.failed * 40) / most)];
    if (done) s += hsRect(x, hsRound(56 - done), 12, done, n ? "#3fb79f" : "#2f7d73", 1.5);
    if (failed) s += hsRect(x, hsRound(56 - done - failed), 12, hsRound(Math.max(1.5, failed - 1)), "#ef4444", 1.5);
    s += hsText(x + 6, 64.5, 6.5, n ? "#b8c4ce" : "#5b5478", weekday.format(d.at));
    points.push([x + 6, hsRound(54 - (d.cost * 40) / dear)]);
  });
  return s + hsLine(`M${points.map((p) => p.join(" ")).join("L")}`, "#f5a524", 1.9) + points.map(([x, y]) => hsDot(x, y, 2, "#fff", 'stroke="#f5a524" stroke-width="1.3"')).join("");
};

// 5. Upkeep: the three most urgent tasks on the board, the hours on the dials, the machine to look after on the table
const hsUpkeep = ({ view, machines, night: n, min }) => {
  const shown = new Set(machines.map((m) => m.id));
  const tasks = (view.tasks || []).filter((t) => shown.has(t.machine) && t.state !== "offline");
  const due = tasks.find((t) => t.state !== "ok");
  const machine = due && machines.find((m) => m.id === due.machine);
  const color = { ok: "#22a06b", soon: "#e08a00", overdue: "#dc2626" };
  const grid = n ? "#264736" : "#d0e6c9";
  const start = Math.max(min, 452);
  let s = hsRange(6).map((r) => hsLine(`M${min} ${8 + r * 12}H1100`, grid, 0.8) + hsRange(Math.floor((1100 - start) / 24)).map((i) => hsLine(`M${1096 - i * 24 - (r % 2) * 12} ${8 + r * 12}v12`, grid, 0.8)).join("")).join("");
  s += hsRange(Math.floor((1100 - min) / 28)).map((i) => hsFill(`M${1072 - i * 28} 80h14l-7 3.5h-14z`, "#f5c22e", 'opacity=".9"')).join("");
  if (min <= 470) {
    s += hsRect(470, 5, 118, 64, n ? "#7a5a3e" : "#d8ab78", 3) + hsRect(475, 10, 108, 54, n ? "#e8e4d6" : "#fffdf5", 1.5);
    tasks.slice(0, 3).forEach((t, i) => {
      const y = 21 + i * 16;
      const c = color[t.state] || color.ok;
      const ok = t.state === "ok";
      s += hsRect(480, y - 6, 11, 11, ok ? c : "#fff", 2, `stroke="${c}" stroke-width="1.6"`) + (ok ? hsLine(`M482.5 ${y - 0.5}l2.3 2.5 4 -4.6`, "#fff", 1.7) : t.state === "overdue" ? hsText(485.5, y + 2.7, 9, c, "!") : "");
      s += hsRect(496, y - 5, [58, 70, 48][i], 3, "#59636b", 1.5) + hsRect(496, y + 1, 80, 3.6, "#dfe3dc", 1.8) + hsRect(496, y + 1, hsRound(80 * Math.min(1, t.ratio)), 3.6, c, 1.8);
    });
  }
  const dials = tasks.filter((t) => t.unit === "hours" && t.every_hours).slice(0, 2);
  dials.forEach((t, i) => {
    const x = 622 + i * 46;
    if (x - 22 < min) return;
    const ratio = Math.max(0.02, Math.min(1, t.ratio));
    const at = (r, k) => {
      const a = Math.PI * (1.25 - 1.5 * k);
      return `${hsRound(x + r * Math.cos(a))} ${hsRound(33 - r * Math.sin(a))}`;
    };
    const arc = (k) => `M${at(14.5, 0)}A14.5 14.5 0 ${k > 0.667 ? 1 : 0} 1 ${at(14.5, k)}`;
    s += hsDot(x, 33, 20, n ? "#e8efe9" : "#fff", `stroke="${n ? "#8fa79a" : "#8aa392"}" stroke-width="2.4"`) + hsLine(arc(1), "#dbe3dc", 3.6) + hsLine(arc(ratio), color[t.state] || color.ok, 3.6) + hsLine(`M${x} 33L${at(10, ratio)}`, "#26323a", 1.8) + hsDot(x, 33, 2.3, "#26323a") + hsText(x, 47, 7, "#26323a", `${Math.round(t.ratio * t.every_hours)} h`, 24);
  });
  if (min <= 712) {
    const steel = n ? "#9aa8a0" : "#6f8177";
    if (n) s += hsFill("M768 12L722 74H818L782 12Z", "#ffe3a1", 'opacity=".16"') + hsGlow(775, 14, 26, 16, "#ffdf98", 0.55);
    s += hsLine("M744 0L758 9", n ? "#93a89b" : "#61756a", 2) + hsFill("M756 4L786 7L782 16L754 13Z", "#e5484d") + hsRect(757, 13.5, 24, 2.2, "#fff3c9", 1) + hsRect(712, 66, 122, 4.5, steel, 1.5) + hsLine("M722 70L716 84M722 70L734 84M824 70L818 84M824 70L830 84", steel, 2.6);
    if (machine) s += hsMachine(machine, 762, 66, { laser: 34, cnc: 36, dryer: 38, extractor: 38 }[machine.kind] || 46, false);
    s += hsAt(812, 66, 1, hsFill("M-6 0V-9Q-6 -12 0 -12T6 -9V0Z", "#e5a11f") + hsLine("M0 -12V-15L9 -21", "#5f6b76", 2));
    if (machine) s += `<g class="hs-blink">${hsFill("M823 47q-2.2 3.6 0 4.8q2.2 -1.2 0 -4.8z", "#e08a00")}</g>`;
  }
  if (min <= 834) s += hsPerson(852, 88, 1.16, { shirt: "#2f6fb3", hair: "#6b3f22", arm: machine ? "tool" : "", flip: true, cap: "#e5a11f" });
  // The tool trolley and the spare parts
  if (min <= 880) s += hsRect(884, 44, 62, 36, "#d43b3b", 2.5) + hsRect(882, 41, 66, 4.5, "#a92b2b", 1.5) + [48, 56.5, 65].map((y, i) => hsRect(888, y, 54, i === 2 ? 11.5 : 6.5, "#e35252", 1) + hsRect(906, y + 2, 18, 1.8, "#ffd9d9", 1)).join("") + hsDot(894, 83, 3.4, "#26323a") + hsDot(936, 83, 3.4, "#26323a") + hsLine("M948 46h6v14", "#8a98a2", 2.2) + hsLine("M896 41L892 27", "#8b98a3", 2.2) + hsRect(889.5, 18, 4.6, 10, "#2f7d73", 2, 'transform="rotate(-15 892 23)"') + hsLine("M910 41V24M907 21A3.7 3.7 0 1 0 913 21", "#8b98a3", 2.6) + hsAt(928, 41, 1, hsRect(-5, -13, 10, 13, "#3b82f6", 1.5) + hsRect(-2, -17, 4, 4, "#e8eef4") + hsLine("M2 -16H9", "#e5484d", 1.4));
  s += [26, 56].map((y) => hsRect(972, y, 66, 3, n ? "#8a6748" : "#a97c55", 1)).join("") + [982, 996, 1010].map((x) => hsFill(`M${x - 4.5} 10h9v8l-2.6 3v2.5l-1.2 2h-1.4l-1.2 -2V21l-2.6 -3z`, "#d9a13b") + hsRect(x - 4.5, 12.5, 9, 1.3, "#a87417") + hsRect(x - 4.5, 15.5, 9, 1.3, "#a87417")).join("");
  return s + hsRect(1021, 11, 14, 15, "#eef2f4", 1.5, 'stroke="#8b98a3" stroke-width=".9"') + hsLine("M1024 14v9M1028 14v9M1032 14v9", "#8b98a3", 1.3) + hsLine("M993 45A8 8 0 1 0 977 45A8 8 0 1 0 993 45", n ? "#8b98a3" : "#2b3440", 3.4) + hsRect(1000, 39, 17, 17, "#f0a51e", 1.5) + hsRect(1003, 45, 11, 2, "#7a5200", 1) + hsRect(1021, 42, 13, 14, "#7fc4e8", 1.5) + hsLine("M1024 46h7M1024 49.5h7", "#fff", 1.4);
};

// 6. Settings: one object per setting — a breaker per machine, the prices, the notifications, the plug, the extraction
const hsSettings = ({ view, machines, all, night: n, min, tr, num, locale }) => {
  const o = view.options || {};
  const metal = [n ? "#7d8c9c" : "#dfe6ec", n ? "#4a5767" : "#a9b6c2"];
  const ink = n ? "#e3eaf2" : "#26323f";
  const soft = n ? "#aebccb" : "#5b6b7a";
  const plate = n ? "#dfe6ee" : "#fff";
  const duct = Math.max(min, 452);
  let s = hsGradient(...metal, (f) => hsRect(duct, 3, 1004 - duct, 11, f)) + hsRange(Math.floor((1000 - duct) / 40)).map((i) => hsLine(`M${996 - i * 40} 3V14`, n ? "#3a4656" : "#8d9caa", 1.2)).join("");
  if (o.extractor_follow) s += hsLine(`M${duct + 18} 8.5H1000`, "#fff", 1.3, 'stroke-dasharray="5 11" class="hs-flow" opacity=".7"');
  const blades = [0, 90, 180, 270].map((a) => `<path d="M0 0Q6 -3 5 -10.5Q-3 -11 0 0Z" fill="${o.extractor_follow ? "#2f9e8d" : "#94a3b8"}" transform="rotate(${a})"/>`).join("");
  s += hsAt(-8, 0, 1, hsGradient(...metal, (f) => hsFill("M1000 3H1036V34H1008V14H1000Z", f)) + hsDot(1022, 42, 15, n ? "#39475a" : "#8d9caa") + hsDot(1022, 42, 12, n ? "#141a23" : "#eef2f6") + hsAt(1022, 42, 1, `<g class="${o.extractor_follow ? "hs-spin" : ""}">${hsDot(0, 0, 11, "none")}${blades}${hsDot(0, 0, 2.5, "#e8eef4")}</g>`));
  if (min <= 470) {
    s += hsRect(470, 20, 156, 52, n ? "#3a4759" : "#fff", 4, `stroke="${n ? "#5f7086" : "#aeb9c5"}" stroke-width="1.6"`) + hsRect(476, 32, 144, 28, n ? "#1b2430" : "#e8edf2", 2) + hsRect(476, 45, 144, 2, n ? "#46556a" : "#c3ccd6") + hsText(548, 68.5, 6.5, n ? "#b9c5d2" : "#5b6b7a", tr("tab_machines").toUpperCase(), 130);
    all.slice(0, 7).forEach((m, i) => {
      const x = 480 + i * 20;
      s += hsRect(x, 34, 16, 24, plate, 1.5, 'stroke="#9aa7b4" stroke-width=".9"') + hsRect(x + 4.5, m.hidden ? 46 : 37, 7, 9, m.hidden ? "#94a3b8" : "#2f7d73", 1.2) + hsDot(x + 8, 28, 1.9, m.hidden ? (n ? "#5f7086" : "#c3ccd6") : "#22b573");
    });
  }
  const dial = (x, value, top, color, unit) => {
    if (x - 20 < min) return "";
    const turn = Math.round(-135 + 270 * Math.min(1, Math.max(0, (Number(value) || 0) / top)));
    const marks = hsRange(9).map((i) => {
      const a = Math.PI * (1.25 - i * 0.1875);
      return `M${hsRound(x + 12 * Math.cos(a))} ${hsRound(40 - 12 * Math.sin(a))}L${hsRound(x + 14 * Math.cos(a))} ${hsRound(40 - 14 * Math.sin(a))}`;
    });
    return `${hsDot(x, 40, 16, plate, 'stroke="#8d9caa" stroke-width="2"')}${hsLine(marks.join(""), "#8d9caa", 1)}${hsDot(x, 40, 8.5, color)}<g transform="rotate(${turn} ${x} 40)">${hsRect(x - 1.2, 32.5, 2.4, 6.5, "#fff", 1.2)}</g>${hsText(x, 67, 7.5, ink, wsMoney(value, locale, view.currency), 42)}${hsText(x, 75, 6.5, soft, unit)}`;
  };
  s += dial(656, o.electricity_price, 0.6, "#e0a100", "kWh") + dial(702, o.filament_price, 50, "#2f7d73", "kg");
  if (min <= 738) {
    s += hsRect(738, 22, 31, 56, "#141a23", 5) + hsGradient(n ? "#223a5e" : "#8fc4ee", n ? "#3b2f63" : "#d9ecfb", (f) => hsRect(740.5, 25, 26, 50, f, 3)) + hsRect(749, 26.5, 9, 1.8, "#141a23", 1);
    // A notification comes out of it once a service is chosen
    s += o.notify ? `<g class="hs-bob">${hsRect(742.5, 32, 42, 15, "#fff", 3, 'stroke="#b8c4d0" stroke-width=".7"')}${hsDot(750, 39.5, 4.5, "#2f7d73")}${hsLine("M748 39.6l1.5 1.6 2.7 -3", "#fff", 1.3)}${hsRect(757, 36, 22, 2.5, "#33414f", 1.2)}${hsRect(757, 41, 15, 2.2, "#9aa7b4", 1.1)}</g>` : hsLine("M749 45a4.5 4.5 0 1 1 9 0c0 5 2 6 2 6h-13s2 -1 2 -6M752 54h3M746 39l15 17", "#fff", 1.5);
  }
  if (min <= 808) s += hsRect(808, 24, 34, 34, plate, 5, 'stroke="#9aa7b4" stroke-width="1.3"') + hsDot(825, 41, 11.5, n ? "#c4ced8" : "#e8edf2") + hsDot(821, 41, 1.7, "#33414f") + hsDot(829, 41, 1.7, "#33414f") + hsDot(836.5, 29.5, 2, o.auto_off ? "#22b573" : "#94a3b8", o.auto_off ? 'class="hs-blink"' : "") + hsLine("M825 58Q825 74 848 74H872", n ? "#8d9caa" : "#4b5968", 2.6);
  const machine = machines.find((m) => m.kind === "printer") || machines[0];
  if (min <= 866) s += hsRect(866, 77, 96, 4, n ? "#8a6445" : "#c8935f", 1);
  if (machine && min <= 866) s += hsMachine(machine, 908, 77, { laser: 36, cnc: 38, dryer: 40, extractor: 40 }[machine.kind] || 50, false);
  if (!o.auto_off) return s;
  // The machine cools down before its plug is turned off
  return s + hsRect(948, 30, 6.5, 32, plate, 3.25, 'stroke="#8d9caa" stroke-width="1.2"') + hsRect(949.8, 43, 2.9, 18, "#ef4444", 1.45) + hsDot(951.25, 63, 4.6, "#ef4444") + hsLine("M957 36h4M957 42h3M957 48h4M957 54h3", soft, 1) + hsText(974, 45, 7.5, n ? "#ffb4a8" : "#b91c1c", `${num(o.auto_off_temp)}°`) + hsLine("M968 52v11M965 60l3 3.5 3 -3.5", n ? "#8fc4ee" : "#2563eb", 1.7);
};

/** For each tab: its scene, its walls and floor (light, dark), and the part a phone's 90 px header shows (its left edge). */
export const HS_SCENES = {
  workshop: { draw: hsWorkshop, wall: [["#d9ece6", "#eef6ef"], ["#12282e", "#1b3a41"]], floor: ["#c9d3cf", "#20343a"], phone: 710 },
  machines: { draw: hsMachines, wall: [["#dbe7f2", "#f1f6fa"], ["#101d2e", "#1e3247"]], floor: ["#b5c1cb", "#23323f"], phone: 706 },
  materials: { draw: hsMaterials, wall: [["#fbeed9", "#fff8ec"], ["#2a1f16", "#3d2d20"]], floor: ["#d9bd97", "#241a12"], phone: 640 },
  history: { draw: hsHistory, wall: [["#e9e6fa", "#f8f6ff"], ["#1d1a33", "#2c2850"]], floor: ["#c9c3e6", "#15132a"], phone: 728 },
  upkeep: { draw: hsUpkeep, wall: [["#e2f2dd", "#f5faec"], ["#13271c", "#1d3a2a"]], floor: ["#b9c8b3", "#22352b"], phone: 690 },
  settings: { draw: hsSettings, wall: [["#e4e9ef", "#f6f8fa"], ["#161c26", "#242e3c"]], floor: ["#bfc8d2", "#10151d"], phone: 640 },
};
