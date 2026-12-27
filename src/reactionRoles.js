const { MessageFlags } = require("discord.js");
const { ComponentsV2Builder, V2Adaptive, V2ModalBuilder, V2Text, V2View } = require("gralonium");
const { RED } = require("./config");
const { ReactionRolePanel, TempRole } = require("./database");
const { getLang, logAction } = require("./guild");
const { getCurrentLang, parseHexColorInt } = require("./i18n");
const { Logger } = require("./runtime");
const {
  canBotManageRole,
  clearTimerMap,
  extractSnowflake,
  fetchBotMember,
  isDbReady,
  isInvalidEmojiApiError,
  isValidMenuEmoji,
  scheduleLongTimeout,
  validateRoleHierarchy,
} = require("./shared/utils");

const log = new Logger("REACTION_ROLES");
const MAX_PANELS_PER_GUILD = 40;
const MAX_ROLES_PER_GUILD = 1000;
const tempRoleTimers = new Map();
let tempRolesRestored = false;

function tempRoleKey(guildId, userId, roleId) {
  return `${guildId}:${userId}:${roleId}`;
}

function scheduleTempRoleExpiry(client, guildId, userId, roleId, expiresAt) {
  const key = tempRoleKey(guildId, userId, roleId);
  clearTimerMap(tempRoleTimers, key);

  const targetMs = new Date(expiresAt).getTime();
  if (!Number.isFinite(targetMs)) return;

  scheduleLongTimeout(tempRoleTimers, key, targetMs, async () => {
    try {
      if (isDbReady()) {
        const doc = await TempRole.findOne({ guildId, userId, roleId })
          .lean()
          .catch(() => null);
        if (!doc) return;
        const docMs = new Date(doc.expiresAt).getTime();
        if (Number.isFinite(docMs) && docMs > Date.now() + 2000) {
          scheduleTempRoleExpiry(client, guildId, userId, roleId, doc.expiresAt);
          return;
        }
      }

      const guild = client.guilds?.cache?.get(guildId) ?? (await client.guilds?.fetch?.(guildId).catch(() => null));
      if (guild) {
        const member = await guild.members.fetch(userId).catch(() => null);
        if (member?.roles?.cache?.has(roleId)) {
          await member.roles.remove(roleId, "Rol temporal expirado").catch(() => {});
        }
      }

      if (isDbReady()) {
        await TempRole.deleteOne({ guildId, userId, roleId }).catch(() => {});
      }
    } catch {}
  });
}

async function grantTempRole({ client, guild, member, role, durationMs, source = "manual" }) {
  const expiresAt = new Date(Date.now() + durationMs);
  await member.roles.add(role, `Rol temporal (${source})`);
  if (isDbReady()) {
    await TempRole.findOneAndUpdate(
      { guildId: guild.id, userId: member.id, roleId: role.id },
      { $set: { expiresAt, source } },
      { upsert: true, returnDocument: "after" }
    ).catch(() => {});
  }
  scheduleTempRoleExpiry(client, guild.id, member.id, role.id, expiresAt);
  return expiresAt;
}

async function restoreTempRoles(client) {
  if (!isDbReady()) return;
  const rows = await TempRole.find()
    .lean()
    .catch(() => []);
  for (const r of rows) {
    scheduleTempRoleExpiry(client, r.guildId, r.userId, r.roleId, r.expiresAt);
  }
  tempRolesRestored = true;
}

async function revokeTempRole({ guild, userId, roleId }) {
  let removedFromMember = false;
  const member = await guild.members.fetch(userId).catch(() => null);
  if (member?.roles?.cache?.has(roleId)) {
    await member.roles.remove(roleId, "Rol temporal revocado");
    removedFromMember = true;
  }
  const key = tempRoleKey(guild.id, userId, roleId);
  clearTimerMap(tempRoleTimers, key);
  if (isDbReady()) {
    await TempRole.deleteOne({ guildId: guild.id, userId, roleId }).catch(() => {});
  }
  return { ok: true, removedFromMember };
}

