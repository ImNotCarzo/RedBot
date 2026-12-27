const mongoose = require("mongoose");
const { sendWelcomeOrGoodbye } = require("../../community");
const { GuildConfig, JoinRole } = require("../../database");
const { getGuildConfigCached, invalidateGuildConfigCache } = require("../../guild");
const { fetchBotMember } = require("../../shared/utils");
const { json } = require("../http");
const {
  serializeGreetingBlock,
  parseGreetingEmbedPatch,
  parseGreetingCardPatch,
  sanitizeSlug,
} = require("./serializers");
const { validateDashboardRole, getTextChannel, parseJsonOrReply } = require("./helpers");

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
      joinRoleResult = updatedJr
        ? { roleId: updatedJr.roleId, ignoreBots: Boolean(updatedJr.ignoreBots) }
        : { roleId: null, ignoreBots: false };
    }
  }

  let doc;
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
    const existingJr = await JoinRole.findOne({ guildId })
      .lean()
      .catch(() => null);
    joinRoleResult = existingJr
      ? { roleId: existingJr.roleId, ignoreBots: Boolean(existingJr.ignoreBots) }
      : { roleId: null, ignoreBots: false };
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
    (actorId
      ? (guild.members?.cache?.get(actorId) ?? (await guild.members?.fetch?.(actorId).catch(() => null)))
      : null) ??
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

module.exports = { handlePutWelcomes, handleTestWelcome };
