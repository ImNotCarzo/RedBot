const { MessageFlags } = require("discord.js");
const { InteractionBuilder, Interactions } = require("gralonium");
const { ReactionRolePanel } = require("../../src/database");
const { getLang, getBotColorInt } = require("../../src/guild");
const { runWithGuildContext } = require("../../src/i18n");
const { applyPanelRoleAction } = require("../../src/reactionRoles");
const { replyInteractionEphemeral } = require("../../src/shared/ui");

const data = {
  data: new InteractionBuilder({
    name: "reactionRoles",
    type: Interactions.Button,
    prefix: "rr:",
    description: "Gestiona botones de roles por reacción",
    as_command: false,
  }),
  async code(bot, interaction) {
    if (!interaction?.guildId || !interaction.guild) return;
    const parts = String(interaction.customId ?? "").split(":");
    const panelId = parts[1];
    const entryKey = parts[2];
    if (!panelId || !entryKey) return;

    const [lang, accentColor] = await Promise.all([
      getLang(interaction.guildId).catch(() => "es"),
      getBotColorInt(interaction.guildId).catch(() => null),
    ]);
    return runWithGuildContext({ lang, accentColor }, async () => {
      const isEn = lang === "en";
      await interaction.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});

      const panel = await ReactionRolePanel.findOne({ guildId: interaction.guildId, panelId }).lean().catch(() => null);
      const entry = panel?.entries?.find((e) => e.key === entryKey);
      if (!panel || !entry) {
        return replyInteractionEphemeral(interaction, isEn ? "This role panel or button no longer exists." : "Este panel o botón de rol ya no existe.");
      }

      const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
      if (!member) {
        return replyInteractionEphemeral(interaction, isEn ? "Could not resolve your server member profile." : "No pude verificar tu perfil en este servidor.");
      }

      const res = await applyPanelRoleAction({
        client: bot ?? interaction.client,
        guild: interaction.guild,
        member,
        panel,
        entry,
      });

      if (res.error === "hierarchy") {
        return replyInteractionEphemeral(
          interaction,
          isEn
            ? "I can't give you that role: I'm missing permissions or it's above my highest role."
            : "No puedo darte ese rol: me falta permiso o está por encima de mi rol."
        );
      }

      if (res.error) {
        return replyInteractionEphemeral(
          interaction,
          isEn ? "Couldn't change your role right now. Try again." : "No pude cambiar tu rol ahora mismo. Intenta otra vez."
        );
      }

      if (res.action === "verify") {
        return replyInteractionEphemeral(interaction, isEn ? `You already have <@&${entry.roleId}>.` : `Ya tienes <@&${entry.roleId}>.`);
      }

      if (res.action === "added_temp") {
        const ts = Math.floor(new Date(res.expiresAt).getTime() / 1000);
        return replyInteractionEphemeral(
          interaction,
          isEn
            ? `Added temporary role <@&${entry.roleId}> (expires <t:${ts}:R>).`
            : `Rol temporal <@&${entry.roleId}> añadido (expira <t:${ts}:R>).`
        );
      }

      const msg = res.action === "added"
        ? (isEn ? `Role <@&${entry.roleId}> added.` : `Rol <@&${entry.roleId}> añadido.`)
        : (isEn ? `Role <@&${entry.roleId}> removed.` : `Rol <@&${entry.roleId}> quitado.`);

      return replyInteractionEphemeral(interaction, msg);
    });
  },
};

module.exports = { data };
