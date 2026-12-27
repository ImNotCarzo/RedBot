const mongoose = require("mongoose");
const { SocialFeed } = require("../../database");
const { PLATFORM_LIMITS, dispatchFeedNotification, fetchLatestForFeed } = require("../../feeds");
const { state } = require("../context");
const { json } = require("../http");
const { serializeSocialFeed } = require("./serializers");
const { getTextChannel, parseJsonOrReply } = require("./helpers");

function normalizeSocialAccount(platform, raw) {
  const clean = String(raw ?? "")
    .trim()
    .slice(0, 128);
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
    const platform = String(body.platform ?? "")
      .trim()
      .toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(PLATFORM_LIMITS, platform)) {
      return json(res, 400, { error: "Invalid social platform." });
    }
    const rawAccount = String(body.account ?? "")
      .trim()
      .slice(0, 128);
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
          customMessage: String(body.customMessage ?? "")
            .trim()
            .slice(0, 1000),
          lastItemId: latest?.itemId ?? existing?.lastItemId ?? null,
          isLive: Boolean(latest?.isLive),
        },
      },
      { upsert: true, returnDocument: "after" }
    ).lean();

    return json(
      res,
      200,
      {
        ok: true,
        feed: serializeSocialFeed(doc),
        syncStatus: latest ? (latest.isLive ? "live" : "synced") : "pending",
      },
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
      return json(res, 422, {
        error: latest?.offline ? "Channel is currently offline." : "Could not fetch feed item.",
      });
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

module.exports = { normalizeSocialAccount, handleFeedsRoute };
