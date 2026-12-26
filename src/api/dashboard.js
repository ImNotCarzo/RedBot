const mongoose = require("mongoose");
const { ChannelType, PermissionFlagsBits, Routes } = require("discord.js");
const {
  MAX_CUSTOM_COMMANDS,
  MAX_EMBED_TEMPLATES,
  MAX_TIMERS,
  invalidateCustomCommandsCache,
  isSafeRegexPattern,
} = require("../automation");
const { invalidateStickyCache } = require("../channelsExtra");
const { sendWelcomeOrGoodbye } = require("../community");
const { RED } = require("../config");
const {
  AutoTimer,
  CustomCommand,
  EmbedTemplate,
  GuildConfig,
  JoinRole,
  ReactionRolePanel,
  SocialFeed,
  StickyMessage,
  Ticket,
} = require("../database");
const { PLATFORM_LIMITS, dispatchFeedNotification, fetchLatestForFeed } = require("../feeds");
const {
  DEFAULT_PREFIX,
  clearLogChannel,
  getBotColor,
  getBotColorInt,
  getGuildConfigCached,
  getLang,
  getLogChannelId,
  invalidateGuildConfigCache,
  logAction,
  normalizeBotColor,
  setAiContext,
  setBotColor,
  setLang,
  setLogChannel,
  setPrefix,
  setWarnPolicy,
} = require("../guild");
const { runWithGuildContext } = require("../i18n");
const { AUTOMOD_DEFAULTS, updateAutomodConfig } = require("../moderationExtra");
const {
  MAX_PANELS_PER_GUILD,
  MAX_ROLES_PER_GUILD,
  publishReactionRolePanel,
} = require("../reactionRoles");
const { isObfuscatedChannel } = require("../runtime");
const { fetchPublic, readBodyLimited } = require("../security");
const {
  MAX_IMAGE_SIZE_BYTES,
  VALID_IMAGE_TYPES,
  canBotManageRole,
  fetchBotMember,
  isValidMenuEmoji,
} = require("../shared/utils");
const { renderEmbedTemplate, runTagScript, safeParseColor } = require("../tagscript");
const { state } = require("./context");
const { isAuthorized, json, readJsonBody } = require("./http");
const { checkGuildAdminAccess, getRequestSession } = require("./session");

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
    font: String(c.font || DEFAULT_WELCOME_CARD.font).trim().slice(0, 48) || DEFAULT_WELCOME_CARD.font,
    bgImage: String(c.bgImage ?? "").slice(0, 500),
    bgPreset: sanitizeSlug(c.bgPreset || "obsidian", 32) || "obsidian",
    bgColor: sanitizeHexColor(c.bgColor, DEFAULT_WELCOME_CARD.bgColor),
    overlayColor: sanitizeHexColor(c.overlayColor, DEFAULT_WELCOME_CARD.overlayColor),
    overlayOpacity: Number.isFinite(Number(c.overlayOpacity)) ? Math.max(0, Math.min(90, Math.round(Number(c.overlayOpacity)))) : 25,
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
    message: raw.message || (isWelcome ? "¡Bienvenido {user} a **{server}**! Contigo somos {memberCount}." : "**{user.tag}** ha salido de **{server}**."),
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
  const thumb = String(raw.thumbnail ?? "").trim().slice(0, 500);
  const img = String(raw.image ?? "").trim().slice(0, 500);
  if (!isValidTemplateMediaUrl(thumb) || !isValidTemplateMediaUrl(img)) {
    return { ok: false, error: "Image and thumbnail URLs must start with http:// or https://." };
  }
  const fields = Array.isArray(raw.fields)
    ? raw.fields
        .slice(0, 6)
        .filter((f) => f && (String(f.name ?? "").trim() || String(f.value ?? "").trim()))
        .map((f) => ({
          name: String(f.name ?? "").trim().slice(0, 256) || "\u200b",
          value: String(f.value ?? "").trim().slice(0, 1024) || "\u200b",
          inline: Boolean(f.inline),
        }))
    : [];
  return {
    ok: true,
    patch: {
      [`${prefix}.embed`]: {
        enabled: Boolean(raw.enabled),
        color: sanitizeHexColor(raw.color, DEFAULT_WELCOME_EMBED.color),
        authorName: String(raw.authorName ?? "").trim().slice(0, 256),
        title: String(raw.title ?? "").trim().slice(0, 256),
        description: String(raw.description ?? "").trim().slice(0, 4000),
        thumbnail: thumb,
        image: img,
        footer: String(raw.footer ?? "").trim().slice(0, 2048),
        timestamp: Boolean(raw.timestamp),
        fields,
      },
    },
  };
}