function stopTempRoleTimers() {
  tempRolesRestored = false;
  clearTimerMap(tempRoleTimers);
}

function getSchedulerStats() {
  return {
    timerCount: tempRoleTimers.size,
    intervalCount: 0,
    started: tempRolesRestored || tempRoleTimers.size > 0,
  };
}

function resolvePanelColor(panel) {
  if (panel?.color) {
    const parsed = parseHexColorInt(panel.color);
    if (parsed !== null) return `#${parsed.toString(16).padStart(6, "0")}`;
  }
  return RED;
}

function buildReactionRolePanelPayload(panel, { omitButtonEmojis = false } = {}) {
  const panelColor = resolvePanelColor(panel);
  const builder = new ComponentsV2Builder({ color: panelColor }).addText(
    `${V2Text.heading(panel.title || "Roles", 3, 200)}${panel.description ? `\n${panel.description}` : ""}`
  );

  if (panel.entries?.length) {
    builder.addSeparator("small");
    const lines = panel.entries.map((e) => `${e.emoji || "•"} **${e.label || `<@&${e.roleId}>`}** → <@&${e.roleId}>`);
    builder.addText(lines.join("\n"));

    if (panel.displayType === "select") {
      builder.addSpacer("small").addSelectMenu({
        customId: `rr_sel:${panel.panelId}`,
        placeholder: "Selecciona un rol...",
        options: panel.entries.slice(0, 25).map((entry) => {
          const safeEmoji = !omitButtonEmojis && entry.emoji && isValidMenuEmoji(entry.emoji) ? entry.emoji : null;
          return {
            label: V2Text.clip(entry.label || "Rol", 100),
            value: entry.key,
            ...(safeEmoji ? { emoji: safeEmoji } : {}),
          };
        }),
      });
    } else {
      for (let i = 0; i < panel.entries.length; i += 5) {
        const chunk = panel.entries.slice(i, i + 5);
        builder.addSpacer("small").addButtonsRow(
          chunk.map((entry) => {
            const safeEmoji = !omitButtonEmojis && entry.emoji && isValidMenuEmoji(entry.emoji) ? entry.emoji : null;
            return {
              customId: `rr:${panel.panelId}:${entry.key}`,
              ...(safeEmoji ? { emoji: safeEmoji } : {}),
              label: String(entry.label || "Rol").slice(0, 80),
              style: "secondary",
            };
          })
        );
      }
    }
  }

  return builder.toPayload();
}

function resolveGuildRoleByToken(token, guild) {
  if (!token || !guild?.roles?.cache) return null;
  const clean = String(token).trim();
  if (!clean) return null;

  const mentionOrId = clean.match(/^<@&(\d{17,22})>$/)?.[1] ?? (/^\d{17,22}$/.test(clean) ? clean : null);
  if (mentionOrId) {
    const byId = guild.roles.cache.get(mentionOrId) ?? null;
    return byId && byId.id !== guild.id && !byId.managed ? byId : null;
  }

  const lower = clean.toLowerCase();
  const roles = [...guild.roles.cache.values()].filter((r) => r.id !== guild.id && !r.managed);
  return (
    roles.find((r) => r.name?.toLowerCase() === lower) ??
    roles.find((r) => r.name?.toLowerCase().includes(lower)) ??
    null
  );
}

