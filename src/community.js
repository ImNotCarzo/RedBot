const { AttachmentBuilder, EmbedBuilder, PermissionFlagsBits } = require("discord.js");
const { Birthday, InviteJoin, InviteReward, InviteStat } = require("./database");
const { RED } = require("./config");
const { getBotColorInt, getGuildConfigCached } = require("./guild");
const { applyAccentColorToEmbed } = require("./i18n");
const { grantTempRole } = require("./reactionRoles");
const { Logger } = require("./runtime");
const { canBotManageRole, fetchBotMember, isDbReady } = require("./shared/utils");
const { resolveEmbedTemplate, safeParseColor, substituteVars, buildTagVariables } = require("./tagscript");
const { renderWelcomeCardPng } = require("./welcomeCard");

const log = new Logger("COMMUNITY");
const inviteCache = new Map(); // guildId -> Map<code, { uses, inviterId }>
let birthdayInterval = null;
let communityWorkersStarted = false;
let isCheckingBirthdays = false;

async function snapshotGuildInvites(guild) {
  if (!guild?.id || !guild.members?.me?.permissions?.has?.(PermissionFlagsBits.ManageGuild)) return;
  const fetched = await guild.invites?.fetch?.().catch(() => null);
  if (!fetched) return;
  const map = new Map();
  for (const inv of fetched.values()) {
    map.set(inv.code, { uses: inv.uses ?? 0, inviterId: inv.inviterId ?? inv.inviter?.id ?? null });
  }
  inviteCache.set(guild.id, map);
}

async function snapshotAllInvites(client) {
  if (!client?.guilds?.cache) return;
  for (const guild of client.guilds.cache.values()) {
    await snapshotGuildInvites(guild).catch(() => {});
  }
}

function cacheInviteEntry(invite) {
  if (!invite?.guild?.id || !invite.code) return;
  const map = inviteCache.get(invite.guild.id) ?? new Map();
  map.set(invite.code, { uses: invite.uses ?? 0, inviterId: invite.inviterId ?? invite.inviter?.id ?? null });
  inviteCache.set(invite.guild.id, map);
}

function removeCachedInvite(invite) {
  if (!invite?.guild?.id || !invite.code) return;
  inviteCache.get(invite.guild.id)?.delete(invite.code);
}

function clearGuildInviteCache(guildId) {
  if (guildId) inviteCache.delete(guildId);
}

async function syncInviteRewards(member, inviterId) {
  if (!member?.guild?.id || !inviterId || !isDbReady()) return;
  const stat = await InviteStat.findOne({ guildId: member.guild.id, userId: inviterId })
    .lean()
    .catch(() => null);
  if (!stat) return;
  const totalInvites = (stat.regular || 0) + (stat.bonus || 0) - (stat.left || 0) - (stat.fake || 0);

  const rewards = await InviteReward.find({ guildId: member.guild.id, invitesRequired: { $lte: totalInvites } })
    .lean()
    .catch(() => []);
  if (!rewards.length) return;

  const inviterMember = await member.guild.members.fetch(inviterId).catch(() => null);
  const me = await fetchBotMember(member.guild);
  if (!inviterMember || !me?.permissions?.has?.(PermissionFlagsBits.ManageRoles)) return;

  for (const rw of rewards) {
    const role = member.guild.roles.cache.get(rw.roleId);
    if (canBotManageRole(me, role) && !inviterMember.roles.cache.has(role.id)) {
      await inviterMember.roles.add(role, `Recompensa por ${rw.invitesRequired} invitaciones`).catch(() => {});
    }
  }
}

