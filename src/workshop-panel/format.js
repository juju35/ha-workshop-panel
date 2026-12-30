// ── Formatting ──
export const wsEsc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Building an Intl formatter takes far longer than using it: each one is built once.
const wsFormatters = new Map();
export const wsFormatter = (type, locale, options) => {
  const key = `${type}|${locale}|${JSON.stringify(options)}`;
  if (!wsFormatters.has(key)) wsFormatters.set(key, new Intl[type](locale, options));
  return wsFormatters.get(key);
};

export const wsNum = (value, locale, digits = 0) =>
  value === null || value === undefined || Number.isNaN(Number(value))
    ? "—"
    : wsFormatter("NumberFormat", locale, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(Number(value));

export const wsMoney = (value, locale, currency) => {
  if (value === null || value === undefined) return "—";
  try {
    return wsFormatter("NumberFormat", locale, { style: "currency", currency: currency || "EUR" }).format(value);
  } catch (_err) {
    return `${wsNum(value, locale, 2)} ${currency || ""}`.trim();
  }
};

// Minutes → "1 h 15", "12 min".
export const wsDuration = (minutes, locale) => {
  if (minutes === null || minutes === undefined) return "—";
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${wsNum(h, locale)} h ${String(rest).padStart(2, "0")}` : `${wsNum(h, locale)} h`;
};

export const wsTime = (date, locale, timeZone) =>
  date ? wsFormatter("DateTimeFormat", locale, { hour: "2-digit", minute: "2-digit", ...(timeZone ? { timeZone } : {}) }).format(date instanceof Date ? date : new Date(date)) : "—";

export const wsDay = (date, locale, timeZone) =>
  date ? wsFormatter("DateTimeFormat", locale, { day: "numeric", month: "short", ...(timeZone ? { timeZone } : {}) }).format(date instanceof Date ? date : new Date(date)) : "—";

// Grams → "840 g", "2,4 kg".
export const wsMass = (grams, locale) =>
  grams === null || grams === undefined ? "—" : grams >= 1000 ? `${wsNum(grams / 1000, locale, 1)} kg` : `${wsNum(grams, locale)} g`;

// Millilitres → "120 mL", "1,2 L".
export const wsVolume = (ml, locale) =>
  ml === null || ml === undefined ? "—" : ml >= 1000 ? `${wsNum(ml / 1000, locale, 1)} L` : `${wsNum(ml, locale)} mL`;

// The end of a job: its end-time entity, else now + the remaining minutes.
export const wsEnd = (m) => {
  if (m.end_time && !Number.isNaN(Date.parse(m.end_time))) return new Date(m.end_time);
  if (m.remaining_min !== null && m.remaining_min !== undefined) return new Date(Date.now() + m.remaining_min * 60000);
  return null;
};

export const wsIcon = (path, size = 18, color = "currentColor") =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;

// A form field the user changed: its value is no longer the one it was drawn with.
export const wsEdited = (el) => {
  if (el.type === "checkbox" || el.type === "radio") return el.checked !== el.defaultChecked;
  if (el.tagName === "SELECT") return [...el.options].some((o) => o.selected !== o.defaultSelected);
  return el.value !== el.defaultValue;
};
