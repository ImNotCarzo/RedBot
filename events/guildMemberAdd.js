const { dispatchAutoRules } = require("../src/automation");
const { sendWelcomeOrGoodbye, trackMemberJoinInvite } = require("../src/community");
const { JoinRole } = require("../src/database");
const { Logger } = require("../src/runtime");
const { fetchBotMember } = require("../src/shared/utils");
const log = new Logger("EVENT_GUILD_MEMBER_ADD");

const event = {
  name: "guildMemberAdd",
  once: false,
  async code(_bot, member) {
    if (!member?.guild?.id || !member?.user) return;

    const guildId = member.guild.id;
    const userId = member.user.id;

    const inviteInfo = await trackMemberJoinInvite(member).catch(() => null);
    await sendWelcomeOrGoodbye(member, "welcome", inviteInfo).catch(() => {});
    await dispatchAutoRules("member_join", { guild: member.guild, member }).catch(() => {});

    const config = await JoinRole.findOne({ guildId })
      .lean()
      .catch(() => null);
    if (!config) return;

    if (config.ignoreBots && member.user.bot) return;

    const role = member.guild.roles.cache.get(config.roleId);
    if (!role) {
      if (member.guild.available && member.guild.roles.cache.size > 0) {
        await JoinRole.deleteOne({ guildId }).catch((err) => {
          log.warn("No se pudo limpiar configuración de rol automático inválida", {
            event: "guildMemberAdd",
            guildId,
            roleId: config.roleId,
            err: err?.message ?? String(err),
          });
        });
      }
      return;
    }

    const me = await fetchBotMember(member.guild);
    if (!me?.permissions?.has("ManageRoles")) {
      log.warn("Sin permisos para asignar rol automático", {
        event: "guildMemberAdd",
        guildId,
        userId,
        roleId: role.id,
      });
      return;
    }
    if (role.position >= me.roles.highest.position) {
      log.warn("Rol automático por encima de la jerarquía del bot", {
        event: "guildMemberAdd",
        guildId,
        userId,
        roleId: role.id,
      });
      return;
    }

    await member.roles.add(role, "Rol automático al unirse").catch((err) => {
      log.error("Error al asignar rol automático", {
        event: "guildMemberAdd",
        guildId,
        userId,
        roleId: role.id,
        err: err?.message ?? String(err),
      });
    });
  },
};

module.exports = { data: event };
