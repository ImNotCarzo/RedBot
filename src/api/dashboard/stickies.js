const mongoose = require("mongoose");
const { invalidateStickyCache } = require("../../channelsExtra");
const { EmbedTemplate, StickyMessage } = require("../../database");
const { renderEmbedTemplate } = require("../../tagscript");
const { json } = require("../http");
const { sanitizeSlug, serializeStickyMessage } = require("./serializers");
const { getTextChannel, parseJsonOrReply } = require("./helpers");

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

    const content = String(body.content ?? "")
      .trim()
      .slice(0, 2000);
    const templateName = body.templateName ? sanitizeSlug(body.templateName, 64) || null : null;
    if (!content && !templateName) {
      return json(res, 400, { error: "Provide a message or embed template." });
    }

    const enabled = body.enabled !== undefined ? Boolean(body.enabled) : true;
    const prev = await StickyMessage.findOne({ channelId: targetCh.id })
      .select("lastMessageId")
      .lean()
      .catch(() => null);
    if (prev?.lastMessageId) {
      await targetCh.messages?.delete?.(prev.lastMessageId).catch(() => {});
    }

    let lastMessageId = null;
    if (enabled) {
      const payload = { allowedMentions: { parse: [] } };
      if (content) payload.content = content;
      if (templateName) {
        const tpl = await EmbedTemplate.findOne({ guildId, name: templateName })
          .lean()
          .catch(() => null);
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

module.exports = { handleStickiesRoute };
