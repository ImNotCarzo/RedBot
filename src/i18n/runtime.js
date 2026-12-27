const { AsyncLocalStorage } = require("async_hooks");
const { STRINGS } = require("./strings");

const langStorage = new AsyncLocalStorage();
const themeStorage = new AsyncLocalStorage();
const DEFAULT_RED_INT = 0xff383d; // 16726077

function normalizeLang(lang) {
  return String(lang || "")
    .toLowerCase()
    .startsWith("en")
    ? "en"
    : "es";
}

function detectLocaleLang(locale) {
  const raw = String(locale || "")
    .toLowerCase()
    .trim();
  if (!raw) return "es";
  return raw.startsWith("es") ? "es" : "en";
}

function t(lang, key, vars = {}) {
  const resolved = normalizeLang(lang);
  const template = STRINGS[resolved]?.[key] ?? STRINGS.es[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}

function getCurrentLang() {
  return langStorage.getStore() || "es";
}

function runWithLang(lang, fn) {
  return langStorage.run(normalizeLang(lang), fn);
}

function parseHexColorInt(input) {
  if (typeof input === "number" && Number.isInteger(input) && input >= 0 && input <= 0xffffff) {
    return input;
  }
  if (typeof input !== "string") return null;
  let hex = input.trim().replace(/^(?:#|0x)/i, "");
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  }
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
  return parseInt(hex, 16);
}

function getCurrentAccentColor() {
  const val = themeStorage.getStore();
  return Number.isInteger(val) ? val : null;
}

function runWithTheme(accentColor, fn) {
  const intColor = parseHexColorInt(accentColor);
  return themeStorage.run(intColor, fn);
}

function runWithGuildContext({ lang = "es", accentColor = null } = {}, fn) {
  return runWithLang(lang, () => runWithTheme(accentColor, fn));
}

module.exports = {
  langStorage,
  themeStorage,
  DEFAULT_RED_INT,
  normalizeLang,
  detectLocaleLang,
  t,
  getCurrentLang,
  runWithLang,
  parseHexColorInt,
  getCurrentAccentColor,
  runWithTheme,
  runWithGuildContext,
};