function parseBulkReactionRolesText(rawText, guild) {
  const lines = String(rawText || "")
    .split(/\r?\n|;/)
    .map((line) => line.trim())
    .filter(Boolean);

  const entries = [];
  const invalidLines = [];
  const seenRoleIds = new Set();

  for (const line of lines) {
    if (entries.length >= 25) break;
    let emoji = null;
    let role = null;
    let label = null;

    if (line.includes("|")) {
      const parts = line
        .split("|")
        .map((p) => p.trim())
        .filter((p) => p.length > 0);
      if (parts.length >= 2 && isValidMenuEmoji(parts[0]) && !/^\d{17,22}$/.test(parts[0])) {
        emoji = parts[0];
        role = resolveGuildRoleByToken(parts[1], guild);
        label = parts.slice(2).join(" | ").trim() || null;
      } else if (parts.length >= 1) {
        role = resolveGuildRoleByToken(parts[0], guild);
        if (parts[1] && isValidMenuEmoji(parts[1]) && !/^\d{17,22}$/.test(parts[1])) {
          emoji = parts[1];
          label = parts.slice(2).join(" | ").trim() || null;
        } else {
          label = parts.slice(1).join(" | ").trim() || null;
        }
      }
    } else {
      const tokens = line.split(/\s+/).filter(Boolean);
      const isRoleToken = (tok) => /^<@&\d{17,22}>$/.test(tok) || /^\d{17,22}$/.test(tok);

      if (tokens.length >= 2 && isValidMenuEmoji(tokens[0]) && !isRoleToken(tokens[0])) {
        emoji = tokens[0];
        if (isRoleToken(tokens[1])) {
          role = resolveGuildRoleByToken(tokens[1], guild);
          label = tokens.slice(2).join(" ").trim() || null;
        } else {
          role = resolveGuildRoleByToken(tokens.slice(1).join(" "), guild) || resolveGuildRoleByToken(tokens[1], guild);
          if (role && tokens.length > 2 && role.name?.toLowerCase() !== tokens.slice(1).join(" ").toLowerCase()) {
            const singleMatch = resolveGuildRoleByToken(tokens[1], guild);
            if (singleMatch && singleMatch.id === role.id) {
              label = tokens.slice(2).join(" ").trim() || null;
            }
          }
        }
      } else if (tokens.length >= 1 && isRoleToken(tokens[0])) {
        role = resolveGuildRoleByToken(tokens[0], guild);
        if (tokens[1] && isValidMenuEmoji(tokens[1]) && !isRoleToken(tokens[1])) {
          emoji = tokens[1];
          label = tokens.slice(2).join(" ").trim() || null;
        } else {
          label = tokens.slice(1).join(" ").trim() || null;
        }
      } else {
        role = resolveGuildRoleByToken(line, guild);
      }
    }

    if (!role) {
      invalidLines.push(line);
      continue;
    }
    if (seenRoleIds.has(role.id)) continue;
    seenRoleIds.add(role.id);

    entries.push({
      role,
      roleId: role.id,
      emoji: emoji && isValidMenuEmoji(emoji) ? emoji : null,
      label: String(label || role.name || "Rol").slice(0, 80),
    });
  }

  return { entries, invalidLines };
}

async function publishReactionRolePanel(panel, targetCh, { editMessageId = null } = {}) {
  let sent = null;
  let edited = false;
  let strippedEmojis = false;

  const candidateMsgId = editMessageId || (panel.messageId && panel.channelId === targetCh.id ? panel.messageId : null);
  if (candidateMsgId && typeof targetCh.messages?.fetch === "function") {
    const existing = await targetCh.messages.fetch(candidateMsgId).catch(() => null);
    if (existing && typeof existing.edit === "function") {
      try {
        sent = await existing.edit(buildReactionRolePanelPayload(panel));
        edited = true;
      } catch (err) {
        if (isInvalidEmojiApiError(err)) {
          strippedEmojis = true;
          sent = await existing.edit(buildReactionRolePanelPayload(panel, { omitButtonEmojis: true }));
          edited = true;
        } else if (!err || Number(err.code) !== 10008) {
          throw err;
        }
      }
    }
  }

  if (!sent) {
    try {
      sent = await targetCh.send(buildReactionRolePanelPayload(panel));
    } catch (err) {
      if (isInvalidEmojiApiError(err)) {
        strippedEmojis = true;
        sent = await targetCh.send(buildReactionRolePanelPayload(panel, { omitButtonEmojis: true }));
      } else {
        throw err;
      }
    }
  }

  panel.channelId = targetCh.id;
  panel.messageId = sent.id;
  if (typeof panel.save === "function") {
    await panel.save();
  }

  if (typeof sent?.react === "function") {
    for (const entry of panel.entries || []) {
      if (entry.emoji && isValidMenuEmoji(entry.emoji)) {
        await sent.react(entry.emoji).catch(() => {});
      }
    }
  }

  return { message: sent, strippedEmojis, edited };
}

