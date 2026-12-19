// ── Language ──
// Strings of a Home Assistant language: the full tag when translated (sr-Latn), else its base (fr-FR: fr), else English.
import { STRINGS } from "./i18n/strings.js";

export const wsStrings = (language) => STRINGS[language] || STRINGS[String(language || "").split("-")[0]] || STRINGS.en;

// A text with {placeholders} filled in; a key missing in a language falls back to English, then to the key.
export const wsText = (strings, key, values = {}) =>
  String(strings[key] ?? STRINGS.en[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => (values[name] ?? "").toString());

// Locale of numbers and dates: Home Assistant's own when it is the language of the texts, else that language.
export const wsLocale = (hass) => {
  const full = hass?.locale?.language || hass?.language || "en";
  return full === "pt" ? "pt-PT" : full;
};
