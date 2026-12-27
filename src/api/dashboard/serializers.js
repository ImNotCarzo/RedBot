const { RED } = require("../../config");
const {
  VALID_CARD_LAYOUTS,
  VALID_AVATAR_SHAPES,
  VALID_CARD_POSITIONS,
  DEFAULT_WELCOME_EMBED,
  DEFAULT_WELCOME_CARD,
} = require("./constants");

function sanitizeHexColor(raw, fallback) {
  const s = String(raw ?? "").trim();
  return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : fallback;
}

function serializeWelcomeEmbed(raw) {
  const e = raw && typeof raw === "object" ? raw : {};
  const fields = Array.isArray(e.fields)
    ? e.fields.slice(0, 6).map((f) => ({
        name: String(f?.name ?? "").slice(0, 256),
        value: String(f?.value ?? "").slice(0, 1024),
        inline: Boolean(f?.inline),
      }))
    : [];
  return {
    enabled: Boolean(e.enabled),
    color: sanitizeHexColor(e.color, DEFAULT_WELCOME_EMBED.color),
    authorName: String(e.authorName ?? "").slice(0, 256),
    title: String(e.title ?? "").slice(0, 256),
    description: String(e.description ?? "").slice(0, 4000),
    thumbnail: String(e.thumbnail ?? "").slice(0, 500),
    image: String(e.image ?? "").slice(0, 500),
    footer: String(e.footer ?? "").slice(0, 2048),
    timestamp: Boolean(e.timestamp),
    fields,
  };
}

function serializeWelcomeCard(raw, isWelcome = true) {
  const c = raw && typeof raw === "object" ? raw : {};
  return {
    enabled: Boolean(c.enabled),
    layout: VALID_CARD_LAYOUTS.has(c.layout) ? c.layout : "classic",
    avatarShape: VALID_AVATAR_SHAPES.has(c.avatarShape) ? c.avatarShape : "circle",
    font:
      String(c.font || DEFAULT_WELCOME_CARD.font)
        .trim()
        .slice(0, 48) || DEFAULT_WELCOME_CARD.font,
    bgImage: String(c.bgImage ?? "").slice(0, 500),
    bgPreset: sanitizeSlug(c.bgPreset || "obsidian", 32) || "obsidian",
    bgColor: sanitizeHexColor(c.bgColor, DEFAULT_WELCOME_CARD.bgColor),
    overlayColor: sanitizeHexColor(c.overlayColor, DEFAULT_WELCOME_CARD.overlayColor),
    overlayOpacity: Number.isFinite(Number(c.overlayOpacity))
      ? Math.max(0, Math.min(90, Math.round(Number(c.overlayOpacity))))
      : 25,
    title: String(c.title ?? (isWelcome ? "WELCOME" : "GOODBYE")).slice(0, 40),
    subtitle: String(c.subtitle ?? "").slice(0, 100),
    titleColor: sanitizeHexColor(c.titleColor, DEFAULT_WELCOME_CARD.titleColor),
    usernameColor: sanitizeHexColor(c.usernameColor, DEFAULT_WELCOME_CARD.usernameColor),
    subtitleColor: sanitizeHexColor(c.subtitleColor, DEFAULT_WELCOME_CARD.subtitleColor),
    ringColor: sanitizeHexColor(c.ringColor, DEFAULT_WELCOME_CARD.ringColor),
    position: VALID_CARD_POSITIONS.has(c.position) ? c.position : "auto",
  };
}

function serializeGreetingBlock(cfg, isWelcome = true) {
  const raw = cfg && typeof cfg === "object" ? cfg : {};
  const base = {
    enabled: Boolean(raw.enabled),
    channelId: raw.channelId ?? null,
    message:
      raw.message ||
      (isWelcome
        ? "¡Bienvenido {user} a **{server}**! Contigo somos {memberCount}."
        : "**{user.tag}** ha salido de **{server}**."),
    templateName: raw.templateName ?? null,
    embed: serializeWelcomeEmbed(raw.embed),
    card: serializeWelcomeCard(raw.card, isWelcome),
  };
  if (isWelcome) {
    base.dmEnabled = Boolean(raw.dmEnabled);
    base.dmMessage = raw.dmMessage || "";
  }
  return base;
}