function buildReactionRoleBuilderCard({ guild, panel, lang = "es", view = null, isEnded = false, notice = null }) {
  const isEn = lang === "en";
  const entries = Array.isArray(panel?.entries) ? panel.entries : [];
  const channelLabel = panel?.channelId ? `<#${panel.channelId}>` : V2Text.code("-");
  const modeLabel = panel?.mode || "normal";
  const displayType = panel?.displayType === "select" ? "select" : "buttons";
  const styleLabel = displayType === "select" ? (isEn ? "Menu" : "Menú") : isEn ? "Buttons" : "Botones";
  const colorLabel = resolvePanelColor(panel).toUpperCase();

  const builder = new ComponentsV2Builder({ color: resolvePanelColor(panel) })
    .addSection(
      [
        V2Text.heading(isEn ? `Role panel · ${panel.panelId}` : `Panel de roles · ${panel.panelId}`, 3, 200),
        V2Text.subtext(
          isEn
            ? `Mode: ${modeLabel} · Style: ${styleLabel} · Color: ${colorLabel} · Channel: ${channelLabel} · Roles: ${entries.length}/25`
            : `Modo: ${modeLabel} · Estilo: ${styleLabel} · Color: ${colorLabel} · Canal: ${channelLabel} · Roles: ${entries.length}/25`,
          180
        ),
      ],
      { thumbnail: guild?.iconURL?.({ size: 256 }) ?? null, fallbackToText: true }
    )
    .addSeparator("small");

  if (entries.length) {
    const lines = entries.slice(0, 25).map((e) => `${e.emoji || "•"} **${e.label || "Rol"}** → <@&${e.roleId}>`);
    builder.addText(V2Text.clip(lines.join("\n"), 3200));
  } else {
    builder.addText(
      isEn
        ? "No roles yet. Pick roles from the menu below or use **Bulk add** to paste several at once."
        : "Todavía no hay roles. Elige roles en el menú de abajo o usa **Carga rápida** para pegar varios de golpe."
    );
  }

  if (notice) {
    builder.addText(V2Text.subtext(notice, 200));
  }

  if (!isEnded && view) {
    builder
      .addSpacer("small")
      .addRoleSelectMenu({
        customId: view.id("addroles"),
        placeholder: isEn ? "Pick up to 10 roles to add..." : "Elige hasta 10 roles para añadir...",
        minValues: 1,
        maxValues: 10,
      })
      .addSpacer("small")
      .addButtonsRow(
        [
          { customId: view.id("bulk"), label: isEn ? "Bulk add" : "Carga rápida", style: "primary" },
          {
            customId: view.id("toggledisplay"),
            label:
              displayType === "select"
                ? isEn
                  ? "Style: Menu"
                  : "Estilo: Menú"
                : isEn
                  ? "Style: Buttons"
                  : "Estilo: Botones",
            style: "secondary",
          },
          { customId: view.id("panelcolor"), label: isEn ? "Color" : "Color", style: "secondary" },
          {
            customId: view.id("publish"),
            label: isEn ? "Publish panel" : "Publicar panel",
            style: "success",
            disabled: entries.length === 0,
          },
          {
            customId: view.id("clear"),
            label: isEn ? "Clear roles" : "Vaciar",
            style: "danger",
            disabled: entries.length === 0,
          },
          {
            label: isEn ? "Web Dashboard" : "Dashboard web",
            style: "link",
            url: `https://redbot.me/dashboard?tab=reaction-roles&guild=${guild.id}&panel=${encodeURIComponent(panel.panelId)}`,
          },
        ],
        { autoWrap: true }
      );
  }

  builder._i18nLang = lang;
  return builder;
}