async function trackMemberJoinInvite(member) {
  const guild = member?.guild;
  if (!guild?.id || member.user?.bot) return null;
  if (!guild.members?.me?.permissions?.has?.(PermissionFlagsBits.ManageGuild)) return null;

  const hasBaseline = inviteCache.has(guild.id);
  const prev = inviteCache.get(guild.id) ?? new Map();
  const currentInvites = await guild.invites?.fetch?.().catch(() => null);
  if (!currentInvites) return null;

  let used = null;
  const nextMap = new Map();
  for (const inv of currentInvites.values()) {
    const oldUses = prev.get(inv.code)?.uses ?? 0;
    nextMap.set(inv.code, { uses: inv.uses ?? 0, inviterId: inv.inviterId ?? inv.inviter?.id ?? null });
    if (hasBaseline && (inv.uses ?? 0) > oldUses) {
      used = inv;
    }
  }
  inviteCache.set(guild.id, nextMap);

  if (!hasBaseline) return null;

  const inviterId = used?.inviterId ?? used?.inviter?.id ?? null;
  if (!inviterId || !isDbReady()) return { inviterId, code: used?.code ?? null, total: null };

  const isFake = Date.now() - (member.user?.createdTimestamp ?? 0) < 7 * 86_400_000;
  await InviteJoin.findOneAndUpdate(
    { guildId: guild.id, memberId: member.id },
    { $set: { inviterId, code: used?.code ?? null, isFake } },
    { upsert: true, returnDocument: "after" }
  ).catch(() => {});

  const stat = await InviteStat.findOneAndUpdate(
    { guildId: guild.id, userId: inviterId },
    { $inc: isFake ? { regular: 1, fake: 1 } : { regular: 1 } },
    { upsert: true, returnDocument: "after" }
  )
    .lean()
    .catch(() => null);

  await syncInviteRewards(member, inviterId).catch(() => {});
  const total = stat ? (stat.regular || 0) + (stat.bonus || 0) - (stat.left || 0) - (stat.fake || 0) : null;
  return { inviterId, code: used?.code ?? null, total };
}

async function trackMemberLeaveInvite(member) {
  if (!member?.guild?.id || !member.id || member.user?.bot || !isDbReady()) return;
  const join = await InviteJoin.findOneAndDelete({ guildId: member.guild.id, memberId: member.id })
    .lean()
    .catch(() => null);
  if (!join?.inviterId) return;

  await InviteStat.updateOne(
    { guildId: member.guild.id, userId: join.inviterId },
    { $inc: join.isFake ? { fake: -1, left: 1 } : { left: 1 } }
  ).catch(() => {});
}

async function getMemberInviteStats(guildId, userId) {
  if (!guildId || !userId || !isDbReady()) {
    return { regular: 0, fake: 0, bonus: 0, left: 0, total: 0 };
  }
  const s = await InviteStat.findOne({ guildId, userId })
    .lean()
    .catch(() => null);
  const regular = s?.regular ?? 0;
  const fake = s?.fake ?? 0;
  const bonus = s?.bonus ?? 0;
  const left = s?.left ?? 0;
  return { regular, fake, bonus, left, total: regular + bonus - fake - left };
}

