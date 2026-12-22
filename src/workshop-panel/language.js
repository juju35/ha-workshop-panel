// ── Language ──
// Strings of a Home Assistant language: the full tag when translated (sr-Latn), else its base (fr-FR: fr), else English.
import { STRINGS } from "./i18n/strings.js";

export const wsStrings = (language) => STRINGS[language] || STRINGS[String(language || "").split("-")[0]] || STRINGS.en;

const wsSingular = (locale, count) => {
  try {
    return new Intl.PluralRules(locale).select(Number(count)) === "one";
  } catch (_err) {
    return Number(count) === 1;
  }
};

// A text with {placeholders} filled in; a key missing in a language falls back to English, then to the key.
// A count (`n`, or `count` when `n` is already formatted) takes the singular text, `<key>_one`, where the language does:
// 1 in English, 0 and 1 in French, 1 and 21 in Russian…
export const wsText = (strings, key, values = {}, locale = "en") => {
  const one = values.n !== undefined && strings[`${key}_one`];
  const text = one && wsSingular(locale, values.count ?? values.n) ? one : (strings[key] ?? STRINGS.en[key] ?? key);
  return String(text).replace(/\{(\w+)\}/g, (_, name) => (values[name] ?? "").toString());
};

// Locale of numbers and dates: Home Assistant's own when it is the language of the texts, else that language.
export const wsLocale = (hass) => {
  const full = hass?.locale?.language || hass?.language || "en";
  return full === "pt" ? "pt-PT" : full;
};