function buildBulkRolesModal(customId, panel, lang = "es") {
  const isEn = lang === "en";
  return new V2ModalBuilder({
    customId,
    title: isEn ? `Bulk add · ${panel.panelId}`.slice(0, 45) : `Carga rápida · ${panel.panelId}`.slice(0, 45),
  })
    .addTextInput({
      label: isEn ? "One role per line (emoji | ID/@role | label)" : "Un rol por línea (emoji | ID/@rol | etiqueta)",
      customId: "lines",
      style: "paragraph",
      required: true,
      maxLength: 2000,
      placeholder: "🎯 | 1578648638765142129 | Shooters\n⚽ | 1578648666795806814 | Futbol",
    })
    .addTextInput({
      label: isEn ? "Panel description (optional)" : "Descripción del panel (opcional)",
      customId: "description",
      style: "short",
      required: false,
      maxLength: 500,
      placeholder: isEn ? "Optional panel description" : "Descripción opcional del panel",
      ...(panel?.description ? { value: String(panel.description).slice(0, 500) } : {}),
    })
    .build();
}

async function sendReactionRoleBuilderView(ctx, initialPanel, { notice = null } = {}) {
  const guild = ctx.guild;
  const authorId = ctx.user.id;
  const lang = await getLang(guild.id).catch(() => getCurrentLang());
  const isEn = lang === "en";

  const snapshotPanel = (doc) => ({
    panelId: doc.panelId,
    channelId: doc.channelId,
    messageId: doc.messageId ?? null,
    title: doc.title,
    description: doc.description ?? "",
    color: doc.color ?? null,
    displayType: doc.displayType === "select" ? "select" : "buttons",
    mode: doc.mode ?? "normal",
    durationMs: doc.durationMs ?? null,
    entries: Array.isArray(doc.entries) ? doc.entries.map((e) => ({ ...e })) : [],
  });

  const view = new V2View({
    authorId,
    timeout: 3 * 60_000,
    thirdPartyMode: "reject",
    thirdPartyMessage: isEn ? "You cannot use this menu" : "No puedes usar este menú",
    onEnd: "static",
    state: { panel: snapshotPanel(initialPanel), lang, notice },
    render: ({ state, view: activeView, isEnded }) =>
      buildReactionRoleBuilderCard({
        guild,
        panel: state.panel,
        lang: state.lang,
        view: activeView,
        isEnded,
        notice: state.notice,
      }),
    renderStatic: ({ state }) =>
      buildReactionRoleBuilderCard({ guild, panel: state.panel, lang: state.lang, isEnded: true }),
    actions: {
      addroles: async ({ values, interaction, setState }) => {
        if (!Array.isArray(values) || !values.length) return false;
        const doc = await ReactionRolePanel.findOne({ guildId: guild.id, panelId: initialPanel.panelId });
        if (!doc) return false;

        const allPanels = await ReactionRolePanel.find({ guildId: guild.id }).select("entries").lean();
        let totalGuildRoles = allPanels.reduce((acc, p) => acc + (p.entries?.length ?? 0), 0);

        let added = 0;
        let skipped = 0;
        for (const rawId of values) {
          if (doc.entries.length >= 25 || totalGuildRoles >= MAX_ROLES_PER_GUILD) {
            skipped += 1;
            continue;
          }
          const role = guild.roles.cache.get(extractSnowflake(rawId));
          const err = validateRoleHierarchy(ctx, role);
          if (err || doc.entries.some((e) => e.roleId === role.id)) {
            skipped += 1;
            continue;
          }
          doc.entries.push({
            key: `r_${Date.now().toString(36)}_${doc.entries.length}_${added}`,
            emoji: null,
            label: String(role.name || "Rol").slice(0, 80),
            roleId: role.id,
          });
          added += 1;
          totalGuildRoles += 1;
        }

        if (added > 0) await doc.save();
        const nextNotice =
          added > 0
            ? isEn
              ? `Added ${added} role(s)${skipped ? ` (${skipped} skipped)` : ""}.`
              : `Se añadieron ${added} rol(es)${skipped ? ` (${skipped} omitidos)` : ""}.`
            : isEn
              ? "No eligible roles were added (duplicates or hierarchy limit)."
              : "No se añadió ningún rol válido (duplicados o límite de jerarquía).";
        if (!added && interaction) {
          await interaction.reply({ content: nextNotice, flags: MessageFlags.Ephemeral }).catch(() => {});
          return false;
        }
        setState({ panel: snapshotPanel(doc), notice: nextNotice });
      },
      bulk: async ({ interaction, state, view: activeView }) => {
        const modalId = activeView.id("rrbulk", Date.now().toString(36));
        await interaction.showModal(buildBulkRolesModal(modalId, state.panel, state.lang));

        const submitted = await interaction
          .awaitModalSubmit({
            time: 3 * 60_000,
            filter: (i) => i.customId === modalId && i.user.id === authorId,
          })
          .catch(() => null);
        if (!submitted) return false;

        await submitted.deferUpdate().catch(() => {});
        const fields = V2ModalBuilder.extractFields(submitted);
        const rawLines = String(fields.lines ?? "");
        const rawDesc = String(fields.description ?? "").trim();

        const doc = await ReactionRolePanel.findOne({ guildId: guild.id, panelId: initialPanel.panelId });
        if (!doc) return false;

        const parsed = parseBulkReactionRolesText(rawLines, guild);
        const allPanels = await ReactionRolePanel.find({ guildId: guild.id }).select("entries").lean();
        let totalGuildRoles = allPanels.reduce((acc, p) => acc + (p.entries?.length ?? 0), 0);

        let added = 0;
        let skipped = parsed.invalidLines.length;
        for (const item of parsed.entries) {
          if (doc.entries.length >= 25 || totalGuildRoles >= MAX_ROLES_PER_GUILD) {
            skipped += 1;
            continue;
          }
          if (validateRoleHierarchy(ctx, item.role) || doc.entries.some((e) => e.roleId === item.roleId)) {
            skipped += 1;
            continue;
          }
          doc.entries.push({
            key: `r_${Date.now().toString(36)}_${doc.entries.length}_${added}`,
            emoji: item.emoji,
            label: item.label,
            roleId: item.roleId,
          });
          added += 1;
          totalGuildRoles += 1;
        }
        if (rawDesc !== (doc.description || "")) {
          doc.description = rawDesc.slice(0, 2000);
        }
        await doc.save();

        const nextNotice = isEn
          ? `Bulk import: +${added} role(s)${skipped ? ` (${skipped} skipped)` : ""}.`
          : `Carga rápida: +${added} rol(es)${skipped ? ` (${skipped} omitidos)` : ""}.`;
        activeView.setState({ panel: snapshotPanel(doc), notice: nextNotice });
        if (activeView.message?.editable) {
          await V2Adaptive.executeWithFallback(activeView, (p) => activeView.message.edit(p)).catch(() => {});
        }
        return false;
      },
      publish: async ({ interaction, view: activeView }) => {
        const doc = await ReactionRolePanel.findOne({ guildId: guild.id, panelId: initialPanel.panelId });
        if (!doc?.entries?.length) {
          await interaction
            .reply({
              content: isEn ? "Add at least one role first." : "Añade al menos un rol al panel antes de publicarlo",
              flags: MessageFlags.Ephemeral,
            })
            .catch(() => {});
          return false;
        }
        const targetCh =
          guild.channels.cache.get(doc.channelId) ??
          (await guild.channels.fetch(doc.channelId).catch(() => null)) ??
          ctx.channel;
        if (!targetCh?.isTextBased?.()) {
          await interaction
            .reply({
              content: isEn ? "Invalid channel." : "Canal inválido",
              flags: MessageFlags.Ephemeral,
            })
            .catch(() => {});
          return false;
        }
        await interaction.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});
        try {
          const { strippedEmojis } = await publishReactionRolePanel(doc, targetCh);
          const confirmMsg = strippedEmojis
            ? isEn
              ? `Panel \`${doc.panelId}\` published in ${targetCh} (incompatible button emojis omitted).`
              : `Panel \`${doc.panelId}\` publicado en ${targetCh} (sin emojis incompatibles en los botones).`
            : isEn
              ? `Panel \`${doc.panelId}\` published in ${targetCh}`
              : `Panel \`${doc.panelId}\` publicado en ${targetCh}`;
          await interaction.editReply({ content: confirmMsg }).catch(() => {});
          activeView.setState({ panel: snapshotPanel(doc), notice: confirmMsg });
          if (activeView.message?.editable) {
            await V2Adaptive.executeWithFallback(activeView, (p) => activeView.message.edit(p)).catch(() => {});
          }
        } catch {
          await interaction
            .editReply({
              content: isEn
                ? "Could not publish the panel in that channel (check my permissions)."
                : "No pude publicar el panel en ese canal (revisa mis permisos).",
            })
            .catch(() => {});
        }
        return false;
      },
      toggledisplay: async ({ setState }) => {
        const doc = await ReactionRolePanel.findOne({ guildId: guild.id, panelId: initialPanel.panelId });
        if (!doc) return false;
        doc.displayType = doc.displayType === "select" ? "buttons" : "select";
        await doc.save();
        const nextNotice =
          doc.displayType === "select"
            ? isEn
              ? "Panel style changed to dropdown menu."
              : "Estilo del panel cambiado a menú desplegable."
            : isEn
              ? "Panel style changed to buttons."
              : "Estilo del panel cambiado a botones.";
        setState({ panel: snapshotPanel(doc), notice: nextNotice });
      },
      panelcolor: async ({ interaction, state, view: activeView }) => {
        const modalId = activeView.id("rrcolor", Date.now().toString(36));
        const currentColorInt = state.panel?.color ? parseHexColorInt(state.panel.color) : null;
        const modal = new V2ModalBuilder({
          customId: modalId,
          title: isEn ? "Panel color" : "Color del panel",
        })
          .addColorPicker({
            label: isEn ? "Panel color" : "Color del panel",
            customId: "color",
            required: false,
            ...(currentColorInt !== null ? { defaultColor: currentColorInt } : {}),
          })
          .build();
        await interaction.showModal(modal);

        const submitted = await interaction
          .awaitModalSubmit({
            time: 3 * 60_000,
            filter: (i) => i.customId === modalId && i.user.id === authorId,
          })
          .catch(() => null);
        if (!submitted) return false;

        await submitted.deferUpdate().catch(() => {});
        const fields = V2ModalBuilder.extractFields(submitted);
        const doc = await ReactionRolePanel.findOne({ guildId: guild.id, panelId: initialPanel.panelId });
        if (!doc) return false;
        doc.color = typeof fields.color === "number" ? `#${fields.color.toString(16).padStart(6, "0")}` : null;
        await doc.save();

        const nextNotice = doc.color
          ? isEn
            ? `Panel color set to ${doc.color.toUpperCase()}.`
            : `Color del panel actualizado a ${doc.color.toUpperCase()}.`
          : isEn
            ? "Panel color reset to default."
            : "Color del panel restablecido al predeterminado.";
        activeView.setState({ panel: snapshotPanel(doc), notice: nextNotice });
        if (activeView.message?.editable) {
          await V2Adaptive.executeWithFallback(activeView, (p) => activeView.message.edit(p)).catch(() => {});
        }
        return false;
      },
      clear: async ({ setState }) => {
        const doc = await ReactionRolePanel.findOne({ guildId: guild.id, panelId: initialPanel.panelId });
        if (!doc) return false;
        doc.entries = [];
        await doc.save();
        setState({
          panel: snapshotPanel(doc),
          notice: isEn ? "All roles removed from this panel." : "Se vaciaron los roles del panel.",
        });
      },
    },
  });

  await view.send(ctx);
}

