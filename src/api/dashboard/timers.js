const mongoose = require("mongoose");
const { MAX_TIMERS } = require("../../automation");
const { AutoTimer } = require("../../database");
const { json } = require("../http");
const { sanitizeSlug, serializeAutoTimer } = require("./serializers");
const { getTextChannel, parseJsonOrReply } = require("./helpers");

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

    const message = String(body.message ?? "")
      .trim()
      .slice(0, 2000);
    const templateName = body.templateName ? sanitizeSlug(body.templateName, 64) || null : null;
    if (!message && !templateName) {
      return json(res, 400, { error: "Provide a message or embed template." });
    }

    const rawId = body.timerId
      ? String(body.timerId)
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, "")
          .slice(0, 16)
      : "";
    const existing = rawId ? await AutoTimer.findOne({ guildId, timerId: rawId }).lean() : null;
    if (!existing) {
      const count = await AutoTimer.countDocuments({ guildId });
      if (count >= MAX_TIMERS) {
        return json(res, 400, { error: `Timer limit reached (${MAX_TIMERS}).` });
      }
    }

    const timerId = existing ? existing.timerId : rawId || Math.random().toString(36).slice(2, 8).toUpperCase();
    const enabled = body.enabled !== undefined ? Boolean(body.enabled) : true;
    const nextRunAt =
      existing && existing.intervalMs === intervalMs && existing.nextRunAt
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

module.exports = { handleTimersRoute };
