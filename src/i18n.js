// Interface language (German, English, Arabic). The German text in the code is the key; data/ui.json holds [English, Arabic].
//   tt("Heute") · tt`Lektion ${n}` (key "Lektion {0}") · tn(n, "Karte", "Karten")
//   A text with two meanings gets a suffix: tt("Wörter|title") shows "Wörter".
// Learning content (words, sentences, exam phrases) is never translated here. Missing texts fall back to German; tests/i18n.mjs finds them.
import UI from "./data/ui.json";

export const UI_LANGS = [["de", "Deutsch"], ["en", "English"], ["ar", "العربية"]];
const isLang = (x) => UI_LANGS.some(([k]) => k === x);
let lang = "de";
export const uiLang = () => lang;
export function setUiLang(x) { lang = isLang(x) ? x : "de"; }
/** For dates and numbers. Arabic with the month names of the Levant and Western digits, like the rest of the app. */
export const locale = () => ({ de: "de-DE", en: "en-GB", ar: "ar-SY-u-nu-latn" })[lang];

export function tt(s, ...vals) {
  const key = typeof s === "string" ? s : s.reduce((a, part, i) => `${a}{${i - 1}}${part}`);
  const text = lang === "de" ? key.replace(/\|[a-z]+$/, "") : UI[key]?.[lang === "en" ? 0 : 1] ?? key.replace(/\|[a-z]+$/, "");
  return vals.length ? text.replace(/\{(\d+)\}/g, (_, i) => vals[i]) : text;
}
// Arabic counts 3–10 with the plural, everything above with the singular.
const FEW = { Tage: "أيام", Karten: "بطاقات", Wörter: "كلمات", Personen: "أشخاص" };
/** The counted word only: tn(3, "Karte", "Karten"). */
export function tn(n, one, many) {
  if (lang === "ar") { const r = n % 100; return r >= 3 && r <= 10 ? FEW[many] : tt(r === 1 || r === 2 ? one : many); }
  return tt(n === 1 ? one : many);
}
