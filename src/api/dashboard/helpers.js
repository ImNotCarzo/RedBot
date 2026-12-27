const { ChannelType } = require("discord.js");
const { isObfuscatedChannel } = require("../../runtime");
const { canBotManageRole, fetchBotMember } = require("../../shared/utils");
const { state } = require("../context");
const { isAuthorized, json, readJsonBody } = require("../http");
const { checkGuildAdminAccess, getRequestSession } = require("../session");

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
    const member =
      guild.members?.cache?.get(actorId) ??
      (typeof guild.members?.fetch === "function" ? await guild.members.fetch(actorId).catch(() => null) : null);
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
  const ch =
    guild.channels?.cache?.get(id) ??
    (typeof guild.channels?.fetch === "function" ? await guild.channels.fetch(id).catch(() => null) : null);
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

module.exports = { authorizeGuildRequest, validateDashboardRole, getTextChannel, parseJsonOrReply };
