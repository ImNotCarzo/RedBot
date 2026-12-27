const mongoose = require("mongoose");
const { ChannelType } = require("discord.js");
const { ReactionRolePanel } = require("../../database");
const { getBotColorInt, getLang } = require("../../guild");
const { runWithGuildContext } = require("../../i18n");
const { MAX_PANELS_PER_GUILD, MAX_ROLES_PER_GUILD, publishReactionRolePanel } = require("../../reactionRoles");
const { isObfuscatedChannel } = require("../../runtime");
const { isValidMenuEmoji } = require("../../shared/utils");
const { state } = require("../context");
const { json } = require("../http");
const { VALID_RR_MODES } = require("./constants");
const { sanitizeHexColor, sanitizeSlug, serializePanel } = require("./serializers");
const { validateDashboardRole, getTextChannel, parseJsonOrReply } = require("./helpers");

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

      const rawKey =
        typeof raw.key === "string" && /^[a-zA-Z0-9_-]{1,40}$/.test(raw.key)
          ? raw.key
          : `r_${Date.now().toString(36)}_${i}`;

      cleanEntries.push({
        key: rawKey,
        emoji: rawEmoji || null,
        label: String(raw.label || check.role.name || "Rol")
          .trim()
          .slice(0, 80),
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
          title:
            String(body.title || `Roles: ${panelId}`)
              .trim()
              .slice(0, 200) || `Roles: ${panelId}`,
          description: String(body.description ?? "")
            .trim()
            .slice(0, 2000),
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

      const editMessageId =
        body.messageId && /^\d{17,22}$/.test(String(body.messageId)) ? String(body.messageId) : null;
      try {
        const [guildLang, accentColor] = await Promise.all([getLang(guildId), getBotColorInt(guildId)]);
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
    const editMessageId = body.messageId && /^\d{17,22}$/.test(String(body.messageId)) ? String(body.messageId) : null;

    try {
      const [guildLang, accentColor] = await Promise.all([getLang(guildId), getBotColorInt(guildId)]);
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

module.exports = { handleReactionRolesRoute };
