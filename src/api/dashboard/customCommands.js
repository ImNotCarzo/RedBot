const mongoose = require("mongoose");
const { PermissionFlagsBits } = require("discord.js");
const { MAX_CUSTOM_COMMANDS, invalidateCustomCommandsCache, isSafeRegexPattern } = require("../../automation");
const { CustomCommand } = require("../../database");
const { isObfuscatedChannel } = require("../../runtime");
const { runTagScript } = require("../../tagscript");
const { json } = require("../http");
const { VALID_CMD_MATCH_TYPES } = require("./constants");
const { sanitizeSlug, serializeCustomCommand } = require("./serializers");
const { validateDashboardRole, parseJsonOrReply } = require("./helpers");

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
      : String(body.args ?? "")
          .trim()
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 20);
    const firstTextCh =
      [...(guild.channels?.cache?.values?.() ?? [])].find((c) => !isObfuscatedChannel(c) && c.isTextBased?.()) ?? null;
    const actorId = session?.uid ? String(session.uid) : null;
    const member = actorId ? (guild.members?.cache?.get(actorId) ?? null) : null;
    const out = runTagScript(response, {
      user:
        member?.user ??
        (session ? { id: session.uid, username: session.username, globalName: session.globalName } : null),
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
    const trigger = String(body.trigger ?? "")
      .replace(/[\r\n]+/g, " ")
      .trim()
      .toLowerCase()
      .slice(0, 64);
    if (!trigger) return json(res, 400, { error: "Invalid trigger name." });

    const matchType = VALID_CMD_MATCH_TYPES.has(body.matchType) ? body.matchType : "exact";
    if (matchType === "regex" && !isSafeRegexPattern(trigger)) {
      return json(res, 400, { error: "Invalid or unsafe regex pattern." });
    }

    const response = String(body.response ?? "")
      .trim()
      .slice(0, 2000);
    const templateName = body.templateName ? sanitizeSlug(body.templateName, 64) || null : null;
    if (!response && !templateName) {
      return json(res, 400, { error: "Provide a response text or embed template." });
    }

    const previousTrigger = body.previousTrigger
      ? String(body.previousTrigger)
          .replace(/[\r\n]+/g, " ")
          .trim()
          .toLowerCase()
          .slice(0, 64)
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
        const actorMember =
          guild.members?.cache?.get(actorId) ??
          (typeof guild.members?.fetch === "function" ? await guild.members.fetch(actorId).catch(() => null) : null);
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
      canRoles = Boolean(
        actorMember?.permissions?.has?.(PermissionFlagsBits.ManageRoles) ||
        String(session.uid) === String(guild.ownerId)
      );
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

module.exports = { handleCustomCommandsRoute };
