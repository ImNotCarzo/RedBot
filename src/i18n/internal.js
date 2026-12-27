const { STRINGS } = require("./strings");
const { EXACT_ES_TO_EN, LANG_NAME_ES_TO_EN } = require("./exact");
const { PATTERN_ES_TO_EN, translateText, lookupExactEn, translateSingleLine } = require("./patterns");
const {
  COMMAND_DESCRIPTION_ES_TO_EN,
  CHOICE_NAME_ES_TO_EN,
  CONTEXT_MENU_NAME_ES_TO_EN,
  localizeCommandNode,
} = require("./commands");

module.exports = {
  STRINGS,
  EXACT_ES_TO_EN,
  PATTERN_ES_TO_EN,
  COMMAND_DESCRIPTION_ES_TO_EN,
  CHOICE_NAME_ES_TO_EN,
  CONTEXT_MENU_NAME_ES_TO_EN,
  LANG_NAME_ES_TO_EN,
  translateText,
  lookupExactEn,
  translateSingleLine,
  localizeCommandNode,
};
