const VALID_RR_MODES = new Set(["normal", "unique", "verify", "temp"]);
const VALID_AUTOMOD_ACTIONS = new Set(["delete", "warn", "mute", "kick"]);
const VALID_CARD_LAYOUTS = new Set(["classic", "text", "left", "right"]);
const VALID_AVATAR_SHAPES = new Set(["circle", "square"]);
const VALID_CARD_POSITIONS = new Set(["auto", "attachment", "embed"]);

const DEFAULT_WELCOME_EMBED = {
  enabled: false,
  color: "#ff383d",
  authorName: "",
  title: "",
  description: "",
  thumbnail: "",
  image: "",
  footer: "",
  timestamp: false,
  fields: [],
};

const DEFAULT_WELCOME_CARD = {
  enabled: false,
  layout: "classic",
  avatarShape: "circle",
  font: "Plus Jakarta Sans",
  bgImage: "",
  bgPreset: "obsidian",
  bgColor: "#1b1e25",
  overlayColor: "#000000",
  overlayOpacity: 25,
  title: "WELCOME",
  subtitle: "",
  titleColor: "#ffffff",
  usernameColor: "#f3f4f6",
  subtitleColor: "#b5bac1",
  ringColor: "#ffffff",
  position: "auto",
};

const VALID_CMD_MATCH_TYPES = new Set(["exact", "startswith", "contains", "regex"]);

module.exports = {
  VALID_RR_MODES,
  VALID_AUTOMOD_ACTIONS,
  VALID_CARD_LAYOUTS,
  VALID_AVATAR_SHAPES,
  VALID_CARD_POSITIONS,
  DEFAULT_WELCOME_EMBED,
  DEFAULT_WELCOME_CARD,
  VALID_CMD_MATCH_TYPES,
};
