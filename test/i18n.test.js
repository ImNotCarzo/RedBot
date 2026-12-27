const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const i18n = require(path.join(ROOT, "src/i18n"));
const internals = require(path.join(ROOT, "src/i18n/internal.js"));

test("t() resolves strings, falls back to Spanish and returns the key when missing", () => {
  assert.equal(i18n.t("es", "error.guild_only"), "Este comando solo se puede usar en servidores");
  assert.equal(i18n.t("en", "error.guild_only"), "This command can only be used in servers");
  assert.equal(i18n.t("en-US", "error.guild_only"), "This command can only be used in servers");
  assert.equal(i18n.t("fr", "error.guild_only"), "Este comando solo se puede usar en servidores");
  const unknownKey = ["missing", "key"].join(".");
  assert.equal(i18n.t("es", unknownKey), unknownKey);
});

test("t() interpolates placeholders and preserves unknown ones", () => {
  const key = "error.missing_perm";
  const rendered = i18n.t("es", key, { perms: "ManageGuild" });
  assert.match(rendered, /ManageGuild/);
  assert.doesNotMatch(rendered, /\{perms\}/);
  assert.match(i18n.t("es", key, {}), /\{perms\}/);
});

test("dictionaries keep ES/EN key parity", () => {
  assert.deepEqual(Object.keys(internals.STRINGS.es).sort(), Object.keys(internals.STRINGS.en).sort());
});

test("normalizeLang and detectLocaleLang map locales predictably", () => {
  assert.equal(i18n.normalizeLang("en"), "en");
  assert.equal(i18n.normalizeLang("en-US"), "en");
  assert.equal(i18n.normalizeLang("es"), "es");
  assert.equal(i18n.normalizeLang(""), "es");
  assert.equal(i18n.normalizeLang(undefined), "es");
  assert.equal(i18n.detectLocaleLang("es-ES"), "es");
  assert.equal(i18n.detectLocaleLang("en-GB"), "en");
  assert.equal(i18n.detectLocaleLang("fr-FR"), "en");
  assert.equal(i18n.detectLocaleLang(""), "es");
});

test("translatePayload translates text without altering English or placeholders", () => {
  const es = { content: "Este comando solo funciona en servidores" };
  assert.equal(i18n.translatePayload(es, "en").content, "This command only works in servers");
  assert.equal(i18n.translatePayload(es, "es").content, es.content);
  const mention = { content: "Hola <@123>" };
  assert.equal(i18n.translatePayload(mention, "en").content, mention.content);
});

test("localizeCommand builds en-US/en-GB locales deterministically", () => {
  const command = {
    name: "test",
    description: "Prueba",
    options: [{ name: "flag", description: "Bandera", type: 5 }],
  };
  const localized = i18n.localizeCommand(command);
  assert.ok(localized.description_localizations);
  assert.ok(localized.description_localizations["en-US"]);
  assert.equal(typeof localized.description_localizations["en-GB"], "string");
  assert.ok(localized.options[0].description_localizations);
  assert.equal(localized.options[0].description_localizations["en-US"], "Bandera");
});

test("runWithLang, getCurrentLang and runWithGuildContext propagate context", () => {
  assert.equal(i18n.getCurrentLang(), "es");
  const inner = i18n.runWithLang("en", () => i18n.getCurrentLang());
  assert.equal(inner, "en");
  assert.equal(i18n.getCurrentLang(), "es");
  const themed = i18n.runWithGuildContext({ lang: "en", accentColor: "#112233" }, () => ({
    lang: i18n.getCurrentLang(),
    accent: i18n.getCurrentAccentColor(),
  }));
  assert.deepEqual(themed, { lang: "en", accent: 0x112233 });
  assert.equal(i18n.parseHexColorInt("#abc"), 0xaabbcc);
  assert.equal(i18n.parseHexColorInt("invalid"), null);
});
