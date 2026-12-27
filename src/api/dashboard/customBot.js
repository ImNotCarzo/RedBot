const mongoose = require("mongoose");
const { PermissionFlagsBits, Routes } = require("discord.js");
const { RED } = require("../../config");
const { getBotColor, logAction, normalizeBotColor, setBotColor } = require("../../guild");
const { fetchPublic, readBodyLimited } = require("../../security");
const { MAX_IMAGE_SIZE_BYTES, VALID_IMAGE_TYPES, fetchBotMember } = require("../../shared/utils");
const { json, readJsonBody } = require("../http");
const { parseJsonOrReply } = require("./helpers");

function buildCustomBotState(me, guild, { bio = null, botColor = null } = {}) {
  return {
    nickname: me?.nickname ?? null,
    bio: bio ?? null,
    avatarUrl: me?.avatarURL?.({ size: 512, extension: "png" }) ?? null,
    displayAvatarUrl:
      me?.displayAvatarURL?.({ size: 512, extension: "png" }) ??
      guild?.client?.user?.displayAvatarURL?.({ size: 512, extension: "png" }) ??
      null,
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
    const rawScopes =
      Array.isArray(body.scopes) && body.scopes.length ? body.scopes : ["avatar", "banner", "bio", "nickname", "color"];
    const scopes = new Set(rawScopes.map((s) => String(s).toLowerCase()));
    const restBody = {};
    if (scopes.has("avatar")) restBody.avatar = null;
    if (scopes.has("banner")) restBody.banner = null;
    if (scopes.has("bio")) restBody.bio = null;
    if (scopes.has("nickname") || scopes.has("nick")) restBody.nick = null;

    let updatedMe = await fetchBotMember(guild, { force: true });
    let bio;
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

    const finalColor = scopes.has("color") ? await setBotColor(guildId, null) : await getBotColor(guildId);

    return json(
      res,
      200,
      { ok: true, customBot: buildCustomBotState(updatedMe, guild, { bio, botColor: finalColor }) },
      { noStore: true }
    );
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

  const finalColor = parsedColor ? await setBotColor(guildId, parsedColor.hex) : await getBotColor(guildId);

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

module.exports = {
  buildCustomBotState,
  fetchBotBio,
  resolveCustomBotMediaInput,
  applyCustomBotRestPatch,
  handleCustomBotRoute,
};
