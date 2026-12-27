const {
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
} = require("./runtime");
const {
  translateEmbed,
  translateModal,
  translatePayload,
  applyAccentColorToEmbed,
  applyAccentColorToPayload,
  wrapInteractionForLang,
  installV2I18nHooks,
} = require("./hooks");
const { localizeCommand } = require("./commands");

installV2I18nHooks();

module.exports = {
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
  translateEmbed,
  translateModal,
  translatePayload,
  applyAccentColorToEmbed,
  applyAccentColorToPayload,
  wrapInteractionForLang,
  localizeCommand,
};