function parseGreetingCardPatch(raw, prefix, isWelcome) {
  if (!raw || typeof raw !== "object") return { ok: true, patch: {} };
  const bgImage = String(raw.bgImage ?? "").trim().slice(0, 500);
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

async function authorizeGuildRequest(req, res, guildId, guild, preloadedSession) {
  const session = preloadedSession !== undefined ? preloadedSession : getRequestSession(req);
  const hasApiKey = Boolean(state.apiConfig?.API_KEY) && isAuthorized(req);
  const isWrite = req.method === "PUT" || req.method === "POST";

  if (session) {
    const perm = await checkGuildAdminAccess(session, guildId, guild, { force: isWrite });
    if (!perm.ok) {
      json(res, 503, { error: "No se pudieron verificar los permisos del servidor en Discord." }, { noStore: true });
      return null;
    }
    if (!perm.allowed) {
      json(res, 403, { error: "No tienes permisos de administración (ManageGuild) en este servidor." });
      return null;
    }
  } else if (!hasApiKey) {
    json(res, 401, { error: "Unauthorized" });
    return null;
  }

  if (!guild) {
    json(res, 404, { error: "Guild not found" });
    return null;
  }
  return { session, hasApiKey };
}

async function validateDashboardRole(guild, session, roleId, { allowNull = true } = {}) {
  if (roleId === null || roleId === undefined || roleId === "") {
    return allowNull ? { ok: true, role: null } : { ok: false, error: "Invalid role." };
  }
  const role = guild.roles?.cache?.get(String(roleId)) ?? null;
  if (!role || role.id === guild.id || role.managed) {
    return { ok: false, error: "Invalid or managed role." };
  }

  const me = await fetchBotMember(guild);
  if (me && !canBotManageRole(me, role)) {
    return { ok: false, error: "That role is equal to or higher than RedBot's highest role." };
  }

  const actorId = session?.uid ? String(session.uid) : null;
  if (actorId && actorId !== String(guild.ownerId)) {
    const member = guild.members?.cache?.get(actorId)
      ?? (typeof guild.members?.fetch === "function" ? await guild.members.fetch(actorId).catch(() => null) : null);
    const highestPos = member?.roles?.highest?.position ?? -1;
    if (!member || role.position >= highestPos) {
      return { ok: false, error: "You cannot configure a role equal to or higher than your highest role." };
    }
  }

  return { ok: true, role };
}

async function getTextChannel(guild, rawChannelId) {
  const id = String(rawChannelId ?? "").trim();
  if (!id) return null;
  const ch = guild.channels?.cache?.get(id)
    ?? (typeof guild.channels?.fetch === "function" ? await guild.channels.fetch(id).catch(() => null) : null);
  if (!ch || isObfuscatedChannel(ch) || !ch.isTextBased?.() || ch.type === ChannelType.GuildCategory) {
    return null;
  }
  return ch;
}

async function parseJsonOrReply(req, res) {
  try {
    return await readJsonBody(req);
  } catch (err) {
    json(res, err?.statusCode || 400, { error: err?.message || "Invalid JSON" });
    return null;
  }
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

function buildCustomBotState(me, guild, { bio = null, botColor = null } = {}) {
  return {
    nickname: me?.nickname ?? null,
    bio: bio ?? null,
    avatarUrl: me?.avatarURL?.({ size: 512, extension: "png" }) ?? null,
    displayAvatarUrl: me?.displayAvatarURL?.({ size: 512, extension: "png" }) ?? guild?.client?.user?.displayAvatarURL?.({ size: 512, extension: "png" }) ?? null,
    hasCustomAvatar: Boolean(me?.avatar),
    bannerUrl: me?.bannerURL?.({ size: 1024, extension: "png" }) ?? null,
    displayBannerUrl: me?.displayBannerURL?.({ size: 1024, extension: "png" }) ?? null,
    hasCustomBanner: Boolean(me?.banner),
    botColor: botColor || null,
    canChangeNickname: Boolean(me?.permissions?.has?.(PermissionFlagsBits.ChangeNickname)),
  };
}

async function fetchBotBio(guild) {
  if (typeof guild?.client?.rest?.get !== "function") return null;
  try {
    const raw = await guild.client.rest.get(Routes.guildMember(guild.id, "@me"));
    return typeof raw?.bio === "string" ? raw.bio : null;
  } catch {
    return null;
  }
}

async function handleGetSnapshot(res, guild) {
  const guildId = guild.id;
  const dbReady = mongoose.connection.readyState === 1;

  const [
    cfgDoc,
    logChannelId,
    joinRoleDoc,
    reactionPanels,
    embedTemplates,
    openTickets,
    closedTickets,
    customCommands,
    socialFeeds,
    autoTimers,
    stickyMessages,
    botBio,
  ] = await Promise.all([
    dbReady ? getGuildConfigCached(guildId).catch(() => ({})) : Promise.resolve({}),
    dbReady ? getLogChannelId(guildId).catch(() => null) : Promise.resolve(null),
    dbReady ? JoinRole.findOne({ guildId }).lean().catch(() => null) : Promise.resolve(null),
    dbReady ? ReactionRolePanel.find({ guildId }).sort({ createdAt: 1 }).lean().catch(() => []) : Promise.resolve([]),
    dbReady ? EmbedTemplate.find({ guildId }).sort({ name: 1 }).lean().catch(() => []) : Promise.resolve([]),
    dbReady ? Ticket.countDocuments({ guildId, status: "open" }).catch(() => 0) : Promise.resolve(0),
    dbReady ? Ticket.countDocuments({ guildId, status: "closed" }).catch(() => 0) : Promise.resolve(0),
    dbReady ? CustomCommand.find({ guildId }).sort({ trigger: 1 }).lean().catch(() => []) : Promise.resolve([]),
    dbReady ? SocialFeed.find({ guildId }).sort({ platform: 1, account: 1 }).lean().catch(() => []) : Promise.resolve([]),
    dbReady ? AutoTimer.find({ guildId }).sort({ createdAt: 1 }).lean().catch(() => []) : Promise.resolve([]),
    dbReady ? StickyMessage.find({ guildId }).sort({ createdAt: 1 }).lean().catch(() => []) : Promise.resolve([]),
    fetchBotBio(guild),
  ]);

  const allChannels = [...(guild.channels?.cache?.values?.() ?? [])].filter((c) => !isObfuscatedChannel(c));
  const categories = allChannels
    .filter((c) => c.type === ChannelType.GuildCategory)
    .map((c) => ({ id: c.id, name: c.name }));
  const textChannels = allChannels
    .filter((c) => c.isTextBased?.() && c.type !== ChannelType.GuildCategory)
    .map((c) => ({ id: c.id, name: c.name, parentId: c.parentId ?? null }));

  const me = await fetchBotMember(guild);
  const botHighestPos = me?.roles?.highest?.position ?? 0;
  const roles = [...(guild.roles?.cache?.values?.() ?? [])]
    .filter((r) => r.id !== guild.id && !r.managed)
    .sort((a, b) => (b.position ?? 0) - (a.position ?? 0))
    .map((r) => ({
      id: r.id,
      name: r.name,
      color: r.hexColor && r.hexColor !== "#000000" ? r.hexColor : "#99aab5",
      position: r.position ?? 0,
      manageable: botHighestPos > 0 ? r.position < botHighestPos : true,
    }));

  const emojis = [...(guild.emojis?.cache?.values?.() ?? [])]
    .slice(0, 100)
    .map((e) => ({
      id: e.id,
      name: e.name,
      animated: Boolean(e.animated),
      identifier: `<${e.animated ? "a" : ""}:${e.name}:${e.id}>`,
      url: e.imageURL?.({ size: 64 }) ?? `https://cdn.discordapp.com/emojis/${e.id}.${e.animated ? "gif" : "png"}?size=64`,
    }));

  return json(
    res,
    200,
    {
      guild: { id: guild.id, name: guild.name, icon: guild.iconURL?.({ size: 256 }) ?? null },
      channels: { categories, text: textChannels },
      roles,
      emojis,
      general: {
        prefix: cfgDoc?.prefix || DEFAULT_PREFIX,
        lang: cfgDoc?.lang === "en" ? "en" : "es",
        botColor: cfgDoc?.botColor || null,
        logChannelId: logChannelId ?? null,
        dramaChannelId: cfgDoc?.dramaChannelId ?? null,
        warnThreshold: Number.isFinite(cfgDoc?.warnThreshold) ? cfgDoc.warnThreshold : 0,
        warnMuteMs: Number.isFinite(cfgDoc?.warnMuteMs) && cfgDoc.warnMuteMs > 0 ? cfgDoc.warnMuteMs : 10 * 60_000,
        aiContext: typeof cfgDoc?.aiContext === "string" ? cfgDoc.aiContext : "",
        voiceAutoStatus: Boolean(cfgDoc?.voiceAutoStatus),
      },
      customBot: buildCustomBotState(me, guild, { bio: botBio, botColor: cfgDoc?.botColor || null }),
      joinRole: joinRoleDoc
        ? { roleId: joinRoleDoc.roleId, ignoreBots: Boolean(joinRoleDoc.ignoreBots) }
        : { roleId: null, ignoreBots: false },
      welcomeConfig: serializeGreetingBlock(cfgDoc?.welcomeConfig, true),
      goodbyeConfig: serializeGreetingBlock(cfgDoc?.goodbyeConfig, false),
      birthdayConfig: {
        enabled: Boolean(cfgDoc?.birthdayConfig?.enabled),
        channelId: cfgDoc?.birthdayConfig?.channelId ?? null,
        roleId: cfgDoc?.birthdayConfig?.roleId ?? null,
        message: cfgDoc?.birthdayConfig?.message || "🎂 ¡Feliz cumpleaños {user}! Que tengas un gran día en **{server}**.",
      },
      automodConfig: { ...AUTOMOD_DEFAULTS, ...(cfgDoc?.automodConfig || {}) },
      ticketConfig: {
        enabled: Boolean(cfgDoc?.ticketConfig?.enabled),
        formEnabled: Boolean(cfgDoc?.ticketConfig?.formEnabled),
        formQuestions: Array.isArray(cfgDoc?.ticketConfig?.formQuestions) ? cfgDoc.ticketConfig.formQuestions : [],
        categoriesCount: Array.isArray(cfgDoc?.ticketConfig?.categories) ? cfgDoc.ticketConfig.categories.length : 0,
      },
      ticketStats: { open: openTickets, closed: closedTickets },
      reactionPanels: reactionPanels.map(serializePanel),
      embedTemplates: embedTemplates.map(serializeTemplate),
      customCommands: customCommands.map(serializeCustomCommand),
      socialFeeds: socialFeeds.map(serializeSocialFeed),
      autoTimers: autoTimers.map(serializeAutoTimer),
      stickyMessages: stickyMessages.map(serializeStickyMessage),
      limits: {
        maxPanels: MAX_PANELS_PER_GUILD,
        maxRoles: MAX_ROLES_PER_GUILD,
        maxTemplates: MAX_EMBED_TEMPLATES,
        maxCustomCommands: MAX_CUSTOM_COMMANDS,
        maxTimers: MAX_TIMERS,
        socialLimits: PLATFORM_LIMITS,
      },
    },
    { noStore: true }
  );
}

async function handlePutGeneral(req, res, guild) {
  if (mongoose.connection.readyState !== 1) {
    return json(res, 503, { error: "Database unavailable" });
  }
  const body = await parseJsonOrReply(req, res);
  if (!body) return;

  const guildId = guild.id;

  if (body.prefix !== undefined) {
    const cleanPrefix = String(body.prefix ?? "").trim();
    if (!cleanPrefix || cleanPrefix.length > 3 || /\s/.test(cleanPrefix)) {
      return json(res, 400, { error: "Invalid prefix (1-3 non-space characters)." });
    }
    await setPrefix(guildId, cleanPrefix);
  }

  if (body.lang !== undefined) {
    if (body.lang !== "es" && body.lang !== "en") {
      return json(res, 400, { error: "Invalid language." });
    }
    await setLang(guildId, body.lang, { source: "manual" });
  }

  if (body.botColor !== undefined) {
    const parsedColor = normalizeBotColor(body.botColor);
    if (!parsedColor.ok) {
      return json(res, 400, { error: "Invalid botColor (use #RRGGBB hex or null)." });
    }
    await setBotColor(guildId, parsedColor.hex);
  }

  if (body.logChannelId !== undefined) {
    if (body.logChannelId === null || body.logChannelId === "") {
      await clearLogChannel(guildId);
    } else {
      const ch = await getTextChannel(guild, body.logChannelId);
      if (!ch) return json(res, 400, { error: "Invalid logChannelId" });
      await setLogChannel(guildId, ch.id);
    }
  }

  const patch = {};
  if (body.dramaChannelId !== undefined) {
    if (body.dramaChannelId === null || body.dramaChannelId === "") {
      patch.dramaChannelId = null;
    } else {
      const ch = await getTextChannel(guild, body.dramaChannelId);
      if (!ch) return json(res, 400, { error: "Invalid dramaChannelId" });
      patch.dramaChannelId = ch.id;
    }
  }
  if (typeof body.voiceAutoStatus === "boolean") {
    patch.voiceAutoStatus = body.voiceAutoStatus;
  }
  if (Object.keys(patch).length) {
    await GuildConfig.findOneAndUpdate(
      { guildId },
      { $set: patch },
      { upsert: true, returnDocument: "after" }
    );
    invalidateGuildConfigCache(guildId);
  }

  if (body.warnThreshold !== undefined || body.warnMuteMs !== undefined) {
    await setWarnPolicy(guildId, {
      warnThreshold: body.warnThreshold ?? 0,
      warnMuteMs: body.warnMuteMs ?? 10 * 60_000,
    });
  }

  if (body.aiContext !== undefined) {
    await setAiContext(guildId, String(body.aiContext ?? "").slice(0, 1000));
  }

  const updated = await getGuildConfigCached(guildId);
  const currentLogChannelId = await getLogChannelId(guildId);
  return json(
    res,
    200,
    {
      ok: true,
      general: {
        prefix: updated?.prefix || DEFAULT_PREFIX,
        lang: updated?.lang === "en" ? "en" : "es",
        botColor: updated?.botColor || null,
        logChannelId: currentLogChannelId ?? null,
        dramaChannelId: updated?.dramaChannelId ?? null,
        warnThreshold: Number.isFinite(updated?.warnThreshold) ? updated.warnThreshold : 0,
        warnMuteMs: Number.isFinite(updated?.warnMuteMs) && updated.warnMuteMs > 0 ? updated.warnMuteMs : 10 * 60_000,
        aiContext: typeof updated?.aiContext === "string" ? updated.aiContext : "",
        voiceAutoStatus: Boolean(updated?.voiceAutoStatus),
      },
    },
    { noStore: true }
  );
}

async function handlePutWelcomes(req, res, guild, session) {
  if (mongoose.connection.readyState !== 1) {
    return json(res, 503, { error: "Database unavailable" });
  }
  const body = await parseJsonOrReply(req, res);
  if (!body) return;

  const guildId = guild.id;
  const setObj = {};

  if (body.welcome && typeof body.welcome === "object") {
    const w = body.welcome;
    if (typeof w.enabled === "boolean") setObj["welcomeConfig.enabled"] = w.enabled;
    if (w.channelId !== undefined) {
      if (!w.channelId) setObj["welcomeConfig.channelId"] = null;
      else {
        const ch = await getTextChannel(guild, w.channelId);
        if (!ch) return json(res, 400, { error: "Invalid welcome channelId" });
        setObj["welcomeConfig.channelId"] = ch.id;
      }
    }
    if (typeof w.message === "string") setObj["welcomeConfig.message"] = w.message.trim().slice(0, 2000);
    if (w.templateName !== undefined) {
      setObj["welcomeConfig.templateName"] = w.templateName ? sanitizeSlug(w.templateName, 64) || null : null;
    }
    if (typeof w.dmEnabled === "boolean") setObj["welcomeConfig.dmEnabled"] = w.dmEnabled;
    if (typeof w.dmMessage === "string") setObj["welcomeConfig.dmMessage"] = w.dmMessage.trim().slice(0, 2000);
    if (w.embed !== undefined) {
      const embPatch = parseGreetingEmbedPatch(w.embed, "welcomeConfig");
      if (!embPatch.ok) return json(res, 400, { error: embPatch.error });
      Object.assign(setObj, embPatch.patch);
    }
    if (w.card !== undefined) {
      const cardPatch = parseGreetingCardPatch(w.card, "welcomeConfig", true);
      if (!cardPatch.ok) return json(res, 400, { error: cardPatch.error });
      Object.assign(setObj, cardPatch.patch);
    }
  }

  if (body.goodbye && typeof body.goodbye === "object") {
    const g = body.goodbye;
    if (typeof g.enabled === "boolean") setObj["goodbyeConfig.enabled"] = g.enabled;
    if (g.channelId !== undefined) {
      if (!g.channelId) setObj["goodbyeConfig.channelId"] = null;
      else {
        const ch = await getTextChannel(guild, g.channelId);
        if (!ch) return json(res, 400, { error: "Invalid goodbye channelId" });
        setObj["goodbyeConfig.channelId"] = ch.id;
      }
    }
    if (typeof g.message === "string") setObj["goodbyeConfig.message"] = g.message.trim().slice(0, 2000);
    if (g.templateName !== undefined) {
      setObj["goodbyeConfig.templateName"] = g.templateName ? sanitizeSlug(g.templateName, 64) || null : null;
    }
    if (g.embed !== undefined) {
      const embPatch = parseGreetingEmbedPatch(g.embed, "goodbyeConfig");
      if (!embPatch.ok) return json(res, 400, { error: embPatch.error });
      Object.assign(setObj, embPatch.patch);
    }
    if (g.card !== undefined) {
      const cardPatch = parseGreetingCardPatch(g.card, "goodbyeConfig", false);
      if (!cardPatch.ok) return json(res, 400, { error: cardPatch.error });
      Object.assign(setObj, cardPatch.patch);
    }
  }

  if (body.birthday && typeof body.birthday === "object") {
    const b = body.birthday;
    if (typeof b.enabled === "boolean") setObj["birthdayConfig.enabled"] = b.enabled;
    if (b.channelId !== undefined) {
      if (!b.channelId) setObj["birthdayConfig.channelId"] = null;
      else {
        const ch = await getTextChannel(guild, b.channelId);
        if (!ch) return json(res, 400, { error: "Invalid birthday channelId" });
        setObj["birthdayConfig.channelId"] = ch.id;
      }
    }
    if (b.roleId !== undefined) {
      const check = await validateDashboardRole(guild, session, b.roleId, { allowNull: true });
      if (!check.ok) return json(res, 400, { error: check.error });
      setObj["birthdayConfig.roleId"] = check.role ? check.role.id : null;
    }
    if (typeof b.message === "string" && b.message.trim()) {
      setObj["birthdayConfig.message"] = b.message.trim().slice(0, 1000);
    }
  }

  let joinRoleResult = null;
  if (body.joinRole && typeof body.joinRole === "object") {
    const jr = body.joinRole;
    if (jr.roleId !== undefined) {
      if (!jr.roleId) {
        await JoinRole.findOneAndDelete({ guildId });
        joinRoleResult = { roleId: null, ignoreBots: false };
      } else {
        const check = await validateDashboardRole(guild, session, jr.roleId, { allowNull: false });
        if (!check.ok) return json(res, 400, { error: check.error });
        const ignoreBots = Boolean(jr.ignoreBots);
        await JoinRole.findOneAndUpdate(
          { guildId },
          { roleId: check.role.id, ignoreBots },
          { upsert: true, returnDocument: "after" }
        );
        joinRoleResult = { roleId: check.role.id, ignoreBots };
      }
    } else if (typeof jr.ignoreBots === "boolean") {
      const updatedJr = await JoinRole.findOneAndUpdate(
        { guildId },
        { $set: { ignoreBots: jr.ignoreBots } },
        { returnDocument: "after" }
      ).lean();
      joinRoleResult = updatedJr ? { roleId: updatedJr.roleId, ignoreBots: Boolean(updatedJr.ignoreBots) } : { roleId: null, ignoreBots: false };
    }
  }

  let doc = null;
  if (Object.keys(setObj).length) {
    doc = await GuildConfig.findOneAndUpdate(
      { guildId },
      { $set: setObj },
      { upsert: true, returnDocument: "after" }
    ).lean();
    invalidateGuildConfigCache(guildId);
  } else {
    doc = await getGuildConfigCached(guildId);
  }

  if (!joinRoleResult) {
    const existingJr = await JoinRole.findOne({ guildId }).lean().catch(() => null);
    joinRoleResult = existingJr ? { roleId: existingJr.roleId, ignoreBots: Boolean(existingJr.ignoreBots) } : { roleId: null, ignoreBots: false };
  }

  return json(
    res,
    200,
    {
      ok: true,
      welcomeConfig: serializeGreetingBlock(doc?.welcomeConfig, true),
      goodbyeConfig: serializeGreetingBlock(doc?.goodbyeConfig, false),
      birthdayConfig: doc?.birthdayConfig ?? {},
      joinRole: joinRoleResult,
    },
    { noStore: true }
  );
}

async function handleTestWelcome(req, res, guild, session) {
  const body = await parseJsonOrReply(req, res);
  if (!body) return;

  const kind = body.kind === "goodbye" ? "goodbye" : "welcome";
  const isWelcome = kind === "welcome";
  const cfgDoc = await getGuildConfigCached(guild.id);
  const savedBlock = isWelcome ? cfgDoc?.welcomeConfig : cfgDoc?.goodbyeConfig;
  const rawCfg = body.config && typeof body.config === "object" ? body.config : savedBlock;
  const serialized = serializeGreetingBlock({ ...(rawCfg || {}), enabled: true, dmEnabled: false }, isWelcome);

  const ch = await getTextChannel(guild, serialized.channelId);
  if (!ch) return json(res, 400, { error: "Invalid channelId" });
  serialized.channelId = ch.id;

  const actorId = session?.uid ? String(session.uid) : null;
  const member =
    (actorId ? (guild.members?.cache?.get(actorId) ?? await guild.members?.fetch?.(actorId).catch(() => null)) : null) ??
    guild.members?.me ??
    (await fetchBotMember(guild));
  if (!member) {
    return json(res, 502, { error: "Could not send embed to that channel (check permissions)." });
  }

  const result = await sendWelcomeOrGoodbye(
    member,
    kind,
    isWelcome ? { inviterId: member.id, total: 1 } : null,
    serialized
  );
  if (!result?.ok) {
    return json(res, 502, { error: "Could not send embed to that channel (check permissions)." });
  }

  return json(res, 200, { ok: true, channelId: result.channelId, hasCard: Boolean(result.hasCard) }, { noStore: true });
}

async function handlePutAutomod(req, res, guild) {
  if (mongoose.connection.readyState !== 1) {
    return json(res, 503, { error: "Database unavailable" });
  }
  const body = await parseJsonOrReply(req, res);
  if (!body) return;

  const patch = {};
  for (const key of ["enabled", "antiSpam", "antiLinks", "antiInvites", "antiCaps", "antiMentions"]) {
    if (typeof body[key] === "boolean") patch[key] = body[key];
  }
  if (body.action !== undefined) {
    if (!VALID_AUTOMOD_ACTIONS.has(body.action)) {
      return json(res, 400, { error: "Invalid AutoMod action." });
    }
    patch.action = body.action;
  }
  if (body.muteMs !== undefined) {
    const ms = Math.floor(Number(body.muteMs));
    if (!Number.isFinite(ms) || ms < 60_000 || ms > 28 * 24 * 60 * 60 * 1000) {
      return json(res, 400, { error: "Invalid muteMs (1m - 28d)." });
    }
    patch.muteMs = ms;
  }
  if (body.customMessage !== undefined) {
    patch.customMessage = String(body.customMessage ?? "").trim().slice(0, 400);
  }
  if (Array.isArray(body.blockedWords)) {
    patch.blockedWords = [...new Set(
      body.blockedWords
        .map((w) => String(w ?? "").trim().toLowerCase().slice(0, 40))
        .filter(Boolean)
    )].slice(0, 100);
  }
  if (Array.isArray(body.ignoredChannels)) {
    const validIds = [];
    for (const rawId of body.ignoredChannels.slice(0, 50)) {
      const ch = guild.channels?.cache?.get(String(rawId));
      if (ch && !isObfuscatedChannel(ch) && !validIds.includes(ch.id)) validIds.push(ch.id);
    }
    patch.ignoredChannels = validIds;
  }
  if (Array.isArray(body.ignoredRoles)) {
    const validRoleIds = [];
    for (const rawId of body.ignoredRoles.slice(0, 50)) {
      const r = guild.roles?.cache?.get(String(rawId));
      if (r && r.id !== guild.id && !validRoleIds.includes(r.id)) validRoleIds.push(r.id);
    }
    patch.ignoredRoles = validRoleIds;
  }

  const updated = await updateAutomodConfig(guild.id, patch);
  if (!updated) return json(res, 503, { error: "Database unavailable" });
  return json(res, 200, { ok: true, automodConfig: updated }, { noStore: true });
}

async function handleReactionRolesRoute(req, res, guild, session, itemId, action) {
  if (mongoose.connection.readyState !== 1) {
    return json(res, 503, { error: "Database unavailable" });
  }
  const guildId = guild.id;

  if (!itemId && req.method === "POST") {
    const body = await parseJsonOrReply(req, res);
    if (!body) return;

    const panelId = sanitizeSlug(body.panelId, 32);
    if (!panelId) return json(res, 400, { error: "Invalid panelId (use letters, numbers, - or _)." });

    const existing = await ReactionRolePanel.findOne({ guildId, panelId }).lean();
    if (!existing) {
      const count = await ReactionRolePanel.countDocuments({ guildId });
      if (count >= MAX_PANELS_PER_GUILD) {
        return json(res, 400, { error: `Panel limit reached (${MAX_PANELS_PER_GUILD}).` });
      }
    }

    const mode = VALID_RR_MODES.has(body.mode) ? body.mode : "normal";
    const displayType = body.displayType === "select" ? "select" : "buttons";
    let color = null;
    if (body.color !== undefined && body.color !== null && String(body.color).trim() !== "") {
      const normalized = sanitizeHexColor(body.color, null);
      if (!normalized) {
        return json(res, 400, { error: "Invalid panel color (use #RRGGBB hex or null)." });
      }
      color = normalized;
    }
    let durationMs = null;
    if (mode === "temp") {
      const parsedMs = Number(body.durationMs) || 3_600_000;
      if (!Number.isFinite(parsedMs) || parsedMs < 60_000 || parsedMs > 28 * 24 * 60 * 60 * 1000) {
        return json(res, 400, { error: "Invalid temporary role duration (1m - 28d)." });
      }
      durationMs = Math.floor(parsedMs);
    }

    let channelId = existing?.channelId || null;
    if (body.channelId !== undefined && body.channelId !== null && body.channelId !== "") {
      const ch = await getTextChannel(guild, body.channelId);
      if (!ch) return json(res, 400, { error: "Invalid channelId" });
      channelId = ch.id;
    } else if (!channelId) {
      const fallbackCh = [...(guild.channels?.cache?.values?.() ?? [])].find(
        (c) => !isObfuscatedChannel(c) && c.isTextBased?.() && c.type !== ChannelType.GuildCategory
      );
      if (!fallbackCh) return json(res, 400, { error: "Invalid channelId" });
      channelId = fallbackCh.id;
    }

    const rawEntries = Array.isArray(body.entries) ? body.entries.slice(0, 25) : [];
    const seenRoleIds = new Set();
    const cleanEntries = [];

    for (let i = 0; i < rawEntries.length; i++) {
      const raw = rawEntries[i];
      if (!raw || typeof raw !== "object") continue;
      const check = await validateDashboardRole(guild, session, raw.roleId, { allowNull: false });
      if (!check.ok) {
        return json(res, 400, { error: check.error });
      }
      if (seenRoleIds.has(check.role.id)) continue;
      seenRoleIds.add(check.role.id);

      const rawEmoji = raw.emoji ? String(raw.emoji).trim() : null;
      if (rawEmoji && !isValidMenuEmoji(rawEmoji)) {
        return json(res, 400, { error: `Invalid emoji: ${rawEmoji}` });
      }

      const rawKey = typeof raw.key === "string" && /^[a-zA-Z0-9_-]{1,40}$/.test(raw.key)
        ? raw.key
        : `r_${Date.now().toString(36)}_${i}`;

      cleanEntries.push({
        key: rawKey,
        emoji: rawEmoji || null,
        label: String(raw.label || check.role.name || "Rol").trim().slice(0, 80),
        roleId: check.role.id,
      });
    }

    const allPanels = await ReactionRolePanel.find({ guildId }).select("panelId entries").lean();
    const otherRolesCount = allPanels
      .filter((p) => p.panelId !== panelId)
      .reduce((acc, p) => acc + (p.entries?.length ?? 0), 0);
    if (otherRolesCount + cleanEntries.length > MAX_ROLES_PER_GUILD) {
      return json(res, 400, { error: `Total guild reaction roles limit (${MAX_ROLES_PER_GUILD}) exceeded.` });
    }

    const panel = await ReactionRolePanel.findOneAndUpdate(
      { guildId, panelId },
      {
        $set: {
          channelId,
          title: String(body.title || `Roles: ${panelId}`).trim().slice(0, 200) || `Roles: ${panelId}`,
          description: String(body.description ?? "").trim().slice(0, 2000),
          color,
          displayType,
          mode,
          durationMs,
          entries: cleanEntries,
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    let published = null;
    if (body.publish === true) {
      if (!panel.entries.length) {
        return json(res, 400, { error: "Add at least one role before publishing." });
      }
      const targetCh = await getTextChannel(guild, body.channelId || panel.channelId);
      if (!targetCh) return json(res, 400, { error: "Invalid channelId" });

      const editMessageId = body.messageId && /^\d{17,22}$/.test(String(body.messageId))
        ? String(body.messageId)
        : null;
      try {
        const [guildLang, accentColor] = await Promise.all([
          getLang(guildId),
          getBotColorInt(guildId),
        ]);
        const resPub = await runWithGuildContext({ lang: guildLang, accentColor }, () =>
          publishReactionRolePanel(panel, targetCh, { editMessageId })
        );
        published = {
          channelId: targetCh.id,
          messageId: resPub.message?.id ?? null,
          strippedEmojis: resPub.strippedEmojis,
          edited: resPub.edited,
        };
      } catch (err) {
        state.log?.warn("Error publicando reaction panel desde dashboard", { guildId, panelId, err: err?.message });
        return json(res, 502, { error: "No pude publicar el panel en ese canal (revisa mis permisos)." });
      }
    }

    return json(res, 200, { ok: true, panel: serializePanel(panel), published }, { noStore: true });
  }

  if (itemId && action === "publish" && req.method === "POST") {
    const panelId = sanitizeSlug(itemId, 32);
    const panel = await ReactionRolePanel.findOne({ guildId, panelId });
    if (!panel) return json(res, 404, { error: "Panel not found" });
    if (!panel.entries?.length) return json(res, 400, { error: "Add at least one role before publishing." });

    const body = await parseJsonOrReply(req, res);
    if (!body) return;

    const targetCh = await getTextChannel(guild, body.channelId || panel.channelId);
    if (!targetCh) return json(res, 400, { error: "Invalid channelId" });
    const editMessageId = body.messageId && /^\d{17,22}$/.test(String(body.messageId))
      ? String(body.messageId)
      : null;

    try {
      const [guildLang, accentColor] = await Promise.all([
        getLang(guildId),
        getBotColorInt(guildId),
      ]);
      const resPub = await runWithGuildContext({ lang: guildLang, accentColor }, () =>
        publishReactionRolePanel(panel, targetCh, { editMessageId })
      );
      return json(
        res,
        200,
        {
          ok: true,
          panel: serializePanel(panel),
          published: {
            channelId: targetCh.id,
            messageId: resPub.message?.id ?? null,
            strippedEmojis: resPub.strippedEmojis,
            edited: resPub.edited,
          },
        },
        { noStore: true }
      );
    } catch (err) {
      state.log?.warn("Error publicando reaction panel desde dashboard", { guildId, panelId, err: err?.message });
      return json(res, 502, { error: "No pude publicar el panel en ese canal (revisa mis permisos)." });
    }
  }

  if (itemId && action === "delete" && req.method === "POST") {
    const panelId = sanitizeSlug(itemId, 32);
    const deleted = await ReactionRolePanel.deleteOne({ guildId, panelId });
    if (!deleted.deletedCount) return json(res, 404, { error: "Panel not found" });
    return json(res, 200, { ok: true, panelId }, { noStore: true });
  }

  return json(res, 405, { error: "Method not allowed" });
}

async function handleEmbedsRoute(req, res, guild, itemId, action) {
  if (mongoose.connection.readyState !== 1) {
    return json(res, 503, { error: "Database unavailable" });
  }
  const guildId = guild.id;

  if (!itemId && req.method === "POST") {
    const body = await parseJsonOrReply(req, res);
    if (!body) return;

    const name = sanitizeSlug(body.name, 64);
    if (!name) return json(res, 400, { error: "Invalid template name." });

    const existing = await EmbedTemplate.findOne({ guildId, name }).lean();
    if (!existing) {
      const count = await EmbedTemplate.countDocuments({ guildId });
      if (count >= MAX_EMBED_TEMPLATES) {
        return json(res, 400, { error: `Template limit reached (${MAX_EMBED_TEMPLATES}).` });
      }
    }

    const image = String(body.image ?? "").trim().slice(0, 500);
    const thumbnail = String(body.thumbnail ?? "").trim().slice(0, 500);
    if (!isValidTemplateMediaUrl(image) || !isValidTemplateMediaUrl(thumbnail)) {
      return json(res, 400, { error: "Image and thumbnail URLs must start with http:// or https://." });
    }

    const title = String(body.title ?? "").trim().slice(0, 256);
    const description = String(body.description ?? "").trim().slice(0, 4000);
    if (!title && !description && !image) {
      return json(res, 400, { error: "Provide at least a title, description, or image." });
    }

    const doc = await EmbedTemplate.findOneAndUpdate(
      { guildId, name },
      {
        $set: {
          title,
          description,
          color: safeParseColor(body.color, RED),
          image,
          thumbnail,
          footer: String(body.footer ?? "").trim().slice(0, 2048),
          authorName: String(body.authorName ?? "").trim().slice(0, 256),
        },
      },
      { upsert: true, returnDocument: "after" }
    ).lean();

    return json(res, 200, { ok: true, template: serializeTemplate(doc) }, { noStore: true });
  }

  if (itemId && action === "send" && req.method === "POST") {
    const name = sanitizeSlug(itemId, 64);
    const doc = await EmbedTemplate.findOne({ guildId, name }).lean();
    if (!doc) return json(res, 404, { error: "Template not found" });

    const body = await parseJsonOrReply(req, res);
    if (!body) return;
    const targetCh = await getTextChannel(guild, body.channelId);
    if (!targetCh) return json(res, 400, { error: "Invalid channelId" });

    try {
      const embed = renderEmbedTemplate(doc, { guild, channel: targetCh });
      const sent = await targetCh.send({ embeds: [embed] });
      return json(res, 200, { ok: true, channelId: targetCh.id, messageId: sent?.id ?? null }, { noStore: true });
    } catch (err) {
      state.log?.warn("Error enviando embed desde dashboard", { guildId, name, err: err?.message });
      return json(res, 502, { error: "Could not send embed to that channel (check permissions)." });
    }
  }

  if (itemId && action === "delete" && req.method === "POST") {
    const name = sanitizeSlug(itemId, 64);
    const deleted = await EmbedTemplate.deleteOne({ guildId, name });
    if (!deleted.deletedCount) return json(res, 404, { error: "Template not found" });
    return json(res, 200, { ok: true, name }, { noStore: true });
  }

  return json(res, 405, { error: "Method not allowed" });
}

async function resolveCustomBotMediaInput(rawValue, label) {
  if (rawValue === undefined) return { provided: false };
  if (rawValue === null || rawValue === "") return { provided: true, value: null };
  const clean = String(rawValue).trim();
  if (!clean) return { provided: true, value: null };

  const dataMatch = clean.match(/^data:(image\/(?:jpeg|png|gif|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (dataMatch) {
    const mime = dataMatch[1].toLowerCase();
    const buf = Buffer.from(dataMatch[2], "base64");
    if (!buf.length || buf.length > MAX_IMAGE_SIZE_BYTES) {
      return { error: `Invalid or oversized image for ${label} (max 8 MB).` };
    }
    return { provided: true, value: `data:${mime};base64,${buf.toString("base64")}` };
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(clean);
  } catch {
    return { error: "Image and thumbnail URLs must start with http:// or https://." };
  }
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    return { error: "Image and thumbnail URLs must start with http:// or https://." };
  }

  const res = await fetchPublic(parsedUrl.toString(), {}, 12_000).catch(() => null);
  if (!res?.ok) {
    await res?.body?.cancel?.().catch(() => {});
    return { error: `Could not download ${label} image.` };
  }
  const ctype = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (ctype && !VALID_IMAGE_TYPES.some((t) => ctype.startsWith(t))) {
    await res.body?.cancel?.().catch(() => {});
    return { error: `Invalid or oversized image for ${label} (max 8 MB).` };
  }
  const body = await readBodyLimited(res, MAX_IMAGE_SIZE_BYTES);
  if (body.tooLarge || !body.buffer?.length) {
    return { error: `Invalid or oversized image for ${label} (max 8 MB).` };
  }
  const mime = ctype || "image/png";
  return { provided: true, value: `data:${mime};base64,${body.buffer.toString("base64")}` };
}

async function applyCustomBotRestPatch(guild, restBody, reason) {
  if (typeof guild.client?.rest?.patch === "function") {
    const raw = await guild.client.rest.patch(Routes.guildMember(guild.id, "@me"), {
      body: restBody,
      reason,
    });
    const updatedMe = await fetchBotMember(guild, { force: true });
    return { updatedMe, bio: raw?.bio ?? undefined };
  }
  const editPayload = { ...restBody };
  for (const key of ["avatar", "banner"]) {
    if (typeof editPayload[key] === "string" && editPayload[key].startsWith("data:")) {
      const idx = editPayload[key].indexOf(",");
      if (idx > 0) editPayload[key] = Buffer.from(editPayload[key].slice(idx + 1), "base64");
    }
  }
  await guild.members.editMe({ ...editPayload, reason });
  const updatedMe = await fetchBotMember(guild, { force: true });
  return { updatedMe, bio: undefined };
}

async function handleCustomBotRoute(req, res, guild, session, itemId) {
  if (mongoose.connection.readyState !== 1) {
    return json(res, 503, { error: "Database unavailable" });
  }
  const guildId = guild.id;

  if (itemId === "reset" && req.method === "POST") {
    const body = await parseJsonOrReply(req, res);
    if (!body) return;
    const rawScopes = Array.isArray(body.scopes) && body.scopes.length
      ? body.scopes
      : ["avatar", "banner", "bio", "nickname", "color"];
    const scopes = new Set(rawScopes.map((s) => String(s).toLowerCase()));
    const restBody = {};
    if (scopes.has("avatar")) restBody.avatar = null;
    if (scopes.has("banner")) restBody.banner = null;
    if (scopes.has("bio")) restBody.bio = null;
    if (scopes.has("nickname") || scopes.has("nick")) restBody.nick = null;

    let updatedMe = await fetchBotMember(guild, { force: true });
    let bio = null;
    if (Object.keys(restBody).length > 0) {
      try {
        const resPatch = await applyCustomBotRestPatch(
          guild,
          restBody,
          `CustomBot reset from web dashboard (${session?.username || session?.uid || "admin"})`
        );
        updatedMe = resPatch.updatedMe;
        bio = resPatch.bio ?? null;
      } catch (err) {
        if (err?.status === 429 || err?.code === 50035 || /rate limit|too fast/i.test(err?.message || "")) {
          return json(res, 429, { error: "Discord rate limit reached. Try again in a few minutes." });
        }
        if (err?.code === 50013) {
          return json(res, 403, { error: "RedBot lacks permissions to update its server profile." });
        }
        return json(res, 502, { error: "Could not update bot profile on Discord." });
      }
    } else {
      bio = await fetchBotBio(guild);
    }

    const finalColor = scopes.has("color")
      ? await setBotColor(guildId, null)
      : await getBotColor(guildId);

    return json(res, 200, { ok: true, customBot: buildCustomBotState(updatedMe, guild, { bio, botColor: finalColor }) }, { noStore: true });
  }

  if (itemId) return json(res, 404, { error: "Not found" });
  if (req.method !== "PUT" && req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  let body;
  try {
    body = await readJsonBody(req, 12 * 1024 * 1024);
  } catch (err) {
    return json(res, err?.statusCode || 400, { error: err?.message || "Invalid JSON" });
  }

  const me = await fetchBotMember(guild, { force: true });
  const restBody = {};

  if (body.nickname !== undefined) {
    const nick = body.nickname === null ? "" : String(body.nickname).trim().slice(0, 32);
    if (nick && !me?.permissions?.has?.(PermissionFlagsBits.ChangeNickname)) {
      return json(res, 403, { error: "RedBot needs the Change Nickname permission to update its server nickname." });
    }
    restBody.nick = nick || null;
  }

  if (body.bio !== undefined) {
    const bio = body.bio === null ? "" : String(body.bio).trim().slice(0, 190);
    restBody.bio = bio || null;
  }

  let parsedColor = null;
  if (body.botColor !== undefined) {
    parsedColor = normalizeBotColor(body.botColor);
    if (!parsedColor.ok) {
      return json(res, 400, { error: "Invalid botColor (use #RRGGBB hex or null)." });
    }
  }

  const [avatarRes, bannerRes] = await Promise.all([
    resolveCustomBotMediaInput(body.avatar, "avatar"),
    resolveCustomBotMediaInput(body.banner, "banner"),
  ]);
  if (avatarRes.error) return json(res, 400, { error: avatarRes.error });
  if (bannerRes.error) return json(res, 400, { error: bannerRes.error });
  if (avatarRes.provided) restBody.avatar = avatarRes.value;
  if (bannerRes.provided) restBody.banner = bannerRes.value;

  let updatedMe = me;
  let resolvedBio;
  if (Object.keys(restBody).length > 0) {
    try {
      const resPatch = await applyCustomBotRestPatch(
        guild,
        restBody,
        `CustomBot updated from web dashboard (${session?.username || session?.uid || "admin"})`
      );
      updatedMe = resPatch.updatedMe;
      resolvedBio = resPatch.bio;
    } catch (err) {
      if (err?.status === 429 || err?.code === 50035 || /rate limit|too fast/i.test(err?.message || "")) {
        return json(res, 429, { error: "Discord rate limit reached. Try again in a few minutes." });
      }
      if (err?.code === 50013) {
        return json(res, 403, { error: "RedBot lacks permissions to update its server profile." });
      }
      return json(res, 502, { error: "Could not update bot profile on Discord." });
    }
  }

  const finalColor = parsedColor
    ? await setBotColor(guildId, parsedColor.hex)
    : await getBotColor(guildId);

  if (resolvedBio === undefined) {
    resolvedBio = body.bio !== undefined ? (restBody.bio ?? null) : await fetchBotBio(guild);
  }

  logAction(guild, {
    title: "CustomBot actualizado desde Dashboard",
    description: `Perfil actualizado por <@${session?.uid || guild.ownerId}>.`,
    color: finalColor || RED,
  }).catch(() => {});

  return json(
    res,
    200,
    { ok: true, customBot: buildCustomBotState(updatedMe, guild, { bio: resolvedBio, botColor: finalColor }) },
    { noStore: true }
  );
}

const VALID_CMD_MATCH_TYPES = new Set(["exact", "startswith", "contains", "regex"]);

async function handleCustomCommandsRoute(req, res, guild, session, itemId, action) {
  if (mongoose.connection.readyState !== 1) {
    return json(res, 503, { error: "Database unavailable" });
  }
  const guildId = guild.id;

  if (itemId === "test" && !action && req.method === "POST") {
    const body = await parseJsonOrReply(req, res);
    if (!body) return;
    const response = String(body.response ?? "").slice(0, 2000);
    const args = Array.isArray(body.args)
      ? body.args.map((a) => String(a ?? "").slice(0, 120)).slice(0, 20)
      : String(body.args ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 20);
    const firstTextCh = [...(guild.channels?.cache?.values?.() ?? [])].find((c) => !isObfuscatedChannel(c) && c.isTextBased?.()) ?? null;
    const actorId = session?.uid ? String(session.uid) : null;
    const member = actorId ? (guild.members?.cache?.get(actorId) ?? null) : null;
    const out = runTagScript(response, {
      user: member?.user ?? (session ? { id: session.uid, username: session.username, globalName: session.globalName } : null),
      member,
      guild,
      channel: firstTextCh,
      args,
    });
    return json(res, 200, { ok: true, text: out.text, actions: out.actions }, { noStore: true });
  }

  if (!itemId && req.method === "POST") {
    const body = await parseJsonOrReply(req, res);
    if (!body) return;
    const trigger = String(body.trigger ?? "").replace(/[\r\n]+/g, " ").trim().toLowerCase().slice(0, 64);
    if (!trigger) return json(res, 400, { error: "Invalid trigger name." });

    const matchType = VALID_CMD_MATCH_TYPES.has(body.matchType) ? body.matchType : "exact";
    if (matchType === "regex" && !isSafeRegexPattern(trigger)) {
      return json(res, 400, { error: "Invalid or unsafe regex pattern." });
    }

    const response = String(body.response ?? "").trim().slice(0, 2000);
    const templateName = body.templateName ? sanitizeSlug(body.templateName, 64) || null : null;
    if (!response && !templateName) {
      return json(res, 400, { error: "Provide a response text or embed template." });
    }

    const previousTrigger = body.previousTrigger
      ? String(body.previousTrigger).replace(/[\r\n]+/g, " ").trim().toLowerCase().slice(0, 64)
      : null;

    const existing = await CustomCommand.findOne({ guildId, trigger }).lean();
    if (!existing && (!previousTrigger || previousTrigger === trigger)) {
      const count = await CustomCommand.countDocuments({ guildId });
      if (count >= MAX_CUSTOM_COMMANDS) {
        return json(res, 400, { error: `Custom command limit reached (${MAX_CUSTOM_COMMANDS}).` });
      }
    }

    const roleTagMatches = [...response.matchAll(/\{(?:addrole|removerole):(\d{17,22})\}/gi)];
    let canRoles = false;
    if (roleTagMatches.length) {
      const actorId = session?.uid ? String(session.uid) : null;
      if (actorId && actorId !== String(guild.ownerId)) {
        const actorMember = guild.members?.cache?.get(actorId)
          ?? (typeof guild.members?.fetch === "function" ? await guild.members.fetch(actorId).catch(() => null) : null);
        if (!actorMember?.permissions?.has?.(PermissionFlagsBits.ManageRoles)) {
          return json(res, 403, { error: "You need Manage Roles permission to configure role actions." });
        }
      }
      for (const [, roleId] of roleTagMatches) {
        const check = await validateDashboardRole(guild, session, roleId, { allowNull: false });
        if (!check.ok) return json(res, 400, { error: check.error });
      }
      canRoles = true;
    } else if (session?.uid) {
      const actorMember = guild.members?.cache?.get(String(session.uid)) ?? null;
      canRoles = Boolean(actorMember?.permissions?.has?.(PermissionFlagsBits.ManageRoles) || String(session.uid) === String(guild.ownerId));
    }

    const doc = await CustomCommand.findOneAndUpdate(
      { guildId, trigger },
      { $set: { matchType, response, templateName, authorId: session?.uid || null, grantRoleAllowed: canRoles } },
      { upsert: true, returnDocument: "after" }
    ).lean();

    if (previousTrigger && previousTrigger !== trigger) {
      await CustomCommand.deleteOne({ guildId, trigger: previousTrigger }).catch(() => {});
    }
    invalidateCustomCommandsCache(guildId);
    return json(res, 200, { ok: true, command: serializeCustomCommand(doc) }, { noStore: true });
  }

  if (itemId && action === "delete" && req.method === "POST") {
    const trigger = String(itemId).trim().toLowerCase().slice(0, 64);
    const deleted = await CustomCommand.deleteOne({ guildId, trigger });
    if (!deleted.deletedCount) return json(res, 404, { error: "Not found" });
    invalidateCustomCommandsCache(guildId);
    return json(res, 200, { ok: true, trigger }, { noStore: true });
  }

  return json(res, 405, { error: "Method not allowed" });
}

function normalizeSocialAccount(platform, raw) {
  const clean = String(raw ?? "").trim().slice(0, 128);
  if (platform === "youtube" && /^UC[\w-]{16,}$/.test(clean)) return clean;
  return clean.toLowerCase();
}

async function handleFeedsRoute(req, res, guild, itemId, action) {
  if (mongoose.connection.readyState !== 1) {
    return json(res, 503, { error: "Database unavailable" });
  }
  const guildId = guild.id;

  if (!itemId && req.method === "POST") {
    const body = await parseJsonOrReply(req, res);
    if (!body) return;
    const platform = String(body.platform ?? "").trim().toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(PLATFORM_LIMITS, platform)) {
      return json(res, 400, { error: "Invalid social platform." });
    }
    const rawAccount = String(body.account ?? "").trim().slice(0, 128);
    const account = normalizeSocialAccount(platform, rawAccount);
    if (!account) return json(res, 400, { error: "Invalid social account." });

    const targetCh = await getTextChannel(guild, body.channelId);
    if (!targetCh) return json(res, 400, { error: "Invalid channelId" });

    let mentionRoleId = null;
    if (body.mentionRoleId !== undefined && body.mentionRoleId !== null && String(body.mentionRoleId).trim() !== "") {
      const role = guild.roles?.cache?.get(String(body.mentionRoleId).trim()) ?? null;
      if (!role || role.id === guild.id) {
        return json(res, 400, { error: "Invalid mentionRoleId" });
      }
      mentionRoleId = role.id;
    }

    const existing = await SocialFeed.findOne({ guildId, platform, account }).lean();
    if (!existing) {
      const count = await SocialFeed.countDocuments({ guildId, platform });
      const max = PLATFORM_LIMITS[platform] ?? 10;
      if (count >= max) {
        return json(res, 400, { error: `Social feed limit reached (${max}).` });
      }
    }

    const latest = await fetchLatestForFeed(platform, rawAccount).catch(() => null);
    const doc = await SocialFeed.findOneAndUpdate(
      { guildId, platform, account },
      {
        $set: {
          channelId: targetCh.id,
          mentionRoleId,
          customMessage: String(body.customMessage ?? "").trim().slice(0, 1000),
          lastItemId: latest?.itemId ?? existing?.lastItemId ?? null,
          isLive: Boolean(latest?.isLive),
        },
      },
      { upsert: true, returnDocument: "after" }
    ).lean();

    return json(
      res,
      200,
      { ok: true, feed: serializeSocialFeed(doc), syncStatus: latest ? (latest.isLive ? "live" : "synced") : "pending" },
      { noStore: true }
    );
  }

  if (itemId && action === "test" && req.method === "POST") {
    if (!mongoose.Types.ObjectId.isValid(itemId)) {
      return json(res, 404, { error: "Not found" });
    }
    const feed = await SocialFeed.findOne({ _id: itemId, guildId }).lean();
    if (!feed) return json(res, 404, { error: "Not found" });

    const latest = await fetchLatestForFeed(feed.platform, feed.account).catch(() => null);
    if (!latest || latest.offline) {
      return json(res, 422, { error: latest?.offline ? "Channel is currently offline." : "Could not fetch feed item." });
    }
    const sent = await dispatchFeedNotification(state.botClient, feed, latest);
    if (!sent) {
      return json(res, 502, { error: "Could not send embed to that channel (check permissions)." });
    }
    return json(res, 200, { ok: true, item: latest }, { noStore: true });
  }

  if (itemId && action === "delete" && req.method === "POST") {
    if (!mongoose.Types.ObjectId.isValid(itemId)) {
      return json(res, 404, { error: "Not found" });
    }
    const deleted = await SocialFeed.deleteOne({ _id: itemId, guildId });
    if (!deleted.deletedCount) return json(res, 404, { error: "Not found" });
    return json(res, 200, { ok: true, id: itemId }, { noStore: true });
  }

  return json(res, 405, { error: "Method not allowed" });
}

async function handleTimersRoute(req, res, guild, itemId, action) {
  if (mongoose.connection.readyState !== 1) {
    return json(res, 503, { error: "Database unavailable" });
  }
  const guildId = guild.id;

  if (!itemId && req.method === "POST") {
    const body = await parseJsonOrReply(req, res);
    if (!body) return;

    const targetCh = await getTextChannel(guild, body.channelId);
    if (!targetCh) return json(res, 400, { error: "Invalid channelId" });

    const intervalMs = Math.floor(Number(body.intervalMs));
    if (!Number.isFinite(intervalMs) || intervalMs < 60_000 || intervalMs > 30 * 86_400_000) {
      return json(res, 400, { error: "Invalid timer interval (1m - 30d)." });
    }

    const message = String(body.message ?? "").trim().slice(0, 2000);
    const templateName = body.templateName ? sanitizeSlug(body.templateName, 64) || null : null;
    if (!message && !templateName) {
      return json(res, 400, { error: "Provide a message or embed template." });
    }

    const rawId = body.timerId ? String(body.timerId).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 16) : "";
    const existing = rawId ? await AutoTimer.findOne({ guildId, timerId: rawId }).lean() : null;
    if (!existing) {
      const count = await AutoTimer.countDocuments({ guildId });
      if (count >= MAX_TIMERS) {
        return json(res, 400, { error: `Timer limit reached (${MAX_TIMERS}).` });
      }
    }

    const timerId = existing ? existing.timerId : (rawId || Math.random().toString(36).slice(2, 8).toUpperCase());
    const enabled = body.enabled !== undefined ? Boolean(body.enabled) : true;
    const nextRunAt = existing && existing.intervalMs === intervalMs && existing.nextRunAt
      ? existing.nextRunAt
      : new Date(Date.now() + intervalMs);

    const doc = await AutoTimer.findOneAndUpdate(
      { guildId, timerId },
      { $set: { channelId: targetCh.id, intervalMs, nextRunAt, message, templateName, enabled } },
      { upsert: true, returnDocument: "after" }
    ).lean();

    return json(res, 200, { ok: true, timer: serializeAutoTimer(doc) }, { noStore: true });
  }

  if (itemId && action === "delete" && req.method === "POST") {
    const timerId = String(itemId).trim().toUpperCase();
    const deleted = await AutoTimer.deleteOne({ guildId, timerId });
    if (!deleted.deletedCount) return json(res, 404, { error: "Not found" });
    return json(res, 200, { ok: true, timerId }, { noStore: true });
  }

  return json(res, 405, { error: "Method not allowed" });
}

async function handleStickiesRoute(req, res, guild, itemId, action) {
  if (mongoose.connection.readyState !== 1) {
    return json(res, 503, { error: "Database unavailable" });
  }
  const guildId = guild.id;

  if (!itemId && req.method === "POST") {
    const body = await parseJsonOrReply(req, res);
    if (!body) return;

    const targetCh = await getTextChannel(guild, body.channelId);
    if (!targetCh) return json(res, 400, { error: "Invalid channelId" });

    const content = String(body.content ?? "").trim().slice(0, 2000);
    const templateName = body.templateName ? sanitizeSlug(body.templateName, 64) || null : null;
    if (!content && !templateName) {
      return json(res, 400, { error: "Provide a message or embed template." });
    }

    const enabled = body.enabled !== undefined ? Boolean(body.enabled) : true;
    const prev = await StickyMessage.findOne({ channelId: targetCh.id }).select("lastMessageId").lean().catch(() => null);
    if (prev?.lastMessageId) {
      await targetCh.messages?.delete?.(prev.lastMessageId).catch(() => {});
    }

    let lastMessageId = null;
    if (enabled) {
      const payload = { allowedMentions: { parse: [] } };
      if (content) payload.content = content;
      if (templateName) {
        const tpl = await EmbedTemplate.findOne({ guildId, name: templateName }).lean().catch(() => null);
        if (tpl) payload.embeds = [renderEmbedTemplate(tpl, { guild, channel: targetCh })];
      }
      if (payload.content || payload.embeds?.length) {
        const sent = await targetCh.send(payload).catch(() => null);
        lastMessageId = sent?.id ?? null;
      }
    }

    const doc = await StickyMessage.findOneAndUpdate(
      { channelId: targetCh.id },
      { $set: { guildId, content, templateName, lastMessageId, enabled } },
      { upsert: true, returnDocument: "after" }
    ).lean();
    invalidateStickyCache(targetCh.id);

    return json(res, 200, { ok: true, sticky: serializeStickyMessage(doc) }, { noStore: true });
  }

  if (itemId && action === "delete" && req.method === "POST") {
    const channelId = String(itemId).trim();
    const old = await StickyMessage.findOneAndDelete({ guildId, channelId }).lean();
    if (!old) return json(res, 404, { error: "Not found" });
    invalidateStickyCache(channelId);
    const ch = guild.channels?.cache?.get(channelId) ?? null;
    if (old.lastMessageId && ch?.messages?.delete) {
      await ch.messages.delete(old.lastMessageId).catch(() => {});
    }
    return json(res, 200, { ok: true, channelId }, { noStore: true });
  }

  return json(res, 405, { error: "Method not allowed" });
}

async function handleDashboardRoute(req, res, pathname, preloadedSession = undefined) {
  const m = pathname.match(
    /^\/api\/dashboard\/(\d{17,22})(?:\/(general|welcomes|automod|reaction-roles|embeds|custombot|commands|feeds|timers|stickies)(?:\/([^/]+)(?:\/(publish|send|delete|test))?)?)?$/
  );
  if (!m) return false;

  const guildId = m[1];
  const section = m[2] || "";
  let itemId = null;
  if (m[3]) {
    try {
      itemId = decodeURIComponent(m[3]);
    } catch {
      json(res, 400, { error: "Invalid identifier" });
      return true;
    }
  }
  const action = m[4] || "";
  const guild = state.botClient?.guilds?.cache?.get(guildId) ?? null;

  const auth = await authorizeGuildRequest(req, res, guildId, guild, preloadedSession);
  if (!auth) return true;

  if (!section) {
    if (req.method !== "GET") {
      json(res, 405, { error: "Method not allowed" });
      return true;
    }
    await handleGetSnapshot(res, guild);
    return true;
  }

  if (section === "general") {
    if (req.method !== "PUT" && req.method !== "POST") {
      json(res, 405, { error: "Method not allowed" });
      return true;
    }
    await handlePutGeneral(req, res, guild);
    return true;
  }

  if (section === "welcomes") {
    if (itemId === "test") {
      if (req.method !== "POST") {
        json(res, 405, { error: "Method not allowed" });
        return true;
      }
      await handleTestWelcome(req, res, guild, auth.session);
      return true;
    }
    if (itemId) {
      json(res, 404, { error: "Not found" });
      return true;
    }
    if (req.method !== "PUT" && req.method !== "POST") {
      json(res, 405, { error: "Method not allowed" });
      return true;
    }
    await handlePutWelcomes(req, res, guild, auth.session);
    return true;
  }

  if (section === "automod") {
    if (req.method !== "PUT" && req.method !== "POST") {
      json(res, 405, { error: "Method not allowed" });
      return true;
    }
    await handlePutAutomod(req, res, guild);
    return true;
  }

  if (section === "reaction-roles") {
    await handleReactionRolesRoute(req, res, guild, auth.session, itemId, action);
    return true;
  }

  if (section === "embeds") {
    await handleEmbedsRoute(req, res, guild, itemId, action);
    return true;
  }

  if (section === "custombot") {
    await handleCustomBotRoute(req, res, guild, auth.session, itemId);
    return true;
  }

  if (section === "commands") {
    await handleCustomCommandsRoute(req, res, guild, auth.session, itemId, action);
    return true;
  }

  if (section === "feeds") {
    await handleFeedsRoute(req, res, guild, itemId, action);
    return true;
  }

  if (section === "timers") {
    await handleTimersRoute(req, res, guild, itemId, action);
    return true;
  }

  if (section === "stickies") {
    await handleStickiesRoute(req, res, guild, itemId, action);
    return true;
  }

  return false;
}

module.exports = {
  handleDashboardRoute,
  validateDashboardRole,
};
