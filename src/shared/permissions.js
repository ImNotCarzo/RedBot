const { PermissionFlagsBits } = require("discord.js");
const { memberHasRole } = require("./utils");

/**
 * Devuelve el GuildMember del bot en el contexto dado, si está disponible.
 */
function resolveBotMember(ctx) {
  return (
    ctx?.me ??
    ctx?.guild?.members?.me ??
    ctx?.guild?.members?.cache?.get?.(ctx?.client?.user?.id ?? ctx?.bot?.user?.id) ??
    null
  );
}

/**
 * Comprueba si el rol puede ser editado por el bot y por el moderador que ejecuta la acción.
 * Devuelve un mensaje de error en español (traducible por i18n) o null si es válido.
 */
function roleHierarchyCheck(ctx, role) {
  if (!ctx?.guild) return "Este comando solo funciona en servidores";
  if (!role) return "Rol no encontrado";
  if (role.managed) return "Ese rol lo gestiona un bot o integración y Discord no deja editarlo.";
  if (role.id === ctx.guild.id) return "No puedo editar el rol @everyone";
  const botMember = resolveBotMember(ctx);
  const botHighest = botMember?.roles?.highest?.position ?? 0;
  if (role.position >= botHighest) return "No puedo tocar ese rol: está igual o por encima de mi rol más alto.";
  const isOwner = ctx.member?.id === ctx.guild.ownerId;
  if (!isOwner) {
    const userHighest = ctx.member?.roles?.highest?.position ?? -1;
    if (userHighest === -1 || role.position >= userHighest) {
      return "No puedes tocar ese rol: está igual o por encima de tu rol más alto.";
    }
  }
  return null;
}

/**
 * Comprueba si `ctx.member` puede moderar a `target` según la jerarquía de roles.
 * El dueño del servidor siempre puede; el resto necesita un rol más alto que el objetivo.
 */
function canManageMemberByHierarchy(ctx, target) {
  if (!ctx?.member) return false;
  if (ctx.guild?.ownerId && ctx.member.id === ctx.guild.ownerId) return true;
  const modHighest = ctx.member.roles?.highest?.position;
  const targetHighest = target?.roles?.highest?.position;
  if (typeof modHighest !== "number" || typeof targetHighest !== "number") return false;
  return targetHighest < modHighest;
}

/**
 * Devuelve true si el miembro es dueño del servidor o tiene alguno de los permisos indicados.
 */
function isOwnerOrHasAnyPermission(ctx, permissions = []) {
  if (!ctx?.member) return false;
  if (ctx.guild?.ownerId && ctx.member.id === ctx.guild.ownerId) return true;
  const memberPermissions = ctx.memberPermissions ?? ctx.member?.permissions;
  return permissions.some((flag) => Boolean(memberPermissions?.has?.(flag)));
}

/**
 * Equipo de soporte de tickets: permiso ManageChannels o rol de soporte configurado.
 * Acepta tanto `ctx.member` (comandos) como `ctx.memberPermissions` (interacciones).
 */
function isTicketStaff(ctx, cfg) {
  const memberPermissions = ctx?.memberPermissions ?? ctx?.member?.permissions;
  return Boolean(
    memberPermissions?.has?.(PermissionFlagsBits.ManageChannels) ||
    (cfg?.supportRoleId && memberHasRole(ctx?.member, cfg.supportRoleId))
  );
}

module.exports = {
  roleHierarchyCheck,
  canManageMemberByHierarchy,
  isOwnerOrHasAnyPermission,
  isTicketStaff,
};
