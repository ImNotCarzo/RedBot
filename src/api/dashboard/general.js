const mongoose = require("mongoose");
const { ChannelType } = require("discord.js");
const { MAX_CUSTOM_COMMANDS, MAX_EMBED_TEMPLATES, MAX_TIMERS } = require("../../automation");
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
} = require("../../database");
const { PLATFORM_LIMITS } = require("../../feeds");
const {
  DEFAULT_PREFIX,
  clearLogChannel,
  getGuildConfigCached,
  getLogChannelId,
  invalidateGuildConfigCache,
  normalizeBotColor,
  setAiContext,
  setBotColor,
  setLang,
  setLogChannel,
  setPrefix,
  setWarnPolicy,
} = require("../../guild");
const { AUTOMOD_DEFAULTS, updateAutomodConfig } = require("../../moderationExtra");
const { MAX_PANELS_PER_GUILD, MAX_ROLES_PER_GUILD } = require("../../reactionRoles");
const { isObfuscatedChannel } = require("../../runtime");
const { fetchBotMember } = require("../../shared/utils");
const { json } = require("../http");
const { VALID_AUTOMOD_ACTIONS } = require("./constants");
const {
  serializeGreetingBlock,
  serializePanel,
  serializeTemplate,
  serializeCustomCommand,
  serializeSocialFeed,
  serializeAutoTimer,
  serializeStickyMessage,
} = require("./serializers");
const { getTextChannel, parseJsonOrReply } = require("./helpers");
const { buildCustomBotState, fetchBotBio } = require("./customBot");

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
    dbReady
      ? JoinRole.findOne({ guildId })
          .lean()
          .catch(() => null)
      : Promise.resolve(null),
    dbReady
      ? ReactionRolePanel.find({ guildId })
          .sort({ createdAt: 1 })
          .lean()
          .catch(() => [])
      : Promise.resolve([]),
    dbReady
      ? EmbedTemplate.find({ guildId })
          .sort({ name: 1 })
          .lean()
          .catch(() => [])
      : Promise.resolve([]),
    dbReady ? Ticket.countDocuments({ guildId, status: "open" }).catch(() => 0) : Promise.resolve(0),
    dbReady ? Ticket.countDocuments({ guildId, status: "closed" }).catch(() => 0) : Promise.resolve(0),
    dbReady
      ? CustomCommand.find({ guildId })
          .sort({ trigger: 1 })
          .lean()
          .catch(() => [])
      : Promise.resolve([]),
    dbReady
      ? SocialFeed.find({ guildId })
          .sort({ platform: 1, account: 1 })
          .lean()
          .catch(() => [])
      : Promise.resolve([]),
    dbReady
      ? AutoTimer.find({ guildId })
          .sort({ createdAt: 1 })
          .lean()
          .catch(() => [])
      : Promise.resolve([]),
    dbReady
      ? StickyMessage.find({ guildId })
          .sort({ createdAt: 1 })
          .lean()
          .catch(() => [])
      : Promise.resolve([]),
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

  const emojis = [...(guild.emojis?.cache?.values?.() ?? [])].slice(0, 100).map((e) => ({
    id: e.id,
    name: e.name,
    animated: Boolean(e.animated),
    identifier: `<${e.animated ? "a" : ""}:${e.name}:${e.id}>`,
    url:
      e.imageURL?.({ size: 64 }) ?? `https://cdn.discordapp.com/emojis/${e.id}.${e.animated ? "gif" : "png"}?size=64`,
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
        message:
          cfgDoc?.birthdayConfig?.message || "🎂 ¡Feliz cumpleaños {user}! Que tengas un gran día en **{server}**.",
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
    await GuildConfig.findOneAndUpdate({ guildId }, { $set: patch }, { upsert: true, returnDocument: "after" });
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
    patch.customMessage = String(body.customMessage ?? "")
      .trim()
      .slice(0, 400);
  }
  if (Array.isArray(body.blockedWords)) {
    patch.blockedWords = [
      ...new Set(
        body.blockedWords
          .map((w) =>
            String(w ?? "")
              .trim()
              .toLowerCase()
              .slice(0, 40)
          )
          .filter(Boolean)
      ),
    ].slice(0, 100);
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

module.exports = { handleGetSnapshot, handlePutGeneral, handlePutAutomod };
