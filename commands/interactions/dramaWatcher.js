const { MessageFlags, PermissionFlagsBits } = require("discord.js");
const { ComponentsV2Builder, createPersistentRouter } = require("gralonium");
const { buildIncidentActionsModal, applyIncidentActionsFromModal } = require("../../src/automodAi");
const { GREEN } = require("../../src/config");
const { getLang, getBotColorInt } = require("../../src/guild");
const { runWithGuildContext } = require("../../src/i18n");
const { executeDramaAction } = require("../../src/moderationExtra");
const { replyInteractionEphemeral } = require("../../src/shared/ui");
const { fetchBotMember } = require("../../src/shared/utils");

async function handleDramaIncident(ctx) {
  const { interaction, guild, user } = ctx;
  const [lang, accentColor] = await Promise.all([
    getLang(guild.id).catch(() => "es"),
    getBotColorInt(guild.id).catch(() => null),
  ]);
  return runWithGuildContext({ lang, accentColor }, async () => {
    const isEn = lang === "en";
    const perms = interaction.memberPermissions ?? interaction.member?.permissions;
    const canManage =
      user?.id === guild.ownerId ||
      perms?.has?.(PermissionFlagsBits.ManageGuild) ||
      perms?.has?.(PermissionFlagsBits.Administrator);
    if (!canManage) {
      return replyInteractionEphemeral(
        interaction,
        isEn
          ? "You need Manage Server permission to use Security Actions."
          : "Necesitas el permiso **Administrar servidor** para usar Seguridad."
      );
    }
    const me = await fetchBotMember(guild);
    if (!me?.permissions?.has?.(PermissionFlagsBits.ManageGuild)) {
      return replyInteractionEphemeral(
        interaction,
        isEn
          ? "I need Manage Server permission to pause invites or DMs."
          : "Necesito el permiso **Administrar servidor** para pausar invitaciones o DMs."
      );
    }

    const modalId = `drama_incident:${guild.id}:${interaction.id}`;
    await interaction.showModal(buildIncidentActionsModal(modalId, guild, lang));

    const submitted = await interaction
      .awaitModalSubmit({
        time: 2 * 60_000,
        filter: (i) => i.customId === modalId && i.user.id === user.id,
      })
      .catch(() => null);
    if (!submitted) return;

    await submitted.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});
    try {
      const res = await applyIncidentActionsFromModal({
        submitted,
        guild,
        moderator: user,
      });
      const invText = res.invitesDisabledUntil
        ? `Pausadas hasta <t:${Math.floor(new Date(res.invitesDisabledUntil).getTime() / 1000)}:R>`
        : "Activas (normal)";
      const dmText = res.dmsDisabledUntil
        ? `Pausados hasta <t:${Math.floor(new Date(res.dmsDisabledUntil).getTime() / 1000)}:R>`
        : "Activos (normal)";

      await replyInteractionEphemeral(
        submitted,
        ComponentsV2Builder.card({
          title: res.cleared ? "Seguridad restaurada" : "Protecciones de seguridad actualizadas",
          fields: [
            ["Invitaciones", invText],
            ["DMs de miembros", dmText],
          ],
          color: GREEN,
        })
      );
    } catch {
      await replyInteractionEphemeral(
        submitted,
        isEn
          ? "Could not update server security incident actions."
          : "No pude actualizar las medidas de seguridad del servidor."
      );
    }
  });
}

async function handleDramaSanction(ctx) {
  const { interaction, guild, user, action, args } = ctx;
  const targetId = args?.targetId;
  if (!action || !targetId) return;

  const [lang, accentColor] = await Promise.all([
    getLang(guild.id).catch(() => "es"),
    getBotColorInt(guild.id).catch(() => null),
  ]);
  return runWithGuildContext({ lang, accentColor }, async () => {
    const isEn = lang === "en";
    await interaction.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});

    try {
      const modMember =
        (interaction.member?.roles?.highest ? interaction.member : null) ??
        (await guild.members.fetch(user.id).catch(() => null));
      if (!modMember) {
        return replyInteractionEphemeral(
          interaction,
          isEn ? "Could not verify your server permissions." : "No pude verificar tus permisos en el servidor."
        );
      }

      const res = await executeDramaAction({
        guild,
        modMember,
        modUser: user,
        targetId,
        action,
        message: interaction.message,
      });

      if (res.error === "no_perm") {
        return replyInteractionEphemeral(
          interaction,
          isEn ? "You don't have permission to execute that sanction." : "No tienes permisos para ejecutar esa sanción."
        );
      }
      if (res.error === "not_found") {
        return replyInteractionEphemeral(
          interaction,
          isEn ? "That user is no longer in the server." : "Ese usuario ya no está en el servidor."
        );
      }
      if (res.error === "hierarchy" || res.error === "bot_hierarchy") {
        return replyInteractionEphemeral(
          interaction,
          isEn
            ? "Role hierarchy prevents acting on that member."
            : "La jerarquía de roles impide actuar sobre ese usuario."
        );
      }
      if (res.error === "in_progress") {
        return replyInteractionEphemeral(
          interaction,
          isEn
            ? "Someone is already applying an action on this alert. Wait a second."
            : "Ya hay alguien aplicando una acción en esta alerta. Espera un segundo."
        );
      }
      if (res.error === "invalid_action") {
        return replyInteractionEphemeral(interaction, isEn ? "Invalid action." : "Acción inválida.");
      }
      if (!res.ok) {
        return replyInteractionEphemeral(
          interaction,
          isEn ? "Could not apply the sanction." : "No se pudo aplicar la sanción."
        );
      }

      return interaction.deleteReply().catch(() => {});
    } catch {
      return replyInteractionEphemeral(
        interaction,
        isEn ? "An error occurred while applying the sanction." : "Ocurrió un error al aplicar la sanción."
      );
    }
  });
}

const router = createPersistentRouter("drama", {
  guildOnly: true,
  inFlight: false,
});

router.on("incident", { schema: ["targetId:snowflake"] }, handleDramaIncident);
for (const act of ["ban", "kick", "mute", "warn", "ignore"]) {
  router.on(act, { schema: ["targetId:snowflake"] }, handleDramaSanction);
}

router.code = (bot, interaction) => router.handle(interaction, bot);

module.exports = { data: router };
