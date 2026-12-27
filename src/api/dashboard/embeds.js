const mongoose = require("mongoose");
const { MAX_EMBED_TEMPLATES } = require("../../automation");
const { RED } = require("../../config");
const { EmbedTemplate } = require("../../database");
const { renderEmbedTemplate, safeParseColor } = require("../../tagscript");
const { state } = require("../context");
const { json } = require("../http");
const { isValidTemplateMediaUrl, sanitizeSlug, serializeTemplate } = require("./serializers");
const { getTextChannel, parseJsonOrReply } = require("./helpers");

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

    const image = String(body.image ?? "")
      .trim()
      .slice(0, 500);
    const thumbnail = String(body.thumbnail ?? "")
      .trim()
      .slice(0, 500);
    if (!isValidTemplateMediaUrl(image) || !isValidTemplateMediaUrl(thumbnail)) {
      return json(res, 400, { error: "Image and thumbnail URLs must start with http:// or https://." });
    }

    const title = String(body.title ?? "")
      .trim()
      .slice(0, 256);
    const description = String(body.description ?? "")
      .trim()
      .slice(0, 4000);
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
          footer: String(body.footer ?? "")
            .trim()
            .slice(0, 2048),
          authorName: String(body.authorName ?? "")
            .trim()
            .slice(0, 256),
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

module.exports = { handleEmbedsRoute };
