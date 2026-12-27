const { PermissionFlagsBits } = require("discord.js");
const { InteractionBuilder, Interactions } = require("gralonium");
const { resolveContextLang, getBotColorInt } = require("../../src/guild");
const { runWithGuildContext } = require("../../src/i18n");
const { isOwnerOrHasAnyPermission } = require("../../src/shared/permissions");
const { replyInteractionEphemeral } = require("../../src/shared/ui");
const { cancelBulkRoleOp } = require("../slash/role");

const data = {
  data: new InteractionBuilder({
    name: "bulkRoleCancel",
    type: Interactions.Button,
    prefix: "bulkrole_cancel:",
    description: "Cancela una operación masiva de roles en curso",
    as_command: false,
  }),
  async code(_bot, interaction) {
    const parts = String(interaction.customId ?? "").split(":");
    const guildId = parts[1] ?? "";
    const roleId = parts[2] ?? "";

    const [lang, accentColor] = await Promise.all([
      resolveContextLang({
        guildId: interaction.guildId ?? null,
        userId: interaction.user?.id ?? null,
        locale: interaction.locale ?? interaction.guildLocale ?? null,
      }).catch(() => "es"),
      interaction.guildId ? getBotColorInt(interaction.guildId).catch(() => null) : Promise.resolve(null),
    ]);

    return runWithGuildContext({ lang, accentColor }, async () => {
      const isEn = lang === "en";
      if (!interaction.guildId || !interaction.guild) {
        return replyInteractionEphemeral(
          interaction,
          isEn ? "This action only works in servers." : "Esta acción solo funciona en servidores."
        );
      }
      if (!guildId || !roleId || guildId !== interaction.guildId) {
        return replyInteractionEphemeral(
          interaction,
          isEn
            ? "Could not identify the bulk operation to cancel."
            : "No pude identificar la operación masiva a cancelar."
        );
      }

      const allowed = isOwnerOrHasAnyPermission(
        {
          guild: interaction.guild,
          member: interaction.member,
          memberPermissions: interaction.memberPermissions,
        },
        [PermissionFlagsBits.Administrator]
      );
      if (!allowed) {
        return replyInteractionEphemeral(
          interaction,
          isEn
            ? "Only administrators can cancel a bulk role operation."
            : "Solo los administradores pueden cancelar una operación masiva de roles."
        );
      }

      const cancelled = cancelBulkRoleOp(guildId, roleId);
      return replyInteractionEphemeral(
        interaction,
        cancelled
          ? isEn
            ? "Cancelling the bulk role operation..."
            : "Cancelando la operación masiva de roles..."
          : isEn
            ? "There is no active bulk role operation for this role."
            : "No hay ninguna operación masiva activa para este rol."
      );
    });
  },
};

module.exports = { data };