function normalizeEmojiKey(emoji) {
  if (!emoji) return "";
  if (typeof emoji === "string") return emoji.trim();
  if (emoji.id) return `<${emoji.animated ? "a" : ""}:${emoji.name}:${emoji.id}>`;
  return emoji.name ?? "";
}

async function applyPanelRoleAction({ client, guild, member, panel, entry, isAddIntent = null }) {
  const me = await fetchBotMember(guild);
  const role = guild.roles.cache.get(entry.roleId);
  if (!canBotManageRole(me, role)) {
    return { error: "hierarchy" };
  }

  const hasRole = member.roles.cache.has(role.id);
  const shouldAdd = isAddIntent !== null ? isAddIntent : !hasRole;

  if (panel.mode === "verify" && !shouldAdd) {
    return { unchanged: true, action: "verify" };
  }

  if (shouldAdd) {
    if (panel.mode === "unique") {
      for (const sibling of panel.entries) {
        if (sibling.roleId !== role.id && member.roles.cache.has(sibling.roleId)) {
          const sibRole = guild.roles.cache.get(sibling.roleId);
          if (sibRole && sibRole.position < me.roles.highest.position) {
            await member.roles.remove(sibRole, "Reaction Role (modo único)").catch(() => {});
          }
        }
      }
    }

    if (panel.mode === "temp" && panel.durationMs > 0) {
      const expiresAt = await grantTempRole({
        client,
        guild,
        member,
        role,
        durationMs: panel.durationMs,
        source: `reaction:${panel.panelId}`,
      });
      return { action: "added_temp", role, expiresAt };
    }

    if (!hasRole) {
      await member.roles.add(role, `Reaction Role (${panel.panelId})`);
    }
    return { action: "added", role };
  }

  if (hasRole) {
    await member.roles.remove(role, `Reaction Role (${panel.panelId})`);
  }
  if (panel.mode === "temp") {
    const key = tempRoleKey(guild.id, member.id, role.id);
    clearTimerMap(tempRoleTimers, key);
    if (isDbReady()) {
      await TempRole.deleteOne({ guildId: guild.id, userId: member.id, roleId: role.id }).catch(() => {});
    }
  }
  return { action: "removed", role };
}