async function sendWelcomeOrGoodbye(member, kind, inviteInfo = null, overrideCfg = null) {
  const guild = member?.guild;
  if (!guild?.id || (!overrideCfg && !isDbReady())) return { ok: false, error: "not_ready" };

  const field = kind === "goodbye" ? "goodbyeConfig" : "welcomeConfig";
  const doc = overrideCfg ? null : await getGuildConfigCached(guild.id);
  const cfg = overrideCfg || doc?.[field];
  if (!cfg?.enabled) return { ok: false, error: "disabled" };

  const extraVars = {};
  if (inviteInfo?.inviterId) {
    extraVars.inviter = `<@${inviteInfo.inviterId}>`;
    extraVars.invites = String(inviteInfo.total ?? 0);
  } else {
    extraVars.inviter = "Desconocido";
    extraVars.invites = "0";
  }

  const ctx = { user: member.user, member, guild };
  let sentChannelId = null;
  let sentCard = false;

  if (cfg.channelId) {
    const ch = guild.channels.cache.get(cfg.channelId) ?? (await guild.channels.fetch(cfg.channelId).catch(() => null));
    if (ch?.isTextBased?.()) {
      const vars = buildTagVariables(ctx, extraVars);
      const botColorInt = await getBotColorInt(guild.id).catch(() => null);
      const embeds = [];
      const files = [];
      let inlineEmbedHasImage = false;

      if (cfg.embed?.enabled) {
        const rawColor = cfg.embed.color || RED;
        let emb = new EmbedBuilder().setColor(safeParseColor(rawColor, RED));
        const title = cfg.embed.title ? substituteVars(cfg.embed.title, vars).trim().slice(0, 256) : "";
        const desc = cfg.embed.description ? substituteVars(cfg.embed.description, vars).trim().slice(0, 4000) : "";
        const author = cfg.embed.authorName ? substituteVars(cfg.embed.authorName, vars).trim().slice(0, 256) : "";
        const footer = cfg.embed.footer ? substituteVars(cfg.embed.footer, vars).trim().slice(0, 2048) : "";
        const thumb = cfg.embed.thumbnail ? substituteVars(cfg.embed.thumbnail, vars).trim() : "";
        const img = cfg.embed.image ? substituteVars(cfg.embed.image, vars).trim() : "";
        if (author) emb.setAuthor({ name: author });
        if (title) emb.setTitle(title);
        if (desc) emb.setDescription(desc);
        if (footer) emb.setFooter({ text: footer });
        if (/^https?:\/\//i.test(thumb)) emb.setThumbnail(thumb);
        if (/^https?:\/\//i.test(img)) {
          emb.setImage(img);
          inlineEmbedHasImage = true;
        }
        if (cfg.embed.timestamp) emb.setTimestamp();
        if (Array.isArray(cfg.embed.fields) && cfg.embed.fields.length) {
          const cleanFields = cfg.embed.fields
            .slice(0, 6)
            .filter((f) => f && (f.name || f.value))
            .map((f) => ({
              name:
                substituteVars(f.name || "", vars)
                  .trim()
                  .slice(0, 256) || "\u200b",
              value:
                substituteVars(f.value || "", vars)
                  .trim()
                  .slice(0, 1024) || "\u200b",
              inline: Boolean(f.inline),
            }));
          if (cleanFields.length) emb.addFields(cleanFields);
        }
        if (botColorInt !== null) emb = applyAccentColorToEmbed(emb, botColorInt);
        if (title || desc || author || footer || img || thumb || emb.data?.fields?.length || cfg.card?.enabled) {
          embeds.push(emb);
        }
      } else if (cfg.templateName) {
        let emb = await resolveEmbedTemplate(guild.id, cfg.templateName, ctx, extraVars);
        if (emb) {
          if (botColorInt !== null) emb = applyAccentColorToEmbed(emb, botColorInt);
          if (emb.data?.image?.url) inlineEmbedHasImage = true;
          embeds.push(emb);
        }
      }

      if (cfg.card?.enabled) {
        const avatarUrl =
          member.displayAvatarURL?.({ extension: "png", size: 256 }) ??
          member.user?.displayAvatarURL?.({ extension: "png", size: 256 }) ??
          null;
        const titleText = substituteVars(cfg.card.title || (kind === "goodbye" ? "GOODBYE" : "WELCOME"), vars).trim();
        const subText = substituteVars(cfg.card.subtitle || "", vars).trim();
        const pngBuffer = await renderWelcomeCardPng(cfg.card, {
          username: member.user?.globalName || member.user?.username || "USER",
          avatarUrl,
          titleText,
          subText,
        }).catch(() => null);

        const pos = cfg.card.position || "auto";
        if (pngBuffer) {
          files.push(new AttachmentBuilder(pngBuffer, { name: "welcome-card.png" }));
          sentCard = true;
          if (embeds.length && ((pos === "auto" && !inlineEmbedHasImage) || pos === "embed")) {
            embeds[0].setImage("attachment://welcome-card.png");
          } else if (!embeds.length && pos === "embed") {
            let cardEmb = new EmbedBuilder()
              .setColor(safeParseColor(cfg.card.bgColor, RED))
              .setImage("attachment://welcome-card.png");
            if (botColorInt !== null) cardEmb = applyAccentColorToEmbed(cardEmb, botColorInt);
            embeds.push(cardEmb);
          }
        } else {
          // Fallback si @napi-rs/canvas no está disponible
          const bgUrl = cfg.card.bgImage ? substituteVars(cfg.card.bgImage, vars).trim() : "";
          if (
            embeds.length &&
            !inlineEmbedHasImage &&
            /^https?:\/\//i.test(bgUrl) &&
            (pos === "auto" || pos === "embed")
          ) {
            embeds[0].setImage(bgUrl);
          } else if (!embeds.length && pos === "embed") {
            let cardEmb = new EmbedBuilder()
              .setColor(safeParseColor(cfg.card.bgColor, RED))
              .setTitle(titleText.slice(0, 256) || (kind === "goodbye" ? "GOODBYE" : "WELCOME"))
              .setDescription([member.user.username, subText].filter(Boolean).join("\n").slice(0, 4000));
            if (avatarUrl) cardEmb.setThumbnail(avatarUrl);
            if (/^https?:\/\//i.test(bgUrl)) cardEmb.setImage(bgUrl);
            if (botColorInt !== null) cardEmb = applyAccentColorToEmbed(cardEmb, botColorInt);
            embeds.push(cardEmb);
          }
        }
      }

      const content = cfg.message ? substituteVars(cfg.message, vars) : "";
      if (content || embeds.length || files.length) {
        const sentMsg = await ch
          .send({
            ...(content ? { content } : {}),
            ...(embeds.length ? { embeds } : {}),
            ...(files.length ? { files } : {}),
            allowedMentions: { users: [member.id] },
          })
          .catch(() => null);
        if (sentMsg) sentChannelId = ch.id;
      }
    }
  }

  if (kind === "welcome" && cfg.dmEnabled && cfg.dmMessage && !member.user?.bot) {
    const vars = buildTagVariables(ctx, extraVars);
    await member.user.send({ content: substituteVars(cfg.dmMessage, vars) }).catch(() => {});
  }

  return sentChannelId
    ? { ok: true, channelId: sentChannelId, hasCard: sentCard }
    : { ok: false, error: "send_failed" };
}

async function checkBirthdaysToday(client) {
  if (isCheckingBirthdays || !client?.guilds || !isDbReady()) return;
  isCheckingBirthdays = true;
  try {
    const now = new Date();
    const day = now.getUTCDate();
    const month = now.getUTCMonth() + 1;
    const year = now.getUTCFullYear();

    const due = await Birthday.find({
      day,
      month,
      lastCelebratedYear: { $ne: year },
    })
      .lean()
      .catch(() => []);
    if (!due.length) return;

    for (const b of due) {
      try {
        const guild = client.guilds.cache.get(b.guildId) ?? (await client.guilds.fetch(b.guildId).catch(() => null));
        if (!guild) continue;

        const cfgDoc = await getGuildConfigCached(guild.id);
        const cfg = cfgDoc?.birthdayConfig ?? null;
        if (!cfg?.enabled) continue;

        const member = await guild.members.fetch(b.userId).catch(() => null);
        if (!member) continue;

        const claimed = await Birthday.findOneAndUpdate(
          { _id: b._id, lastCelebratedYear: { $ne: year } },
          { $set: { lastCelebratedYear: year } }
        )
          .lean()
          .catch(() => null);
        if (!claimed) continue;

        if (cfg.roleId) {
          const role = guild.roles.cache.get(cfg.roleId);
          const me = await fetchBotMember(guild);
          if (canBotManageRole(me, role)) {
            await grantTempRole({
              client,
              guild,
              member,
              role,
              durationMs: 24 * 60 * 60_000,
              source: "birthday",
            }).catch(() => {});
          }
        }

        if (cfg.channelId) {
          const ch =
            guild.channels.cache.get(cfg.channelId) ?? (await guild.channels.fetch(cfg.channelId).catch(() => null));
          if (ch?.isTextBased?.()) {
            const age = b.year ? String(year - b.year) : "";
            const vars = buildTagVariables({ user: member.user, member, guild, channel: ch }, { age });
            const text = substituteVars(cfg.message || "🎂 ¡Feliz cumpleaños {user}!", vars);
            await ch.send({ content: text, allowedMentions: { users: [member.id] } }).catch(() => {});
          }
        }
      } catch (err) {
        log.warn("Error celebrando cumpleaños", { err: err?.message });
      }
    }
  } finally {
    isCheckingBirthdays = false;
  }
}

function startCommunityWorkers(client) {
  if (birthdayInterval) return;
  birthdayInterval = setInterval(() => {
    checkBirthdaysToday(client).catch(() => {});
  }, 15 * 60_000);
  birthdayInterval.unref?.();
  communityWorkersStarted = true;
}

function getSchedulerStats() {
  return { timerCount: 0, intervalCount: birthdayInterval ? 1 : 0, started: communityWorkersStarted };
}

function stopCommunityWorkers() {
  communityWorkersStarted = false;
  if (birthdayInterval) {
    clearInterval(birthdayInterval);
    birthdayInterval = null;
  }
  inviteCache.clear();
}

module.exports = {
  snapshotGuildInvites,
  snapshotAllInvites,
  cacheInviteEntry,
  removeCachedInvite,
  clearGuildInviteCache,
  trackMemberJoinInvite,
  trackMemberLeaveInvite,
  getMemberInviteStats,
  sendWelcomeOrGoodbye,
  startCommunityWorkers,
  stopCommunityWorkers,
  getSchedulerStats,
};