function parseGreetingEmbedPatch(raw, prefix) {
  if (!raw || typeof raw !== "object") return { ok: true, patch: {} };
  const thumb = String(raw.thumbnail ?? "")
    .trim()
    .slice(0, 500);
  const img = String(raw.image ?? "")
    .trim()
    .slice(0, 500);
  if (!isValidTemplateMediaUrl(thumb) || !isValidTemplateMediaUrl(img)) {
    return { ok: false, error: "Image and thumbnail URLs must start with http:// or https://." };
  }
  const fields = Array.isArray(raw.fields)
    ? raw.fields
        .slice(0, 6)
        .filter((f) => f && (String(f.name ?? "").trim() || String(f.value ?? "").trim()))
        .map((f) => ({
          name:
            String(f.name ?? "")
              .trim()
              .slice(0, 256) || "\u200b",
          value:
            String(f.value ?? "")
              .trim()
              .slice(0, 1024) || "\u200b",
          inline: Boolean(f.inline),
        }))
    : [];
  return {
    ok: true,
    patch: {
      [`${prefix}.embed`]: {
        enabled: Boolean(raw.enabled),
        color: sanitizeHexColor(raw.color, DEFAULT_WELCOME_EMBED.color),
        authorName: String(raw.authorName ?? "")
          .trim()
          .slice(0, 256),
        title: String(raw.title ?? "")
          .trim()
          .slice(0, 256),
        description: String(raw.description ?? "")
          .trim()
          .slice(0, 4000),
        thumbnail: thumb,
        image: img,
        footer: String(raw.footer ?? "")
          .trim()
          .slice(0, 2048),
        timestamp: Boolean(raw.timestamp),
        fields,
      },
    },
  };
}

function parseGreetingCardPatch(raw, prefix, isWelcome) {
  if (!raw || typeof raw !== "object") return { ok: true, patch: {} };
  const bgImage = String(raw.bgImage ?? "")
    .trim()
    .slice(0, 500);
  if (bgImage && !isValidTemplateMediaUrl(bgImage)) {
    return { ok: false, error: "Image and thumbnail URLs must start with http:// or https://." };
  }
  const serialized = serializeWelcomeCard({ ...raw, bgImage }, isWelcome);
  return {
    ok: true,
    patch: { [`${prefix}.card`]: serialized },
  };
}

function isValidTemplateMediaUrl(raw) {
  if (!raw) return true;
  if (/^\{[^}]+\}$/.test(raw)) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function sanitizeSlug(raw, maxLen = 32) {
  return String(raw ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen);
}

function serializePanel(doc) {
  return {
    panelId: doc.panelId,
    channelId: doc.channelId ?? null,
    messageId: doc.messageId ?? null,
    title: doc.title || "Roles",
    description: doc.description || "",
    color: doc.color || null,
    displayType: doc.displayType === "select" ? "select" : "buttons",
    mode: doc.mode || "normal",
    durationMs: doc.durationMs ?? null,
    entries: Array.isArray(doc.entries)
      ? doc.entries.map((e) => ({
          key: e.key,
          emoji: e.emoji || null,
          label: e.label || "",
          roleId: e.roleId,
        }))
      : [],
  };
}

function serializeTemplate(doc) {
  return {
    name: doc.name,
    title: doc.title || "",
    description: doc.description || "",
    color: doc.color || RED,
    image: doc.image || "",
    thumbnail: doc.thumbnail || "",
    footer: doc.footer || "",
    authorName: doc.authorName || "",
  };
}

function serializeCustomCommand(doc) {
  return {
    trigger: doc.trigger,
    matchType: doc.matchType || "exact",
    response: doc.response || "",
    templateName: doc.templateName ?? null,
    grantRoleAllowed: Boolean(doc.grantRoleAllowed),
  };
}

function serializeSocialFeed(doc) {
  return {
    id: String(doc._id),
    platform: doc.platform,
    account: doc.account,
    channelId: doc.channelId,
    mentionRoleId: doc.mentionRoleId || null,
    customMessage: doc.customMessage || "",
    isLive: Boolean(doc.isLive),
    lastItemId: doc.lastItemId ?? null,
  };
}

function serializeAutoTimer(doc) {
  return {
    timerId: doc.timerId,
    channelId: doc.channelId,
    intervalMs: doc.intervalMs,
    nextRunAt: doc.nextRunAt ? new Date(doc.nextRunAt).toISOString() : null,
    message: doc.message || "",
    templateName: doc.templateName ?? null,
    enabled: Boolean(doc.enabled),
  };
}

function serializeStickyMessage(doc) {
  return {
    channelId: doc.channelId,
    content: doc.content || "",
    templateName: doc.templateName ?? null,
    lastMessageId: doc.lastMessageId ?? null,
    enabled: Boolean(doc.enabled),
  };
}

module.exports = {
  sanitizeHexColor,
  serializeWelcomeEmbed,
  serializeWelcomeCard,
  serializeGreetingBlock,
  parseGreetingEmbedPatch,
  parseGreetingCardPatch,
  isValidTemplateMediaUrl,
  sanitizeSlug,
  serializePanel,
  serializeTemplate,
  serializeCustomCommand,
  serializeSocialFeed,
  serializeAutoTimer,
  serializeStickyMessage,
};