async function handleEmojiReactionRole(bot, reaction, user, isAdding) {
  if (!user || user.bot || !reaction?.message?.guildId) return;
  if (!isDbReady()) return;

  try {
    if (reaction.partial) await reaction.fetch().catch(() => {});
    const message = reaction.message;
    if (message?.partial) await message.fetch().catch(() => {});
    const panel = await ReactionRolePanel.findOne({ messageId: message.id })
      .lean()
      .catch(() => null);
    if (!panel?.entries?.length) return;

    const emojiStr = normalizeEmojiKey(reaction.emoji);
    const entry = panel.entries.find(
      (e) => e.emoji && (e.emoji === emojiStr || e.emoji === reaction.emoji?.name || e.emoji === reaction.emoji?.id)
    );
    if (!entry) return;

    const guild = message.guild ?? bot?.guilds?.cache?.get?.(message.guildId);
    if (!guild) return;
    const member = await guild.members.fetch(user.id).catch(() => null);
    if (!member) return;

    const res = await applyPanelRoleAction({
      client: bot ?? guild.client,
      guild,
      member,
      panel,
      entry,
      isAddIntent: isAdding,
    });
    if (res.action === "added_temp" || res.action === "added") {
      await logAction(guild, {
        title: "Rol por reacción asignado",
        fields: [
          { name: "Usuario", value: `${user.tag || user.username} (\`${user.id}\`)`, inline: true },
          { name: "Rol", value: `<@&${entry.roleId}>`, inline: true },
        ],
      }).catch(() => {});
    }
  } catch (err) {
    log.warn("Error procesando reaction role", { err: err?.message });
  }
}

module.exports = {
  MAX_PANELS_PER_GUILD,
  MAX_ROLES_PER_GUILD,
  grantTempRole,
  revokeTempRole,
  restoreTempRoles,
  stopTempRoleTimers,
  getSchedulerStats,
  buildReactionRolePanelPayload,
  parseBulkReactionRolesText,
  publishReactionRolePanel,
  buildReactionRoleBuilderCard,
  sendReactionRoleBuilderView,
  applyPanelRoleAction,
  handleEmojiReactionRole,
};
