const { EmbedBuilder, ModalBuilder } = require("discord.js");

const STRINGS = {
  es: {
    "error.guild_only": "Este comando solo se puede usar en servidores",
    "error.not_owner": "Este comando solo puede ser utilizado por el dueño del bot",
    "error.missing_perm": "No tienes permisos para usar este comando, necesitas: `{perms}`",
    "error.missing_bot_perm": "No tengo permisos suficientes en este canal, necesito: `{perms}`",
    "error.missing_channel_perm": "No tienes permisos en este canal, necesitas: `{perms}`",
    "error.only_ids": "Este comando solo lo pueden usar usuarios específicos",
    "error.cooldown": "Espera `{secs}s` antes de volver a usar este comando",
    "error.missing_param": "Falta el parámetro requerido: `{param}`",
    "error.not_nsfw": "Este comando solo se puede usar en canales NSFW",
    "error.wrong_channel_type": "No puedes usar este comando en este tipo de canal",
    "error.invalid_member": "No encontré ese usuario en el servidor",
    "error.invalid_channel": "No encontré ese canal",
    "error.invalid_role": "No encontré ese rol",
    "error.invalid_param": "Parámetro inválido: `{detail}`",
    "error.unknown_command": "Ocurrió un error desconocido con el comando",
    "error.internal": "Ocurrió un error interno al ejecutar el comando.",

    "lang.updated": "Idioma del servidor cambiado a **Español** (`es`).",
    "lang.no_perm": "Necesitas el permiso **Administrar servidor** para cambiar el idioma.",

    "welcome.title": "¡Hola! Soy RedBot",
    "welcome.desc": "Detecté la región del servidor y configuré el idioma inicial automáticamente. Puedes cambiarlo en cualquier momento con los botones de abajo o usando `/util setlang`.\n\nHello! I configured the initial language from your server locale. You can switch anytime below or with `/util setlang`.",
    "welcome.current": "Idioma actual",
    "welcome.btn_es": "Español",
    "welcome.btn_en": "English",

    "reminders.title": "Tus recordatorios activos",
    "reminders.empty": "No tienes recordatorios activos.",
    "reminders.select_placeholder": "Selecciona un recordatorio para cancelar",
    "reminders.cancel_all": "Cancelar todos",

    "setup.lang_label": "Idioma",
    "setup.warn_auto_label": "Auto-mute por warns",
    "setup.warn_auto_off": "Desactivado",
    "setup.warn_auto_val": "{count} warns → {duration}",
    "setup.btn_lang": "Idioma: {lang}",
    "setup.btn_warn_auto": "Auto-mute warns",

    "warn.auto_muted": "Auto-moderación: usuario silenciado {duration} al alcanzar {count} advertencias.",

    "passive.ban_add": "Baneo detectado (Audit)",
    "passive.ban_remove": "Desbaneo detectado (Audit)",
    "passive.member_leave": "Miembro salió / expulsado",
    "passive.channel_delete": "Canal eliminado",
    "passive.role_delete": "Rol eliminado",
    "passive.target": "Objetivo",
    "passive.executor": "Moderador",
    "passive.reason": "Razón",
    "passive.no_reason": "Sin razón especificada",
    "passive.unknown": "Desconocido",
  },
  en: {
    "error.guild_only": "This command can only be used in servers",
    "error.not_owner": "This command can only be used by the bot owner",
    "error.missing_perm": "You don't have permission to use this command, required: `{perms}`",
    "error.missing_bot_perm": "I don't have enough permissions in this channel, I need: `{perms}`",
    "error.missing_channel_perm": "You don't have permission in this channel, required: `{perms}`",
    "error.only_ids": "This command can only be used by specific users",
    "error.cooldown": "Wait `{secs}s` before using this command again",
    "error.missing_param": "Missing required parameter: `{param}`",
    "error.not_nsfw": "This command can only be used in NSFW channels",
    "error.wrong_channel_type": "You cannot use this command in this channel type",
    "error.invalid_member": "I couldn't find that user in the server",
    "error.invalid_channel": "I couldn't find that channel",
    "error.invalid_role": "I couldn't find that role",
    "error.invalid_param": "Invalid parameter: `{detail}`",
    "error.unknown_command": "An unknown error occurred with this command",
    "error.internal": "An internal error occurred while running the command.",

    "lang.updated": "Server language changed to **English** (`en`).",
    "lang.no_perm": "You need the **Manage Server** permission to change the language.",

    "welcome.title": "Hi! I'm RedBot",
    "welcome.desc": "I detected your server locale and set the initial language automatically. You can switch anytime using the buttons below or `/util setlang`.\n\n¡Hola! Configuré el idioma inicial según tu servidor. Puedes cambiarlo abajo o con `/util setlang`.",
    "welcome.current": "Current language",
    "welcome.btn_es": "Español",
    "welcome.btn_en": "English",

    "reminders.title": "Your active reminders",
    "reminders.empty": "You don't have any active reminders.",
    "reminders.select_placeholder": "Select a reminder to cancel",
    "reminders.cancel_all": "Cancel all",

    "setup.lang_label": "Language",
    "setup.warn_auto_label": "Warn auto-mute",
    "setup.warn_auto_off": "Disabled",
    "setup.warn_auto_val": "{count} warns → {duration}",
    "setup.btn_lang": "Language: {lang}",
    "setup.btn_warn_auto": "Warn auto-mute",

    "warn.auto_muted": "Auto-moderation: user timed out for {duration} after reaching {count} warnings.",

    "passive.ban_add": "Ban detected (Audit)",
    "passive.ban_remove": "Unban detected (Audit)",
    "passive.member_leave": "Member left / kicked",
    "passive.channel_delete": "Channel deleted",
    "passive.role_delete": "Role deleted",
    "passive.target": "Target",
    "passive.executor": "Moderator",
    "passive.reason": "Reason",
    "passive.no_reason": "No reason provided",
    "passive.unknown": "Unknown",
  },
};

const { AsyncLocalStorage } = require("async_hooks");

const langStorage = new AsyncLocalStorage();
const themeStorage = new AsyncLocalStorage();
const DEFAULT_RED_INT = 0xff383d; // 16726077

function normalizeLang(lang) {
  return String(lang || "").toLowerCase().startsWith("en") ? "en" : "es";
}

function detectLocaleLang(locale) {
  const raw = String(locale || "").toLowerCase().trim();
  if (!raw) return "es";
  return raw.startsWith("es") ? "es" : "en";
}

function t(lang, key, vars = {}) {
  const resolved = normalizeLang(lang);
  const template = STRINGS[resolved]?.[key] ?? STRINGS.es[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}

function getCurrentLang() {
  return langStorage.getStore() || "es";
}

function runWithLang(lang, fn) {
  return langStorage.run(normalizeLang(lang), fn);
}

function parseHexColorInt(input) {
  if (typeof input === "number" && Number.isInteger(input) && input >= 0 && input <= 0xffffff) {
    return input;
  }
  if (typeof input !== "string") return null;
  let hex = input.trim().replace(/^(?:#|0x)/i, "");
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  }
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
  return parseInt(hex, 16);
}

function getCurrentAccentColor() {
  const val = themeStorage.getStore();
  return Number.isInteger(val) ? val : null;
}

function runWithTheme(accentColor, fn) {
  const intColor = parseHexColorInt(accentColor);
  return themeStorage.run(intColor, fn);
}

function runWithGuildContext({ lang = "es", accentColor = null } = {}, fn) {
  return runWithLang(lang, () => runWithTheme(accentColor, fn));
}

const EXACT_ES_TO_EN = {
  // Common / Runtime / Errors
  "Este comando solo funciona en servidores": "This command only works in servers",
  "Este comando solo se puede usar en servidores": "This command can only be used in servers",
  "Invítame": "Invite me",
  "No es tu comando": "This is not your command",
  "No puedes usar este menú": "You cannot use this menu",
  "No puedes usar estos botones": "You cannot use these buttons",
  "No encontré a ese usuario": "Could not find that user",
  "No pude encontrar al usuario": "Could not find that user",
  "Faltan parámetros requeridos para ejecutar este comando.": "Missing required parameters to run this command.",
  "Ocurrió un error ejecutando el comando": "An error occurred while running the command",
  "Ocurrió un error procesando la acción": "An error occurred while processing this action",
  "Error al obtener la información": "Failed to fetch bot information",
  "Moderador": "Moderator",
  "Enviados": "Sent",
  "Fallidos": "Failed",
  "Título": "Title",
  "Texto": "Text",
  "Filtros": "Filters",
  "DM masivo enviado": "Mass DM sent",
  "No tienes permisos para usar este comando, necesitas: `Administrator`": "You don't have permission to use this command, you need: `Administrator`",
  "Ya hay un DM masivo en curso en este servidor, espera a que termine": "A mass DM is already in progress in this server, wait for it to finish",
  "**Usos:**": "**Usage:**",
  "# Básico": "# Basic",
  "# Con imagen por URL o adjunto": "# With image via URL or attachment",
  "# Solo a un rol": "# Only to a role",
  "# Excluir un rol": "# Exclude a role",
  "# Excluir un usuario": "# Exclude a user",
  "# Todo combinado": "# All combined",

  // Setup & Server panels
  "Configuración del servidor": "Server configuration",
  "Prefijo": "Prefix",
  "Canal de logs": "Logs channel",
  "Rol automático": "Auto-role",
  "Desactivado": "Disabled",
  "desactivado": "disabled",
  "activado": "enabled",
  "Seleccionar canal de logs...": "Select logs channel...",
  "Seleccionar rol automático al entrar...": "Select auto-role on join...",
  "Autorole: Ignora bots": "Autorole: Ignores bots",
  "Autorole: Incluye bots": "Autorole: Includes bots",
  "Quitar logs": "Remove logs",
  "Quitar autorole": "Remove autorole",
  "Perfil del bot": "Bot profile",
  "Cambiar prefijo": "Change prefix",
  "Nuevo prefijo (1 a 3 caracteres)": "New prefix (1 to 3 characters)",
  "El canal debe ser de texto": "The channel must be a text channel",
  "No puedes seleccionar `@everyone`": "You cannot select `@everyone`",
  "Ese rol es gestionado por una integración y no se puede asignar": "That role is managed by an integration and cannot be assigned",
  "Ese rol es igual o superior a mi rol más alto": "That role is equal to or higher than my highest role",
  "Rol join configurado": "Join role configured",
  "Rol": "Role",
  "Ignorar bots": "Ignore bots",
  "Rol automático al entrar desactivado": "Auto-role on join disabled",
  "El prefix no puede tener más de 3 caracteres": "The prefix cannot exceed 3 characters",

  // Custombot / Server info / History
  "Perfil en el servidor": "Server profile",
  "Apodo": "Nickname",
  "Avatar del servidor": "Server avatar",
  "Banner del servidor": "Server banner",
  "Personalizado": "Custom",
  "Sin apodo": "No nickname",
  "Biografía": "Bio",
  "Dejar vacío para no cambiar": "Leave blank to keep current",
  "Editar perfil": "Edit profile",
  "No cambió nada": "Nothing changed",
  "Cambios aplicados": "Changes applied",
  "Por Defecto": "Default",
  "Por defecto": "Default",
  "Nuevo": "New",
  "Perfil del bot actualizado": "Bot profile updated",
  "Cambios": "Changes",
  "Perfil del bot restablecido": "Bot profile reset",
  "Campo": "Field",
  "No se pudo actualizar el perfil del bot": "Could not update the bot profile",
  "No se pudo restablecer el perfil del bot": "Could not reset the bot profile",
  "No se pudo abrir el panel de configuración": "Could not open the setup panel",
  "Debes proporcionar al menos una opción para actualizar": "You must provide at least one option to update",
  "Campo inválido. Usa: `todo`, `avatar`, `banner`, `biografia` o `apodo`": "Invalid field. Use: `todo`, `avatar`, `banner`, `biografia`, or `apodo`",
  "Necesito el permiso **Cambiar apodo** (`ChangeNickname`) para modificar mi apodo en este servidor": "I need the **Change Nickname** (`ChangeNickname`) permission to change my nickname in this server",
  "Necesito el permiso **Cambiar apodo** (`ChangeNickname`) para restablecer mi apodo en este servidor": "I need the **Change Nickname** (`ChangeNickname`) permission to reset my nickname in this server",
  "Intenta de nuevo en unos minutos.": "Try again in a few minutes.",
  "No tengo permisos suficientes en este servidor.": "I don't have enough permissions in this server.",
  "Todo (avatar, banner, biografía y apodo)": "All (avatar, banner, bio, and nickname)",
  "Todo (avatar, banner, biografía, apodo y color)": "All (avatar, banner, bio, nickname, and color)",
  "Campo inválido. Usa: `todo`, `avatar`, `banner`, `biografia`, `apodo` o `color`": "Invalid field. Use: `todo`, `avatar`, `banner`, `biografia`, `apodo`, or `color`",
  "Color del bot": "Bot color",
  "Color: Por Defecto": "Color: Default",
  "Por defecto (#FF383D)": "Default (#FF383D)",
  "Ej: #5865f2 (vacío para no cambiar)": "E.g. #5865f2 (leave empty to keep)",
  "Color inválido. Usa formato hex (ej: `#5865f2`)": "Invalid color. Use hex format (e.g. `#5865f2`)",
  // Dashboard API errors
  "Rol inválido.": "Invalid role.",
  "Rol inválido o gestionado por integración.": "Invalid or managed role.",
  "Ese rol es igual o superior al rol más alto de RedBot.": "That role is equal to or higher than RedBot's highest role.",
  "No puedes configurar un rol igual o superior a tu rol más alto.": "You cannot configure a role equal to or higher than your highest role.",
  "Prefijo inválido (1 a 3 caracteres sin espacios).": "Invalid prefix (1-3 non-space characters).",
  "Idioma inválido.": "Invalid language.",
  "Color del bot inválido (usa hex #RRGGBB o null).": "Invalid botColor (use #RRGGBB hex or null).",
  "Canal de Drama Watcher inválido.": "Invalid dramaChannelId",
  "Canal de bienvenidas inválido.": "Invalid welcome channelId",
  "Canal de despedidas inválido.": "Invalid goodbye channelId",
  "Canal de cumpleaños inválido.": "Invalid birthday channelId",
  "Acción de AutoMod inválida.": "Invalid AutoMod action.",
  "Duración de mute inválida (1m - 28d).": "Invalid muteMs (1m - 28d).",
  "ID de panel inválido (usa letras, números, - o _).": "Invalid panelId (use letters, numbers, - or _).",
  "Duración de rol temporal inválida (1m - 28d).": "Invalid temporary role duration (1m - 28d).",
  "ID de canal inválido": "Invalid channelId",
  "Añade al menos un rol antes de publicar.": "Add at least one role before publishing.",
  "Panel no encontrado": "Panel not found",
  "Nombre de plantilla inválido.": "Invalid template name.",
  "Las URLs de imagen y miniatura deben empezar con http:// o https://.": "Image and thumbnail URLs must start with http:// or https://.",
  "Indica al menos un título, descripción o imagen.": "Provide at least a title, description, or image.",
  "Plantilla no encontrada": "Template not found",
  "No encontrado": "Not found",
  "No se pudo enviar el embed a ese canal (revisa permisos).": "Could not send embed to that channel (check permissions).",
  "Identificador inválido": "Invalid identifier",
  "Límite de tasa en Discord alcanzado. Intenta de nuevo en unos minutos.": "Discord rate limit reached. Try again in a few minutes.",
  "RedBot no tiene permisos para actualizar su perfil en el servidor.": "RedBot lacks permissions to update its server profile.",
  "No se pudo actualizar el perfil del bot en Discord.": "Could not update bot profile on Discord.",
  "RedBot necesita el permiso Cambiar apodo para actualizar su apodo.": "RedBot needs the Change Nickname permission to update its server nickname.",
  "No se pudo descargar la imagen.": "Could not download avatar image.",
  "No se pudo descargar el banner.": "Could not download banner image.",
  "Imagen inválida o superior a 8 MB para el avatar.": "Invalid or oversized image for avatar (max 8 MB).",
  "Imagen inválida o superior a 8 MB para el banner.": "Invalid or oversized image for banner (max 8 MB).",
  "Disparador inválido.": "Invalid trigger name.",
  "Patrón regex inválido o demasiado pesado.": "Invalid or unsafe regex pattern.",
  "Indica una respuesta o plantilla embed.": "Provide a response text or embed template.",
  "Necesitas el permiso Administrar roles para configurar acciones de rol.": "You need Manage Roles permission to configure role actions.",
  "Plataforma social inválida.": "Invalid social platform.",
  "Cuenta social inválida.": "Invalid social account.",
  "El canal está desconectado ahora mismo.": "Channel is currently offline.",
  "No se pudo consultar la última publicación de la cuenta.": "Could not fetch feed item.",
  "Intervalo de temporizador inválido (1m - 30d).": "Invalid timer interval (1m - 30d).",
  "Indica un mensaje o una plantilla embed.": "Provide a message or embed template.",
  "Ninguno": "None",
  "Bajo": "Low",
  "Medio": "Medium",
  "Alto": "High",
  "Muy alto": "Very high",
  "Dueño": "Owner",
  "No disponible": "Unavailable",
  "Creación": "Created",
  "Tag": "Vanity",
  "Estadísticas": "Statistics",
  "Miembros": "Members",
  "Canales": "Channels",
  "Seguridad": "Security",
  "Verificación": "Verification",
  "Logo": "Icon",
  "Logo del servidor": "Server icon",
  "Roles del servidor": "Server roles",
  "Emojis del servidor": "Server emojis",
  "Información del servidor": "Server information",
  "Navegar...": "Browse...",
  "Este servidor no tiene logo": "This server has no icon",
  "Este servidor no tiene banner": "This server has no banner",
  "Este servidor no tiene emojis": "This server has no emojis",
  "Este servidor no tiene roles": "This server has no roles",
  "No hay roles": "No roles found",
  "No hay historial guardado todavía": "No history saved yet",

  // User & Badges
  "Sin insignias": "No badges",
  "Insignias": "Badges",
  "Cuenta creada": "Account created",
  "Servidor": "Server",
  "Ingreso": "Joined",
  "Etiqueta": "Tag",
  "ID del servidor": "Server ID",
  "Insignia": "Badge",
  "Sin insignia": "No badge",
  "Decoraciones": "Decorations",
  "Decoración de avatar": "Avatar decoration",
  "Activa": "Active",
  "Placa de nombre": "Nameplate",
  "Ver placa": "View nameplate",
  "Información del usuario": "User information",
  "Avatar del usuario": "User avatar",
  "Banner del usuario": "User banner",
  "Roles del usuario": "User roles",
  "Permisos del usuario": "User permissions",
  "Avatar del Servidor": "Server Avatar",
  "Avatar Global": "Global Avatar",
  "Avatar de servidor": "Server avatar",
  "Avatar global": "Global avatar",
  "Banner del Servidor": "Server Banner",
  "Banner Global": "Global Banner",
  "Banner de servidor": "Server banner",
  "Banner global": "Global banner",
  "Tipo de avatar...": "Avatar type...",
  "Tipo de banner...": "Banner type...",
  "Este usuario no tiene banner": "This user has no banner",
  "Este usuario no tiene roles": "This user has no roles",
  "Este usuario no tiene permisos": "This user has no permissions",
  "No se encontraron miembros en el servidor": "No members found in this server",
  "Usuario al azar": "Random user",
  "Seleccionado": "Selected",
  "Rol filtrado": "Filtered role",
  "Abrir imagen": "Open image",
  "Historial": "History",
  "Personal de Discord": "Discord Staff",
  "Servidor Socio": "Discord Partner",
  "Eventos HypeSquad": "HypeSquad Events",
  "Cazador de Errores": "Bug Hunter Level 1",
  "Cazador de Errores (Oro)": "Bug Hunter Level 2",
  "Partidario Inicial de Nitro": "Early Nitro Supporter",
  "Equipo de Discord": "Discord Team",
  "Bot Verificado": "Verified Bot",
  "Desarrollador de Bots Verificado": "Verified Bot Developer",
  "Moderador Certificado": "Certified Moderator",
  "Interacciones HTTP": "HTTP Interactions",
  "Desarrollador Activo": "Active Developer",
  "En Cuarentena": "Quarantined",
  "Colaborador": "Collaborator",
  "Colaborador Restringido": "Restricted Collaborator",

  // Channel
  "Detalle": "Details",
  "No se pudo obtener el canal": "Could not fetch the channel",
  "Desconocido": "Unknown",
  "Tema": "Topic",
  "Posición": "Position",
  "Tipo": "Type",
  "Configuración": "Settings",
  "Voz": "Voice",
  "Categoría": "Category",
  "Anuncios": "Announcements",
  "Foro": "Forum",
  "Escenario": "Stage",
  "Directorio": "Directory",
  "Sí": "Yes",
  "Canal renombrado": "Channel renamed",
  "Antes": "Before",
  "Ahora": "After",
  "No se pudo renombrar el canal": "Could not rename the channel",
  "Canal bloqueado": "Channel locked",
  "No se pudo bloquear el canal": "Could not lock the channel",
  "Canal desbloqueado": "Channel unlocked",
  "No se pudo desbloquear el canal": "Could not unlock the channel",
  "Tiempo inválido. Usa `5s`, `10m`, `1h` o `0` para desactivar. Máximo 6h.": "Invalid duration. Use `5s`, `10m`, `1h`, or `0` to disable. Max 6h.",
  "Slowmode desactivado": "Slowmode disabled",
  "Slowmode establecido": "Slowmode set",
  "Slowmode actualizado": "Slowmode updated",
  "No se pudo cambiar el slowmode": "Could not update slowmode",
  "¿Estás seguro?": "Are you sure?",
  "Al confirmar esta acción, el canal será **borrado** y posteriormente clonado con los mismos permisos": "By confirming this action, the channel will be **deleted** and cloned with the same permissions",
  "Todos los mensajes se borrarán": "All messages will be deleted",
  "Confirmar": "Confirm",
  "Cancelar": "Cancel",
  "Nuke cancelado": "Nuke cancelled",
  "Confirmación expirada": "Confirmation expired",
  "Canal nukeado": "Channel nuked",
  "Nuevo ID": "New ID",
  "Canal nukeado correctamente": "Channel nuked successfully",
  "No se pudo nukear el canal": "Could not nuke the channel",
  "Canal clonado": "Channel cloned",
  "Clon": "Clone",
  "No se pudo clonar el canal": "Could not clone the channel",
  "Acceso concedido": "Access granted",
  "No se pudo dar acceso al usuario": "Could not grant channel access to user",
  "Acceso denegado": "Access denied",
  "No se pudo quitar el acceso al usuario": "Could not remove channel access from user",
  "Canal ocultado": "Channel hidden",
  "No se pudo ocultar el canal": "Could not hide the channel",
  "No hay suficientes mensajes para resumir": "Not enough messages to summarize",
  "No pude generar un resumen": "Could not generate a summary",
  "No pude leer el historial de este canal": "Could not read this channel's history",
  "No hay mensajes borrados recientes en este canal": "No recently deleted messages in this channel",

  // Role
  "Rol no encontrado": "Role not found",
  "No puedo editar roles gestionados por integraciones": "I cannot edit integration-managed roles",
  "No puedo editar el rol @everyone": "I cannot edit the @everyone role",
  "No puedo actuar sobre ese rol porque está por encima del mío": "I cannot act on that role because it is above mine",
  "No puedes gestionar un rol con igual o mayor posición que tu rol más alto": "You cannot manage a role equal to or higher than your highest role",
  "Ya hay una operación masiva ejecutándose para este rol en este servidor.": "A bulk operation is already running for this role in this server.",
  "Añadiendo rol": "Adding role",
  "Quitando rol": "Removing role",
  "Añadidos": "Added",
  "Quitados": "Removed",
  "Procesados": "Processed",
  "Sin color": "No color",
  "Mencionable": "Mentionable",
  "Gestionado": "Managed",
  "Separado": "Hoisted",
  "Información": "Information",
  "Icono del rol": "Role icon",
  "Rol añadido": "Role added",
  "Rol removido": "Role removed",
  "No se pudo asignar el rol": "Could not assign the role",
  "No se pudo quitar el rol": "Could not remove the role",
  "Hoist de rol actualizado": "Role hoist updated",
  "No se pudo cambiar el hoist": "Could not toggle hoist",
  "Mencionable de rol actualizado": "Role mentionable updated",
  "No se pudo cambiar la mencionabilidad": "Could not toggle mentionable",
  "Estado": "State",
  "Acción": "Action",
  "Añadir": "Add",
  "Quitar": "Remove",
  "No encontré ese rol": "Could not find that role",
  "No pude encontrar el rol": "Could not find that role",
  "Este rol no tiene icono": "This role has no icon",
  "Este rol no tiene color asignado": "This role has no assigned color",
  "Sin color asignado": "No assigned color",
  "Sin permisos": "No permissions",
  "Este rol no tiene permisos": "This role has no permissions",
  "Nadie tiene este rol": "No one has this role",
  "Color del rol": "Role color",
  "Permisos del rol": "Role permissions",
  "Usuarios con este rol": "Users with this role",
  "Icono": "Icon",
  "Información del rol": "Role information",
  "Rol renombrado": "Role renamed",
  "No se pudo renombrar el rol": "Could not rename the role",
  "No hay un rol automático configurado": "No auto-role is configured",
  "Rol automático desactivado": "Auto-role disabled",
  "Ya no se asignará un rol automático al entrar": "Members will no longer receive an auto-role on join",
  "Rol automático configurado": "Auto-role configured",

  // Mod & AutoMod
  "Sin razón": "No reason",
  "No pude obtener al miembro en el servidor": "Could not find that member in this server",
  "Usuario baneado": "User banned",
  "Mensajes borrados": "Deleted messages",
  "No pude banear al usuario": "Could not ban user",
  "Ese usuario no está baneado": "That user is not banned",
  "Usuario desbaneado": "User unbanned",
  "No se pudo desbanear al usuario, verifica que el ID sea correcto": "Could not unban user, verify the ID is correct",
  "Usuario softbaneado": "User softbanned",
  "El usuario puede volver a entrar al servidor": "The user can rejoin the server",
  "No pude softbanear al usuario": "Could not softban user",
  "Duración inválida. Usa: `30s`, `10m`, `2h`, `1d`": "Invalid duration. Use: `30s`, `10m`, `2h`, `1d`",
  "La duración máxima es 28 días": "Maximum duration is 28 days",
  "Usuario tempbaneado": "User tempbanned",
  "Duración": "Duration",
  "Expira": "Expires",
  "No pude hacer el tempban": "Could not apply tempban",
  "Debes seleccionar al menos un usuario": "You must select at least one user",
  "Usuarios baneados": "Users banned",
  "Baneados": "Banned",
  "No se pudo banear a": "Failed to ban",
  "Massban ejecutado": "Massban executed",
  "Usuario expulsado": "User kicked",
  "No se pudo expulsar al usuario": "Could not kick user",
  "La duración máxima de timeout es 28 días": "Maximum timeout duration is 28 days",
  "Usuario silenciado": "User muted",
  "No se pudo silenciar al usuario": "Could not mute user",
  "Ese usuario no está silenciado": "That user is not muted",
  "Silencio removido": "Timeout removed",
  "No se pudo quitar el timeout": "Could not remove timeout",
  "Ingresa un número válido entre 1 y 100": "Enter a valid number between 1 and 100",
  "No hay mensajes recientes para borrar": "No recent messages found to delete",
  "Mensajes eliminados": "Messages deleted",
  "Cantidad": "Amount",
  "Purge ejecutado": "Purge executed",
  "Filtro": "Filter",
  "No pude eliminar los mensajes — pueden ser demasiado antiguos": "Could not delete messages — they may be too old",
  "No puedes advertir a un bot": "You cannot warn a bot",
  "No puedes advertir a alguien con igual o mayor rango que el tuyo": "You cannot warn someone with an equal or higher role than yours",
  "ID de advertencia": "Warning ID",
  "Auto-moderación": "Auto-moderation",
  "Usuario advertido": "User warned",
  "Usuario Advertido": "User warned",
  "Total warns": "Total warnings",
  "No se pudo registrar la advertencia": "Could not issue warning",
  "Advertencia eliminada": "Warning removed",
  "No se pudo eliminar la advertencia": "Could not remove warning",
  "Advertencias eliminadas": "Warnings cleared",
  "No se pudieron limpiar las advertencias": "Could not clear warnings",
  "Canal de logs establecido": "Logs channel set",
  "No se pudo establecer el canal de logs": "Could not set the logs channel",
  "No hay un canal de logs configurado": "No logs channel is configured",
  "Logs desactivados": "Logs disabled",
  "Ya no se enviarán logs en este servidor": "Logs will no longer be sent in this server",
  "No se pudo desactivar los logs": "Could not disable logs",
  "Mensaje bloqueado": "Message blocked",
  "Alerta enviada": "Alert sent",
  "Timeout aplicado": "Timeout applied",
  "Interacción bloqueada": "Interaction blocked",
  "Acción de AutoMod": "AutoMod action",
  "AutoMod ejecutado": "AutoMod triggered",
  "Coincidencia": "Matched keyword",
  "Contenido": "Content",

  // Util & Context Menus & Reminders
  "Mensaje": "Message",
  "Versión": "Version",
  "Servidores": "Servers",
  "Usuarios": "Users",
  "Tiempo activo": "Uptime",
  "Creador": "Creator",
  "Invitar": "Invite",
  "Soporte": "Support",
  "Invítame a tu servidor o únete al servidor de soporte.": "Invite me to your server or join the support server.",
  "Prefix actual": "Current prefix",
  "Prefix actualizado": "Prefix updated",
  "Anterior": "Previous",
  "Historial reiniciado": "History cleared",
  "Se limpió tu conversación con la IA.": "Your AI conversation history has been cleared.",
  "Sin motivo": "No reason",
  "Motivo": "Reason",
  "Desde": "Since",
  "Ahora estás AFK": "You are now AFK",
  "Debes ingresar un emoji válido": "You must enter a valid emoji",
  "No pude encontrar ese emoji": "Could not find that emoji",
  "No se pudo generar la traducción": "Could not generate translation",
  "Traducción": "Translation",
  "Resultado": "Result",
  "Google Translate está saturado, intenta en unos segundos": "Google Translate is rate-limited, try again in a few seconds",
  "No se pudo conectar con el servicio de traducción": "Could not connect to the translation service",
  "Debes proporcionar un enlace válido (`https://...`)": "You must provide a valid URL (`https://...`)",
  "No se pudo descargar el video en este momento. Intenta con otro enlace.": "Could not download the video right now. Try another link.",
  "Debes adjuntar una imagen": "You must attach an image",
  "El archivo debe ser una imagen (jpg, png, gif, webp)": "The file must be an image (jpg, png, gif, webp)",
  "La imagen no puede superar los 8MB": "The image cannot exceed 8MB",
  "Descripción de imagen": "Image description",
  "No pude generar una descripción": "Could not generate a description",
  "Debes adjuntar un audio o video": "You must attach an audio or video file",
  "Formato no soportado. Usa: mp3, wav, ogg, webm, mp4, m4a, flac, mov": "Unsupported format. Use: mp3, wav, ogg, webm, mp4, m4a, flac, mov",
  "El archivo no puede superar los 25MB": "The file cannot exceed 25MB",
  "No se detectó voz inteligible en el archivo": "No intelligible speech detected in the file",
  "Transcripción": "Transcription",
  "El texto supera el límite del mensaje, se adjunta como archivo.": "The text exceeds the message limit, attached as a file.",
  "Enviando DM masivo": "Sending Mass DM",
  "Progreso": "Progress",
  "DM masivo en curso": "Mass DM in progress",
  "Ya hay un envío activo en este servidor, espera a que termine.": "There is already an active broadcast in this server, wait for it to finish.",
  "DM masivo completado": "Mass DM completed",
  "Solo rol": "Only role",
  "Rol excluido": "Excluded role",
  "Usuario excluido": "Excluded user",
  "El texto es demasiado corto para resumir": "The text is too short to summarize",
  "El mensaje es demasiado corto para resumir": "The message is too short to summarize",
  "Resumen": "Summary",
  "La pregunta debe tener entre 1 y 300 caracteres": "The question must be between 1 and 300 characters",
  "Debes dar entre 2 y 10 opciones separadas por `/`": "You must provide between 2 and 10 options separated by `/`",
  "Cada opción puede tener como máximo 55 caracteres": "Each option can be at most 55 characters long",
  "Tiempo inválido. Usa `30s`, `10m`, `2h`, `1d` o `1w` (entre 10s y 365d)": "Invalid duration. Use `30s`, `10m`, `2h`, `1d`, or `1w` (between 10s and 365d)",
  "Debes indicar qué quieres que te recuerde": "You must specify what you want to be reminded about",
  "Recordatorio creado": "Reminder created",
  "Recordatorio": "Reminder",
  "No se detectó texto legible en la imagen": "No readable text detected in the image",
  "Texto extraído": "Extracted text",
  "Recordar mensaje": "Remind about message",
  "¿Cuándo quieres el recordatorio?": "When do you want the reminder?",
  "En 15 minutos": "In 15 minutes",
  "En 1 hora": "In 1 hour",
  "Mañana (24 horas)": "Tomorrow (24 hours)",
  "Tiempo personalizado (escríbelo abajo)": "Custom time (type it below)",
  "Tiempo personalizado": "Custom time",
  "Solo si elegiste la opción personalizada": "Only if you chose the custom option",
  "Ej: 30m, 4h, 2d": "Ex: 30m, 4h, 2d",
  "Nota adicional (opcional)": "Additional note (optional)",
  "Ej: Responder a este mensaje": "Ex: Reply to this message",
  "Advertir": "Warn",
  "Expulsar": "Kick",
  "Razón": "Reason",
  "Escribe el motivo...": "Enter the reason...",
  "Fuera del servidor": "Not in server",
  "Mute activo": "Active timeout",
  "Este mensaje no tiene texto para traducir": "This message has no text to translate",
  "Este mensaje no contiene una imagen válida": "This message does not contain a valid image",
  "Este mensaje no tiene texto para resumir": "This message has no text to summarize",
  "No tienes permisos para usar esta acción, necesitas: `ModerateMembers`": "You don't have permission to use this action, you need: `ModerateMembers`",
  "No tengo el permiso `ModerateMembers`": "I don't have the `ModerateMembers` permission",
  "No puedo silenciar a este usuario (jerarquía)": "I cannot mute this user (role hierarchy)",
  "Usuario silenciado (Expediente)": "User muted (Dossier)",
  "No tienes el permiso `KickMembers`": "You don't have the `KickMembers` permission",
  "No puedo expulsar a este usuario (jerarquía o permisos)": "I cannot kick this user (hierarchy or permissions)",
  "Usuario expulsado (Expediente)": "User kicked (Dossier)",
  "Usuario Advertido (Expediente)": "User warned (Dossier)",
  "No se pudo ejecutar la acción": "Could not execute this action",
  "No se pudo cargar el expediente del usuario": "Could not load the user's dossier",

  // Help categories, labels, and descriptions
  "Utilidad": "Utility",
  "Usuario": "User",
  "Moderación": "Moderation",
  "Canal": "Channel",
  "Selecciona un comando": "Select a command",
  "No encontré ese comando": "Could not find that command",
  "Uso": "Usage",
  "Descripción": "Description",
  "Alias": "Aliases",
  "Hazle una pregunta a la IA": "Ask the AI a question",
  "Establece tu estado como ausente (AFK)": "Set your status as away (AFK)",
  "Muestra un emoji en tamaño grande": "Display an emoji in full size",
  "Muestra la latencia actual del bot": "Show the bot's current latency",
  "Muestra la latencia del bot": "Show the bot's latency",
  "Muestra información general del bot": "Show general bot information",
  "Envía la invitación del bot y el servidor de soporte": "Send the bot invite and support server links",
  "Cambia o muestra el prefijo del bot en este servidor": "Change or view the bot prefix in this server",
  "Cambia o muestra el prefix del bot en este servidor": "Change or view the bot prefix in this server",
  "Limpia tu historial de conversación con la IA": "Clear your AI conversation history",
  "Traduce texto a otro idioma": "Translate text to another language",
  "Descarga un video desde un enlace": "Download a video from a link",
  "Describe el contenido de una imagen": "Describe the contents of an image",
  "Transcribe un audio o video a texto": "Transcribe an audio or video to text",
  "Resume un texto largo de 100 caracteres o más": "Summarize a long text of 100 characters or more",
  "Envía un mensaje privado a miembros del servidor": "Send a direct message to server members",
  "Envía un embed por DM a todos los miembros del servidor": "Send an embed via DM to all server members",
  "Crea una encuesta nativa de Discord": "Create a native Discord poll",
  "Te recuerda algo por mensaje privado": "Reminds you about something via DM",
  "Lista o cancela tus recordatorios activos": "List or cancel your active reminders",
  "Extrae el texto de una imagen": "Extract text from an image",
  "Cambia o muestra el idioma del servidor": "Change or view the server language",
  "Resume los últimos mensajes del canal": "Summarize the latest messages in the channel",
  "Muestra información general de un usuario": "Show general information about a user",
  "Muestra el avatar de un usuario": "Show a user's avatar",
  "Muestra el banner de un usuario": "Show a user's banner",
  "Muestra los roles de un usuario": "Show a user's roles",
  "Muestra los permisos de un usuario en el servidor": "Show a user's permissions in the server",
  "Elige a un miembro del servidor al azar": "Pick a random server member",
  "Banea a un usuario del servidor": "Ban a user from the server",
  "Desbanea a un usuario por ID": "Unban a user by ID",
  "Banea y desbanea al instante para borrar mensajes recientes": "Ban and immediately unban to delete recent messages",
  "Banea a un usuario por un tiempo determinado": "Temporarily ban a user",
  "Banea a un usuario temporalmente": "Temporarily ban a user",
  "Banea hasta 5 usuarios seleccionados": "Ban up to 5 selected users",
  "Banea a múltiples usuarios a la vez (hasta 5)": "Ban multiple users at once (up to 5)",
  "Expulsa a un usuario del servidor": "Kick a user from the server",
  "Expulsa a un usuario del servidor borrando sus mensajes": "Kick a user while deleting their recent messages",
  "Silencia a un usuario con timeout": "Timeout a user",
  "Silencia a un usuario del servidor": "Timeout a server user",
  "Quita el timeout a un usuario": "Remove a user's timeout",
  "Quita el mute a un usuario": "Unmute a user",
  "Elimina mensajes del canal": "Delete messages from the channel",
  "Advierte a un usuario": "Warn a user",
  "Elimina una advertencia por su ID": "Remove a warning by its ID",
  "Borra todas las advertencias de un usuario": "Clear all warnings from a user",
  "Borra las advertencias de un usuario": "Clear a user's warnings",
  "Ver advertencias de un usuario": "View a user's warnings",
  "Muestra las advertencias de un usuario": "Show a user's warnings",
  "Establece el canal de logs para RedBot": "Set the log channel for RedBot",
  "Establece el canal de logs para RedBot en el servidor": "Set the log channel for RedBot in the server",
  "Desactiva los logs de RedBot en el servidor": "Disable RedBot logs in the server",
  "Muestra información general del servidor": "Show general server information",
  "Muestra el logo del servidor": "Show the server icon",
  "Muestra el banner del servidor": "Show the server banner",
  "Muestra todos los emojis del servidor": "Show all server emojis",
  "Lista los roles del servidor": "List the server roles",
  "Personaliza avatar, banner, apodo y biografía del bot en el servidor": "Customize the bot's avatar, banner, nickname, and bio in the server",
  "Restablece el perfil personalizado del bot en el servidor": "Reset the bot's custom server profile",
  "Panel interactivo de configuración del servidor": "Interactive server configuration panel",
  "Muestra información de un rol": "Show information about a role",
  "Muestra el icono de un rol": "Show a role's icon",
  "Muestra el color de un rol": "Show a role's color",
  "Lista usuarios con un rol": "List users with a role",
  "Añade un rol a un usuario": "Add a role to a user",
  "Quita un rol a un usuario": "Remove a role from a user",
  "Renombra un rol": "Rename a role",
  "Activa o desactiva si un rol se muestra separado": "Toggle whether a role is displayed separately",
  "Activa o desactiva si un rol se muestra separado en la lista de miembros": "Toggle whether a role is displayed separately in the member list",
  "Activa o desactiva si un rol es mencionable": "Toggle whether a role is mentionable",
  "Añade un rol a todos los miembros": "Add a role to all members",
  "Quita un rol a todos los miembros que lo tengan": "Remove a role from all members who have it",
  "Añade o quita un rol a todos los bots": "Add or remove a role from all bots",
  "Añade o quita un rol a todos los usuarios": "Add or remove a role from all human users",
  "Configura o desactiva el rol automático al entrar": "Configure or disable the auto-role on join",
  "Muestra los permisos de un rol": "Show a role's permissions",
  "Muestra información de un canal": "Show information about a channel",
  "Renombra un canal": "Rename a channel",
  "Bloquea un canal para usuarios normales": "Lock a channel for regular users",
  "Abre un canal bloqueado": "Unlock a locked channel",
  "Establece el slowmode de un canal": "Set a channel's slowmode",
  "Establece un slowmode para el canal": "Set a slowmode for the channel",
  "Recrea el canal borrando todos sus mensajes": "Recreate the channel deleting all its messages",
  "Clona un canal con su configuración": "Clone a channel with its settings",
  "Da acceso a un usuario en un canal": "Grant a user access to a channel",
  "Quita el acceso a un usuario en un canal": "Remove a user's access from a channel",
  "Oculta un canal a @everyone": "Hide a channel from @everyone",
  "Muestra el último mensaje borrado recientemente en el canal": "Show the last recently deleted message in the channel",
  "Elige una opción al azar entre varias": "Pick one random option among several",
  "Pide mi opinión sin filtro sobre algo": "Ask for my unfiltered opinion on something",
  "Te doy una crítica despiadada de algo": "Get a merciless critique of something",
  "Genera una crítica despiadada de algo": "Generate a merciless critique of something",
  "Genera una excusa ridícula pero creativa": "Generate a ridiculous yet creative excuse",
  "Una teoría conspirativa sobre cualquier cosa": "A conspiracy theory about anything",
  "Genera una teoría conspirativa sobre cualquier cosa": "Generate a conspiracy theory about anything",
  "Critica despiadadamente a un usuario": "Mercilessly roast a user",
  "Ríete de algo así bien jaja": "Laugh at something lol",
  "IA": "AI",
  "Hazle una pregunta o envíale una imagen a la IA": "Ask a question or send an image to the AI",
  "El enlace no apunta a un video descargable directo. Prueba con otro enlace o publicación pública.":
    "The link does not point to a directly downloadable video. Try another public link or post.",
  "No pude extraer ningún video de ese enlace. Verifica que sea público y contenga un video.":
    "I couldn't extract any video from that link. Make sure it is public and contains a video.",
  "La URL de `--imagen` debe ser un enlace válido (`https://...`)":
    "The `--imagen` URL must be a valid link (`https://...`)",
  "La imagen adjunta debe ser jpg, png, gif o webp de máximo 8MB":
    "The attached image must be jpg, png, gif, or webp up to 8MB",
  "Ese canal no pertenece a este servidor": "That channel does not belong to this server",
  "No tienes permisos suficientes en ese canal": "You don't have sufficient permissions in that channel",
  "No puedes seleccionar `@everyone` como rol de soporte": "You cannot select `@everyone` as support role",
  "Los tickets están desactivados en este servidor. Actívalos con `/tickets setup`.":
    "Tickets are disabled in this server. Enable them with `/tickets setup`.",
  "Comunidad": "Community",
  "Mensajes": "Messages",
  "Ranking de invitaciones": "Invite Leaderboard",
  "Configuración de bienvenidas": "Welcome Settings",
  "Configuración de despedidas": "Goodbye Settings",
  "Configuración de cumpleaños": "Birthday Settings",
  "Configuración AutoMod": "AutoMod Settings",
  "Drama Watcher activado": "Drama Watcher enabled",
  "Drama Watcher desactivado": "Drama Watcher disabled",
  "Voice-Text Link activado": "Voice-Text Link enabled",
  "Voice-Role Link activado": "Voice-Role Link enabled",
  "Autopurge activado": "Autopurge enabled",
  "Autopurge desactivado": "Autopurge disabled",
  "Canal temporal creado": "Temporary channel created",
  "Rol temporal asignado": "Temporary role assigned",
  "Alertas sociales activas": "Active Social Feeds",
  "Alerta social configurada": "Social Feed Configured",
  "Cambia o muestra el idioma del servidor o personal": "Change or view the server or personal language",
  "Este mensaje no contiene un audio o video válido": "This message does not contain a valid audio or video file",
  "Sanciones / Warns": "Cases / Warns",
  "Historial reciente": "Recent history",
  "Sin sanciones registradas": "No sanctions recorded",
  "No se pudo obtener el historial de sanciones": "Could not load sanction history",
  "Seguridad (Invites/DMs)": "Security (Invites/DMs)",
  "Restablecer...": "Reset...",
  "Restablecer perfil del bot": "Reset bot profile",
  "¿Qué campos deseas restablecer?": "Which fields do you want to reset?",
  "Biografía del servidor": "Server biography",
  "Apodo del servidor": "Server nickname",
  "Configurar filtros": "Configure filters",
  "Configurar AutoMod": "Configure AutoMod",
  "Filtros activos": "Active filters",
  "Sanción por infracción": "Sanction on violation",
  "Solo borrar mensaje": "Delete message only",
  "Canales ignorados (opcional)": "Ignored channels (optional)",
  "Roles ignorados (opcional)": "Ignored roles (optional)",
  "Canales exentos del filtro...": "Channels exempt from filter...",
  "Roles exentos del filtro...": "Roles exempt from filter...",
  "Notificar al usuario por DM": "Notify user via DM",
  "Control de encuesta": "Poll Controls",
  "Ver votantes": "View voters",
  "Finalizar encuesta": "End poll",
  "Encuesta finalizada manualmente.": "Poll ended manually.",
  "Usa estos controles privados para revisar votantes o cerrar la encuesta antes de tiempo.": "Use these private controls to inspect voters or end the poll early.",
  "Estilo": "Style",
  "Primario": "Primary",
  "Secundario": "Secondary",
  "Terciario": "Tertiary",
  "Holográfico": "Holographic",
  "Degradado": "Gradient",
  "Sólido": "Solid",
  "Límite": "Limit",
  "Conectados": "Connected",
  "Ilimitado": "Unlimited",
  "Auto-estado": "Auto-status",
  "Etiquetas": "Tags",
  "Requiere etiqueta": "Requires tag",
  "Pausas activas": "Active pauses",
  "Silenciado hasta": "Timed out until",
  "Estado de canales de voz": "Voice channel status",
  "Auto-estado por juego": "Game auto-status",
  "Canal detectado": "Detected channel",
  "Estado automático actual": "Current auto-status",
  "Auto-estado de voz activado": "Voice auto-status enabled",
  "Auto-estado de voz desactivado": "Voice auto-status disabled",
  "Estado de voz actualizado": "Voice status updated",
  "Estado de voz limpiado": "Voice status cleared",
  "Aplicar en Discord": "Apply on Discord",
  "Reemplazar regla en Discord": "Replace rule on Discord",
  "Editar opciones": "Edit options",
  "Ajustar regla AutoMod": "Adjust AutoMod rule",
  "Nombre de la regla": "Rule name",
  "Mensaje al bloquear (opcional)": "Block message (optional)",
  "Acciones de la regla": "Rule actions",
  "Roles exentos (opcional)": "Exempt roles (optional)",
  "Canales exentos (opcional)": "Exempt channels (optional)",
  "Regla AutoMod creada": "AutoMod Rule Created",
  "Regla AutoMod actualizada": "AutoMod Rule Updated",
  "AutoMod IA cancelado": "AutoMod AI Cancelled",
  "AutoMod nativo de Discord": "Discord Native AutoMod",
  "Activar regla": "Enable rule",
  "Desactivar regla": "Disable rule",
  "Eliminar regla": "Delete rule",
  "Mensaje reenviado nativamente al canal.": "Message natively forwarded to the channel.",
  "Tag de servidor": "Server Tag",
  // Lote 3 (feeds, tickets, community, auto)
  "Falta la cuenta. Indica un usuario, @handle, ID de canal (UC...) o subreddit (r/...).": "Missing account. Provide a username, @handle, channel ID (UC...), or subreddit (r/...).",
  "Ese no es un canal de texto. Elige uno.": "That is not a text channel. Pick one.",
  "No encontré esa alerta. Revisa las activas con `/feeds list`.": "Couldn't find that alert. Check active ones with `/feeds list`.",
  "No pude leer esa cuenta. Revisa el nombre o prueba en un rato.": "Couldn't read that account. Check the name or try again in a bit.",
  "Ahí va la prueba.": "There goes the test.",
  "No pude abrir el ticket. Revisa mis permisos en la categoría.": "Couldn't open the ticket. Check my permissions in the category.",
  "Esto no es un ticket abierto. Úsalo dentro de uno.": "This is not an open ticket. Use it inside one.",
  "No puedo sacar al creador del ticket ni a mí mismo.": "I can't remove the ticket creator or myself.",
  "Falló la transcripción del historial. Intenta otra vez en unos segundos.": "Failed to generate the transcript. Try again in a few seconds.",
  "Esa fecha no cuadra. Pon un día (1-31) y un mes válidos (1-12).": "That date doesn't add up. Enter a valid day (1-31) and month (1-12).",
  "Nadie ha guardado su cumpleaños todavía. Estrena la lista con `/community birthday`.": "Nobody has saved their birthday yet. Be the first with `/community birthday`.",
  "Pon un número distinto de `0` (positivo para sumar, negativo para restar).": "Enter a non-zero number (positive to add, negative to subtract).",
  "Ese regex no es válido o es demasiado pesado. Simplifícalo o usa `contains`.": "That regex is invalid or too heavy. Simplify it or use `contains`.",
  "No existe ningún temporizador con ese ID. Consulta los activos con `/auto timerlist`.": "No timer exists with that ID. Check active ones with `/auto timerlist`.",
  "No tienes permisos para ver ese canal": "You do not have permission to view that channel",
  "No tienes permisos para gestionar este ticket": "You do not have permission to manage this ticket",
  // Lote 4 (user, server, role, channel)
  "No encontré a ese usuario. Pasa una mención o su ID.": "Couldn't find that user. Pass a mention or their ID.",
  "Este usuario todavía no tiene roles.": "This user doesn't have any roles yet.",
  "Este usuario no tiene ningún banner configurado.": "This user doesn't have a banner set.",
  "No hay miembros disponibles para elegir aquí.": "No members available to pick from here.",
  "No es tu menú. Abre el tuyo con `/server custombot`.": "Not your menu. Open your own with `/server custombot`.",
  "No modificaste ningún campo.": "You didn't modify any fields.",
  "Elige al menos un campo para restablecer.": "Pick at least one field to reset.",
  "Este servidor no tiene logo configurado.": "This server has no logo configured.",
  "No hay roles en este servidor aparte de `@everyone`.": "There are no roles in this server other than `@everyone`.",
  "Ese rol lo gestiona un bot o integración y Discord no deja editarlo.": "That role is managed by a bot or integration and Discord doesn't allow editing it.",
  "No puedo tocar ese rol: está igual o por encima de mi rol más alto.": "I can't touch that role: it is equal to or above my highest role.",
  "Nadie tiene este rol todavía.": "Nobody has this role yet.",
  "Ese panel no existe todavía. Créalo primero con `/role reaction accion:create`.": "That panel doesn't exist yet. Create it first with `/role reaction accion:create`.",
  "Tiempo inválido. Usa `5s`, `10m`, `1h` o `0` para quitarlo (máx. `6h`).": "Invalid duration. Use `5s`, `10m`, `1h`, or `0` to disable it (max `6h`).",
  "Faltan mensajes para resumir (mínimo 3 de humanos en el historial reciente).": "Not enough messages to summarize (at least 3 from humans in recent history).",
  "No detecté ningún canal de voz. Indica uno en `canal` o conéctate a voz.": "No voice channel detected. Specify one in `canal` or join a voice channel.",
  // Lote 5 (util, ai, mod, role, catalog)
  "No puedes tocar ese rol: está igual o por encima de tu rol más alto.": "You can't touch that role: it is at or above your highest role.",
  "El prefijo admite máximo 3 caracteres.": "The prefix can be at most 3 characters long.",
  "Escribe el texto que quieres traducir.": "Enter the text you want to translate.",
  "No pude conectar con el traductor. Intenta de nuevo en un momento.": "Couldn't connect to the translation service. Try again in a moment.",
  "No encontré ningún video en ese enlace. Revisa que sea público.": "Couldn't find any video in that link. Make sure it is public.",
  "Ya tienes 25 recordatorios activos (el máximo). Borra alguno con `/util reminders`.": "You already have 25 active reminders (the maximum). Delete one with `/util reminders`.",
  "No escuché voz clara en ese archivo. Prueba con otro audio.": "Couldn't detect clear speech in that file. Try another audio.",
  "Ese texto es muy corto para resumir (mínimo 100 caracteres).": "That text is too short to summarize (minimum 100 characters).",
  "No encontré texto legible en esa imagen.": "Couldn't find readable text in that image.",
  "No tengo acceso a ese canal, o tú tampoco. Revisa los permisos.": "Neither you nor I have access to that channel. Check the permissions.",
  "No veo ningún canal con permiso para buscar mensajes.": "I can't see any channel where we have permission to search messages.",
  "No puedo banear a alguien con un rol igual o por encima del mío.": "I can't ban someone with a role equal to or above mine.",
  "No puedes banear a alguien con un rol igual o por encima del tuyo.": "You can't ban someone with a role equal to or above yours.",
  "No puedo softbanear a alguien con un rol igual o por encima del mío.": "I can't softban someone with a role equal to or above mine.",
  "No puedes softbanear a alguien con un rol igual o por encima del tuyo.": "You can't softban someone with a role equal to or above yours.",
  "No puedo expulsar a alguien con un rol igual o por encima del mío.": "I can't kick someone with a role equal to or above mine.",
  "No puedes expulsar a alguien con un rol igual o por encima del tuyo.": "You can't kick someone with a role equal to or above yours.",
  "No puedo silenciar a alguien con un rol igual o por encima del mío.": "I can't mute someone with a role equal to or above mine.",
  "No puedes silenciar a alguien con un rol igual o por encima del tuyo.": "You can't mute someone with a role equal to or above yours.",
  "No puedo quitar el silencio a alguien con un rol igual o por encima del mío.": "I can't unmute someone with a role equal to or above mine.",
  "No puedes quitar el silencio a alguien con un rol igual o por encima del tuyo.": "You can't unmute someone with a role equal to or above yours.",
  "No puedo actuar sobre alguien con un rol igual o por encima del mío.": "I can't act on someone with a role equal to or above mine.",
  "No puedes actuar sobre alguien con un rol igual o por encima del tuyo.": "You can't act on someone with a role equal to or above yours.",
  "No puedes advertir a alguien con un rol igual o por encima del tuyo.": "You can't warn someone with a role equal to or above yours.",
  "Indica una cantidad entre 1 y 100 mensajes.": "Enter an amount between 1 and 100 messages.",
  "Ya estoy enviando otro DM masivo en este servidor. Espera a que termine.": "I'm already sending a mass DM in this server. Wait for it to finish.",
  ".dmall titulo,texto [--solo <@rol>] [--rol <@rol>] [--user <@user>] [--imagen <url>]": ".dmall title,text [--solo <@role>] [--rol <@role>] [--user <@user>] [--imagen <url>]",
  ".dmall Noche de juegos,entran al voice en 5": ".dmall Game night,join voice in 5",
  ".dmall Noche de juegos,miren esto --imagen https://i.imgur.com/abc.png": ".dmall Game night,check this out --imagen https://i.imgur.com/abc.png",
  ".dmall Noche de juegos,solo los gamers --solo @gamers": ".dmall Game night,gamers only --solo @gamers",
  ".dmall Noche de juegos,menos los ausentes --rol @afk": ".dmall Game night,excluding away members --rol @afk",
  ".dmall Noche de juegos,todos menos el del spoiler --user @carlos": ".dmall Game night,everyone except the spoiler guy --user @carlos",
  ".dmall Noche de juegos,solo @gamers sin @afk ni @carlos --solo @gamers --rol @afk --user @carlos --imagen https://i.imgur.com/abc.png```": ".dmall Game night,@gamers only without @afk or @carlos --solo @gamers --rol @afk --user @carlos --imagen https://i.imgur.com/abc.png```",
  "Ejemplo: .rename #general sala-de-espera```": "Example: .rename #general waiting-room```",
  "Ejemplo: .critica la pizza con piña```": "Example: .critica pineapple on pizza```",
  "Ejemplo: .opinion madrugar un domingo```": "Example: .opinion waking up early on a Sunday```",
  "Ejemplo: .ban @spambot enlaces raros```": "Example: .ban @spambot suspicious links```",
  "Ejemplo: .kick @carlos spam en #memes```": "Example: .kick @carlos spam in #memes```",
  "Ejemplo: .massban @bot1 @bot2 raid de bots```": "Example: .massban @bot1 @bot2 bot raid```",
  "Ejemplo: .mute @carlos 10m karaoke en general```": "Example: .mute @carlos 10m karaoke in general```",
  "Ejemplo: .softban @carlos limpiar spam```": "Example: .softban @carlos clean up spam```",
  "Ejemplo: .tempban @carlos 7d spoiler sin avisar```": "Example: .tempban @carlos 7d unannounced spoiler```",
  "Ejemplo: .unmute @carlos prometió portarse bien```": "Example: .unmute @carlos promised to behave```",
  "Ejemplo: .warn @carlos memes en #anuncios```": "Example: .warn @carlos memes in #announcements```",
  "Ejemplo: .rolerename @gamers trasnochadores```": "Example: .rolerename @gamers night-owls```",
  "Ejemplo: .describe <captura-sospechosa.png>```": "Example: .describe <suspicious-screenshot.png>```",
  "Ejemplo: .resume Mucho texto con las notas del último parche que nadie leyó completo...```": "Example: .resume Long text with the latest patch notes that nobody read in full...```",
  // Lote 6 (events, interactions, contextMenus)
  "Se acabó la cuota de la IA por ahora. Prueba en unos minutos.": "AI quota reached for now. Try again in a few minutes.",
  "Falló la IA al responder. Intenta de nuevo en un momento.": "The AI failed to respond. Try again in a moment.",
  "Ya hay alguien aplicando una acción en esta alerta. Espera un segundo.": "Someone is already applying an action on this alert. Wait a second.",
  "Este panel o botón de rol ya no existe.": "This role panel or button no longer exists.",
  "No puedo darte ese rol: me falta permiso o está por encima de mi rol.": "I can't give you that role: I'm missing permissions or it's above my highest role.",
  "No pude cambiar tu rol ahora mismo. Intenta otra vez.": "Couldn't change your role right now. Try again.",
  "Ese recordatorio no es tuyo.": "That reminder is not yours.",
  "Esto no es un ticket abierto.": "This is not an open ticket.",
  "Ese mensaje es muy corto para resumir (mínimo 60 caracteres).": "That message is too short to summarize (minimum 60 characters).",
  "No pude abrir el expediente de ese usuario. Intenta otra vez.": "Couldn't open that user's dossier. Try again.",
  // Lote B2
  "No encontré ese canal en el servidor": "Could not find that channel in this server",
  "No encontré ese rol en el servidor": "Could not find that role in this server",
  "No puedo advertir a alguien con un rol igual o por encima del mío.": "I can't warn someone with a role equal to or above mine.",
  // Lote B3
  "No se pudieron verificar los permisos del servidor en Discord.": "Could not verify server permissions on Discord.",
  // Lote V2 Overflow & Hotfixes
  "Sanciones": "Sanctions",
  "Incidente": "Incident",
  "Ignorar": "Ignore",
  "Mantenimiento": "Maintenance",
  "Acciones rápidas": "Quick actions",
  "Más acciones...": "More actions...",
  "⋯ Más acciones": "⋯ More actions",
  "⏳ Esta acción ya se está procesando.": "⏳ This action is already being processed.",
  "Los datos de esta acción no son válidos o expiraron.": "This action's data is invalid or has expired.",
  "No pude publicar el panel en ese canal (revisa mis permisos).": "I couldn't publish the panel in that channel (check my permissions).",
  // Web downloader API
  "Has realizado demasiadas búsquedas seguidas. Espera unos minutos.": "You have made too many requests in a row. Wait a few minutes.",
  "Solicitud inválida.": "Invalid request.",
  "Pega un enlace válido (http:// o https://).": "Paste a valid link (http:// or https://).",
  "Ese enlace no es válido o no está permitido.": "That link is invalid or not allowed.",
  "No se pudo consultar la plataforma en este momento. Intenta de nuevo.": "Could not query the platform right now. Try again.",
  "No encontramos un video público en ese enlace. Verifica que el perfil no sea privado.": "No public video was found at that link. Check that the profile is not private.",
  "El destino del video no está permitido.": "The video destination is not allowed.",
  "El enlace de descarga expiró. Vuelve a pegar el link.": "The download link expired. Paste the link again.",
  "Hay varias descargas en curso. Intenta de nuevo en unos segundos.": "Several downloads are in progress. Try again in a few seconds.",
  "La plataforma rechazó la descarga. Intenta nuevamente.": "The platform rejected the download. Please try again.",
  "La plataforma devolvió una página en lugar del archivo.": "The platform returned a page instead of the file.",
  "El archivo supera el límite máximo de 100 MB.": "The file exceeds the 100 MB maximum limit.",
  "No se pudo completar la descarga. Intenta de nuevo.": "Could not complete the download. Please try again.",
  "La base de datos no está disponible en este momento. Intenta de nuevo en unos segundos.": "The database is unavailable right now. Please try again in a few seconds.",
  "Canal inválido": "Invalid channel",
  "Panel creado y publicado": "Panel created and published",
  "Roles añadidos al panel": "Roles added to panel",
  "No se pudo añadir ningún rol válido al panel": "Could not add any valid roles to the panel",
  "Todavía no hay roles. Elige roles en el menú de abajo o usa **Carga rápida** para pegar varios de golpe.": "No roles yet. Pick roles from the menu below or use **Bulk add** to paste several at once.",
  // djs 14.29 / Gralonium 0.6.1 (ColorPicker, Role Color modal, Voice Status)
  "Color primario": "Primary color",
  "Color secundario (solo degradado)": "Secondary color (gradient only)",
  "Estilo de color": "Color style",
  "Sólido": "Solid",
  "Holográfico": "Holographic",
  "Quitar color": "Clear color",
  "Acción": "Action",
  "Aplicar color": "Apply color",
  "Cambiar color": "Change color",
  "Editar color del rol": "Edit role color",
  "Selecciona un color en el selector para aplicarlo.": "Pick a color in the selector to apply it.",
  "Indica también un color secundario para el degradado.": "Also pick a secondary color for the gradient.",
  "Estado de voz": "Voice status",
  "Sesión iniciada": "Session started",
  "Estado actual": "Current status",
  "Necesitas el permiso **Administrar roles** (`ManageRoles`) para editar colores de rol": "You need the **Manage Roles** (`ManageRoles`) permission to edit role colors",
  "Necesito el permiso **Administrar roles** (`ManageRoles`) para editar el color del rol": "I need the **Manage Roles** (`ManageRoles`) permission to edit the role color",
  "Este servidor no tiene activado **Enhanced Role Styles** para colores degradados u holográficos.": "This server does not have **Enhanced Role Styles** enabled for gradient or holographic colors.",
  "La IA está saturada o temporalmente no disponible. Intenta de nuevo en unos segundos.": "AI is currently overloaded or temporarily unavailable. Please try again in a few seconds.",
  // Phase 2: /mod history, /mod case, /mod purge filters, /channel unhide
  "No pude obtener al usuario": "Could not fetch the user",
  "Este usuario no tiene sanciones de ese tipo.": "This user has no sanctions of that type.",
  "Este usuario no tiene historial de moderación.": "This user has no moderation history.",
  "Indica un ID de caso válido": "Please provide a valid case ID",
  "No encontré ningún caso con ese ID.": "No case found with that ID.",
  "Caso de moderación actualizado": "Moderation case updated",
  "Canal visible": "Channel visible",
  "No se pudo mostrar el canal": "Could not unhide the channel",
  "Contiene": "Contains",
  // Phase 3: pollControls, /util dm confirm, /help
  "¿Enviar DM masivo?": "Send mass DM?",
  "Se enviará un mensaje privado a los miembros que coincidan.": "A direct message will be sent to all matching members.",
  "Envío masivo cancelado.": "Mass DM cancelled.",
  "Iniciando envío masivo...": "Starting mass DM...",
  "Dashboard": "Dashboard",
  // Phase 4: Tickets pre-open form & adduser
  "Añadir usuario": "Add user",
  "Formulario": "Form",
  "Formulario previo": "Pre-open form",
  "Formulario: ON": "Form: ON",
  "Formulario: OFF": "Form: OFF",
  "Editar formulario": "Edit form",
  "Describe tu consulta o problema": "Describe your request or issue",
  "Prioridad": "Priority",
  "Alta": "High",
  "Urgente": "Urgent",
  "Preguntas del formulario": "Ticket form questions",
  "Preguntas (una por línea, máx 3)": "Questions (one per line, max 3)",
  "Máximo 45 caracteres por pregunta": "Max 45 characters per question",
  "Solo el equipo de soporte puede añadir usuarios a tickets.": "Only support staff can add users to tickets.",
  "Añadir usuario al ticket": "Add user to ticket",
  "Selecciona usuario(s) para añadir...": "Select user(s) to add...",
  "Selección expirada.": "Selection expired.",
  "No pude añadir a los usuarios seleccionados.": "Could not add the selected users.",
  // Phase 5: /auto editor, /role info edit & temprole, RR select & color
  "Editar embed": "Edit embed",
  "Editar plantilla embed": "Edit embed template",
  "Solo quien abrió la vista previa puede editar esta plantilla.": "Only whoever opened this preview can edit this template.",
  "Plantilla embed actualizada.": "Embed template updated.",
  "Título": "Title",
  "Descripción": "Description",
  "Pie de página": "Footer",
  "Selecciona un rol...": "Select a role...",
  "Estilo: Menú": "Style: Menu",
  "Estilo: Botones": "Style: Buttons",
  "Estilo del panel cambiado a menú desplegable.": "Panel style changed to dropdown menu.",
  "Estilo del panel cambiado a botones.": "Panel style changed to buttons.",
  "Color del panel": "Panel color",
  "Color del panel restablecido al predeterminado.": "Panel color reset to default.",
  "Editar rol": "Edit role",
  "Nombre del rol": "Role name",
  "Mostrar separado en la lista de miembros": "Display separately in member list",
  "Permitir mencionar este rol": "Allow anyone to mention this role",
  "Nombre de rol inválido.": "Invalid role name.",
  "No se pudo actualizar el rol.": "Could not update the role.",
  "Rol editado": "Role edited",
  "No hay roles temporales activos.": "No active temporary roles.",
  "Roles temporales activos": "Active temporary roles",
  "Indica `usuario` y `rol` para revocar un rol temporal.": "Provide `usuario` and `rol` to revoke a temporary role.",
  "Rol temporal revocado": "Temporary role revoked",
  "Para asignar un rol temporal indica `usuario`, `rol` y `duracion`.": "To assign a temporary role provide `usuario`, `rol`, and `duracion`.",
  "Gestiona menú desplegable de roles por reacción": "Handles reaction role dropdown menu",
  // Phase 6: /ai search filters & ask reset, /user devices & history, /server/community dashboard, /feeds mention role, /community rewards list
  "Reiniciar memoria": "Reset memory",
  "Solo quien ejecutó el comando puede reiniciar su memoria.": "Only the user who ran this command can reset their memory.",
  "Se limpió tu memoria de conversación con la IA.": "AI conversation memory cleared.",
  "Duración inválida para `desde`. Usa ejemplos como `24h`, `7d` o `30d`.": "Invalid duration for `desde`. Use examples like `24h`, `7d`, or `30d`.",
  "Escritorio": "Desktop",
  "Móvil": "Mobile",
  "Dispositivos": "Devices",
  "Voz": "Voice",
  "Muteado por servidor": "Server muted",
  "Ensordecido por servidor": "Server deafened",
  "Dashboard Web": "Web Dashboard",
  "Mención": "Mention",
  "No hay recompensas por invitaciones configuradas.": "No invite rewards configured.",
  "Recompensas por invitaciones": "Invite rewards",
  // Phase 2A API parity
  "Invalid panel color (use #RRGGBB hex or null).": "Invalid panel color (use #RRGGBB hex or null).",
  "Invalid mentionRoleId": "Invalid mentionRoleId",
};

const LANG_NAME_ES_TO_EN = {
  "Automático": "Auto",
  "Español": "Spanish",
  "Inglés": "English",
  "Portugués": "Portuguese",
  "Francés": "French",
  "Alemán": "German",
  "Italiano": "Italian",
  "Japonés": "Japanese",
  "Coreano": "Korean",
  "Chino tradicional": "Traditional Chinese",
  "Chino": "Chinese",
  "Ruso": "Russian",
  "Árabe": "Arabic",
  "Neerlandés": "Dutch",
};

const PATTERN_ES_TO_EN = [
  [/^(.*)\s+RedBot está pensando\.\.\.$/i, (_, prefix) => `${prefix}  RedBot is thinking...`],
  [/^Moderador: (.+)$/, (_, mod) => `Moderator: ${mod}`],
  [/^Permisos de (.+)$/, (_, name) => `Permissions of ${name}`],
  [/^Canal (#.+)$/, (_, ch) => `Channel ${ch}`],
  [/^⚠️ Enmascarados implícitamente \((\d+)\): (.+)$/, (_, n, list) => `⚠️ Implicitly masked (${n}): ${list}`],
  [/^⚠️ (\d+) permiso\(s\) enmascarados.*$/, (_, n) => `⚠️ ${n} implicitly masked permissions`],
  [/^Reglas AutoMod Nativas \((\d+)\)$/, (_, n) => `Native AutoMod Rules (${n})`],
  [/^AutoMod Nativo · (.+)$/, (_, name) => `Native AutoMod · ${name}`],
  [/^Roles de (.+) \((\d+\/\d+)\)$/, (_, name, page) => `${name} Roles (${page})`],
  [/^Emojis de (.+) \((\d+)\)$/, (_, name, n) => `${name} Emojis (${n})`],
  [/^Logo de (.+)$/, (_, name) => `${name} Icon`],
  [/^Banner de (.+)$/, (_, name) => `${name} Banner`],
  [/^Historial de avatar \((.+)\)$/, (_, name) => `Avatar history (${name})`],
  [/^Historial de banner \((.+)\)$/, (_, name) => `Banner history (${name})`],
  [/^Historial de logo \((.+)\)$/, (_, name) => `Icon history (${name})`],
  [/^Historial de (.+)$/, (_, name) => `History for ${name}`],
  [/^Usuarios con (.+) \((\d+\/\d+)\)$/, (_, name, page) => `Users with ${name} (${page})`],
  [/^(\d+) usuarios en total$/, (_, n) => `${n} total users`],
  [/^(\d+) roles en total$/, (_, n) => `${n} total roles`],
  [/^Página (\d+\/\d+) · (\d+) en total$/, (_, page, n) => `Page ${page} · ${n} total`],
  [/^Página (\d+\/\d+)$/, (_, page) => `Page ${page}`],
  [/^Imagen (\d+\/\d+) · (.+)$/, (_, page, rest) => `Image ${page} · ${rest}`],
  [/^Resumen de (#.+)$/, (_, ch) => `Summary of ${ch}`],
  [/^(\d+) mensajes analizados$/, (_, n) => `${n} messages analyzed`],
  [/^([^·]+) · Borrado (<t:[^>]+>)$/, (_, tag, ts) => `${tag} · Deleted ${ts}`],
  [/^Expediente: (.+)$/, (_, name) => `Dossier: ${name}`],
  [/^Advertir a (.+)$/, (_, name) => `Warn ${name}`],
  [/^Expulsar a (.+)$/, (_, name) => `Kick ${name}`],
  [/^([0-9.,]+) → ([0-9.,]+) caracteres$/, (_, a, b) => `${a} → ${b} characters`],
  [/^(.+) · ([0-9.,]+) caracteres$/, (_, meta, n) => `${meta} · ${n} characters`],
  [/^Código (.+) · PNG$/, (_, cps) => `Code ${cps} · PNG`],
  [/^Hasta (<t:[^>]+>)$/, (_, ts) => `Until ${ts}`],
  [/^([`]?)(.+?)\s*\(Nivel (\d+)\)\1$/, (_, tick, count, lvl) => `${tick}${count} (Level ${lvl})${tick}`],
  [/^([`]?)(\d+) días?\1$/, (_, tick, d) => `${tick}${d} day${Number(d) === 1 ? "" : "s"}${tick}`],
  [/^(\d+) días borrados$/, (_, d) => `${d} day${Number(d) === 1 ? "" : "s"} deleted`],
  [/^(.+) → (.+)$/, (full, left, right) => {
    const trLang = (s) => s.replace(/^([A-Za-zÁÉÍÓÚÑáéíóúñ ]+?)( \(.+)?$/, (m, name, rest = "") => {
      const enName = LANG_NAME_ES_TO_EN[name.trim()];
      return enName ? `${enName}${rest}` : m;
    });
    const l = trLang(left);
    const r = trLang(right);
    return l !== left || r !== right ? `${l} → ${r}` : full;
  }],
  [/^Avatar: (.+)$/, (_, v) => `Avatar: ${v.replace(/\[Nuevo\]\(/g, "[New](").replace(/^Nuevo$/, "New").replace(/^Por Defecto$/, "Default")}`],
  [/^Apodo: (.+)$/, (_, v) => `Nickname: ${v === "Por Defecto" ? "Default" : v}`],
  [/^Banner: (.+)$/, (_, v) => `Banner: ${v.replace(/\[Nuevo\]\(/g, "[New](").replace(/^Nuevo$/, "New").replace(/^Por Defecto$/, "Default")}`],
  [/^Biografia: (.+)$/, (_, v) => `Bio: ${v === "Por Defecto" ? "Default" : v}`],
  [/^\[Ver insignia\]\((.+)\)$/, (_, u) => `[View badge](${u})`],
  [/^\[Ver decoración\]\((.+)\)(.*)$/, (_, u, rest) => `[View decoration](${u})${rest.replace(/\[Tienda\]\(/g, "[Shop](")}`],
  [/^• \*\*\[([^\]]+)\] `([^`]+)`\*\* \((<t:[^>]+>)\): (.*)$/, (_, type, id, ts, reason) => `• **[${type}] \`${id}\`** (${ts}): ${reason === "Sin razón" ? "No reason" : reason}`],
  [/^(<@!?[^>]+>) ya tiene el rol (<@&\d+>)$/, (_, m, r) => `${m} already has the role ${r}`],
  [/^(<@!?[^>]+>) no tiene el rol (<@&\d+>)$/, (_, m, r) => `${m} does not have the role ${r}`],
  [/^No hay miembros con el rol (<@&\d+>)$/, (_, r) => `No members found with the role ${r}`],
  [/^Todos (los usuarios )?ya tienen el rol (<@&\d+>)$/, (_, u, r) => `${u ? "All users" : "Everyone"} already ${u ? "have" : "has"} the role ${r}`],
  [/^Nadie (de los usuarios )?tiene el rol (<@&\d+>)$/, (_, u, r) => `${u ? "None of the users have" : "No one has"} the role ${r}`],
  [/^No hay (bots|usuarios) a los que (añadir|quitar) el rol (<@&\d+>)$/, (_, who, act, r) =>
    `No ${who === "bots" ? "bots" : "users"} to ${act === "añadir" ? "add" : "remove"} the role ${r} ${act === "añadir" ? "to" : "from"}`],
  [/^(Añadidos|Quitados)( \(interrumpido por errores\))?$/, (_, w, int) =>
    `${w === "Añadidos" ? "Added" : "Removed"}${int ? " (interrupted due to errors)" : ""}`],
  [/^Role (all|removeall|bots|humans) ejecutado$/, (_, sub) => `Role ${sub} completed`],
  [/^(Hoist|Mencionable) (activado|desactivado)$/, (_, lbl, st) =>
    `${lbl === "Mencionable" ? "Mentionable" : "Hoist"} ${st === "activado" ? "enabled" : "disabled"}`],
  [/^(<#\d+>) fue (cerrado|abierto|ocultado)$/, (_, ch, st) =>
    `${ch} has been ${st === "cerrado" ? "locked" : st === "abierto" ? "unlocked" : "hidden"}`],
  [/^(<@!?\d+>) ahora tiene acceso a (<#\d+>)$/, (_, m, ch) => `${m} now has access to ${ch}`],
  [/^(<@!?\d+>) ya no tiene acceso a (<#\d+>)$/, (_, m, ch) => `${m} no longer has access to ${ch}`],
  [/^El archivo de \*\*(.+)\*\* debe ser una imagen válida \(jpg, png, gif, webp\)$/, (_, lbl) =>
    `The **${lbl}** file must be a valid image (jpg, png, gif, webp)`],
  [/^La imagen de \*\*(.+)\*\* no puede superar los 8MB$/, (_, lbl) => `The **${lbl}** image cannot exceed 8MB`],
  [/^No (pudo|pude|puedes|puedo) (.+) al dueño del servidor$/, (_, __, act) => `I cannot ${mapModAct(act)} the server owner`],
  [/^No (pudo|pude|puedes|puedo) (.+) a mí mismo$/, (_, __, act) => `I cannot ${mapModAct(act)} myself`],
  [/^No puedo (.+) alguien con igual o mayor rango que el mío$/, (_, act) => `I cannot ${mapModAct(act)} someone with an equal or higher role than mine`],
  [/^No puedes (.+) alguien con igual o mayor rango que el tuyo$/, (_, act) => `You cannot ${mapModAct(act)} someone with an equal or higher role than yours`],
  [/^Fuiste baneado de \*\*(.+)\*\*$/, (_, g) => `You were banned from **${g}**`],
  [/^Fuiste desbaneado de \*\*(.+)\*\*$/, (_, g) => `You were unbanned from **${g}**`],
  [/^Fuiste softbaneado de \*\*(.+)\*\*$/, (_, g) => `You were softbanned from **${g}**`],
  [/^Fuiste tempbaneado de \*\*(.+)\*\*$/, (_, g) => `You were tempbanned from **${g}**`],
  [/^Fuiste expulsado de \*\*(.+)\*\*$/, (_, g) => `You were kicked from **${g}**`],
  [/^Fuiste silenciado en \*\*(.+)\*\* por \*\*(.+)\*\*$/, (_, g, dur) => `You were muted in **${g}** for **${dur}**`],
  [/^Fuiste advertido en \*\*(.+)\*\*$/, (_, g) => `You were warned in **${g}**`],
  [/^Tu silencio en \*\*(.+)\*\* fue removido$/, (_, g) => `Your timeout in **${g}** has been removed`],
  [/^Razón: (.*)$/, (_, r) => `Reason: ${r === "Sin razón" ? "No reason" : r}`],
  [/^No encontré la advertencia con ID `([^`]+)`$/, (_, id) => `Could not find warning with ID \`${id}\``],
  [/^Advertencia `([^`]+)` de \*\*(.+)\*\* eliminada$/, (_, id, u) => `Warning \`${id}\` removed from **${u}**`],
  [/^(.+) no tiene advertencias$/, (_, u) => `${u} has no warnings`],
  [/^(.+) no tiene sanciones registradas$/, (_, u) => `${u} has no recorded sanctions`],
  [/^Se eliminaron \*\*(\d+)\*\* advertencias? de \*\*(.+)\*\*$/, (_, n, u) => `Cleared **${n}** warning${n === "1" ? "" : "s"} from **${u}**`],
  [/^Ya tienes (\d+) recordatorios pendientes, espera a que alguno se cumpla$/, (_, n) =>
    `You already have ${n} pending reminders, wait for one to trigger`],
  [/^\[Ir al mensaje\]\((.+)\)$/, (_, u) => `[Jump to message](${u})`],
  [/^Recordatorio de mensaje de \*\*(.+)\*\*$/, (_, u) => `Reminder about message from **${u}**`],
  [/^\*\*(.+)\*\* fue expulsado\.$/, (_, u) => `**${u}** was kicked.`],
  [/^Advertencia `([^`]+)` aplicada \(total: `(\d+)`\)\.$/, (_, id, n) => `Warning \`${id}\` issued (total: \`${n}\`).`],
  [/^Solo rol: (.+)$/, (_, v) => `Only role: ${v}`],
  [/^Rol excluido: (.+)$/, (_, v) => `Excluded role: ${v}`],
  [/^Usuario excluido: (.+)$/, (_, v) => `Excluded user: ${v}`],
  [/^enviando\.\.\. (\d+\/\d+)$/, (_, prog) => `sending... ${prog}`],
  [/^Enviados: \*\*(\d+)\*\*$/, (_, n) => `Sent: **${n}**`],
  [/^Fallidos: \*\*(\d+)\*\*$/, (_, n) => `Failed: **${n}**`],
  [/^hecho$/, () => "done"],
  [/^Ejemplo: (.+)$/, (_, rest) => `Example: ${rest}`],
  [/^Comando (.+)$/, (_, cmd) => `${cmd} Command`],
];

function mapModAct(act) {
  const s = String(act || "").trim().toLowerCase();
  if (s.includes("softbanear")) return "softban";
  if (s.includes("tempbanear")) return "tempban";
  if (s.includes("banear")) return "ban";
  if (s.includes("expulsar")) return "kick";
  if (s.includes("silenciar")) return "mute";
  if (s.includes("quitar el silencio")) return "unmute";
  if (s.includes("advertir")) return "warn";
  return "act on";
}

function lookupExactEn(str) {
  if (EXACT_ES_TO_EN[str]) return EXACT_ES_TO_EN[str];
  if (str.endsWith(".") && EXACT_ES_TO_EN[str.slice(0, -1)]) {
    return `${EXACT_ES_TO_EN[str.slice(0, -1)]}.`;
  }
  const ticked = str.match(/^`(.+)`$/);
  if (ticked) {
    const inner = ticked[1];
    if (EXACT_ES_TO_EN[inner]) return `\`${EXACT_ES_TO_EN[inner]}\``;
    const innerPat = applyPatterns(inner);
    if (innerPat !== inner) return `\`${innerPat}\``;
  }
  return null;
}

function applyPatterns(str) {
  for (const [re, replacer] of PATTERN_ES_TO_EN) {
    const m = str.match(re);
    if (m) return typeof replacer === "function" ? replacer(...m) : str.replace(re, replacer);
  }
  return str;
}

function translateUsageCode(line) {
  if (!/^`\.[a-z]+/i.test(line)) return line;
  return line
    .replace(/^`\.dm(?:all)? titulo,texto/, (m) => m.replace("titulo,texto", "title,text"))
    .replace(/<titulo>/g, "<title>")
    .replace(/\/razonOpcional\//g, "/optionalReason/")
    .replace(/<pregunta>/g, "<question>")
    .replace(/\[razón\]/g, "[reason]")
    .replace(/<razón>/g, "<reason>")
    .replace(/<nuevo>/g, "<new>")
    .replace(/<texto>/g, "<text>")
    .replace(/\[idioma\]/g, "[language]")
    .replace(/\| adjunto>/g, "| attachment>")
    .replace(/<mensaje>/g, "<message>")
    .replace(/@usuario(\d*)/g, "@user$1")
    .replace(/<tiempo>/g, "<duration>")
    .replace(/\[cantidad\]/g, "[amount]")
    .replace(/<cantidad>/g, "<amount>")
    .replace(/#canal/g, "#channel")
    .replace(/\[campo\]/g, "[field]")
    .replace(/@rol/g, "@role")
    .replace(/<nombre>/g, "<name>")
    .replace(/\bopción(\d+)/g, "option$1")
    .replace(/\bop(\d+)\b/g, "opt$1")
    .replace(/<tema>/g, "<topic>")
    .replace(/\[situacion\]/g, "[situation]");
}

function translateSingleLine(line) {
  if (!line || typeof line !== "string") return line;
  const trimmed = line.trim();
  if (!trimmed) return line;

  const direct = lookupExactEn(trimmed);
  if (direct) return line.replace(trimmed, direct);

  // Heading: ### Text
  const hMatch = line.match(/^(\s*#{1,3}\s+)(.+)$/);
  if (hMatch) {
    return `${hMatch[1]}${translateSingleLine(hMatch[2])}`;
  }

  // Subtext: -# Text
  const subMatch = line.match(/^(\s*-#\s+)(.+)$/);
  if (subMatch) {
    return `${subMatch[1]}${translateSingleLine(subMatch[2])}`;
  }

  // V2Text field line: > **Key:** value
  const fldMatch = line.match(/^(\s*>\s*\*\*)([^:*]+)(:\*\*\s*)(.*)$/);
  if (fldMatch) {
    const trKey = translateSingleLine(fldMatch[2]);
    const trVal = fldMatch[4] ? translateSingleLine(fldMatch[4]) : fldMatch[4];
    return `${fldMatch[1]}${trKey}${fldMatch[3]}${trVal}`;
  }

  // Standalone bold line: **Header**
  const boldMatch = line.match(/^(\s*\*\*)([^*]+)(\*\*\s*)$/);
  if (boldMatch) {
    return `${boldMatch[1]}${translateSingleLine(boldMatch[2])}${boldMatch[3]}`;
  }

  // Blockquote line: > Text
  const quoteMatch = line.match(/^(\s*>\s+)(.+)$/);
  if (quoteMatch) {
    return `${quoteMatch[1]}${translateSingleLine(quoteMatch[2])}`;
  }

  // Usage code span in /help
  const usageFixed = translateUsageCode(trimmed);
  if (usageFixed !== trimmed) return line.replace(trimmed, usageFixed);

  const pat = applyPatterns(trimmed);
  if (pat !== trimmed) return line.replace(trimmed, pat);

  // Comma-separated badge list or "Personalizado, Avatar" list
  if (trimmed.includes(", ")) {
    const parts = trimmed.split(", ");
    const mapped = parts.map((p) => lookupExactEn(p) ?? p);
    if (mapped.some((m, i) => m !== parts[i])) return line.replace(trimmed, mapped.join(", "));
  }

  return line;
}

function translateText(text, lang = "en") {
  if (lang !== "en" || typeof text !== "string" || !text) return text;
  const direct = lookupExactEn(text);
  if (direct) return direct;
  if (!text.includes("\n")) return translateSingleLine(text);

  return text
    .split("\n")
    .map((line) => translateSingleLine(line))
    .join("\n");
}

function translateComponentNode(node, lang) {
  if (!node || typeof node !== "object") return node;
  const plain = typeof node.toJSON === "function" ? node.toJSON() : { ...node };

  if (typeof plain.content === "string") plain.content = translateText(plain.content, lang);
  if (typeof plain.label === "string") plain.label = translateText(plain.label, lang);
  if (typeof plain.placeholder === "string") plain.placeholder = translateText(plain.placeholder, lang);
  if (typeof plain.description === "string") plain.description = translateText(plain.description, lang);
  if (typeof plain.title === "string") plain.title = translateText(plain.title, lang);

  if (Array.isArray(plain.options)) {
    plain.options = plain.options.map((opt) => ({
      ...opt,
      ...(typeof opt?.label === "string" ? { label: translateText(opt.label, lang) } : {}),
      ...(typeof opt?.description === "string" ? { description: translateText(opt.description, lang) } : {}),
    }));
  }
  if (Array.isArray(plain.groups)) {
    plain.groups = plain.groups.map((g) => translateComponentNode(g, lang));
  }
  if (plain.accessory && typeof plain.accessory === "object") {
    plain.accessory = translateComponentNode(plain.accessory, lang);
  }
  if (plain.component && typeof plain.component === "object") {
    plain.component = translateComponentNode(plain.component, lang);
  }
  if (Array.isArray(plain.components)) {
    plain.components = plain.components.map((c) => translateComponentNode(c, lang));
  }
  if (Array.isArray(plain.items)) {
    plain.items = plain.items.map((it) => (it && typeof it === "object" ? translateComponentNode(it, lang) : it));
  }

  return plain;
}

function translateEmbed(embed, lang = "en") {
  if (lang !== "en" || !embed) return embed;
  const json = typeof embed.toJSON === "function" ? { ...embed.toJSON() } : { ...(embed.data ?? embed) };

  if (typeof json.title === "string") json.title = translateText(json.title, lang);
  if (typeof json.description === "string") json.description = translateText(json.description, lang);
  if (json.author?.name) json.author = { ...json.author, name: translateText(json.author.name, lang) };
  if (json.footer?.text) json.footer = { ...json.footer, text: translateText(json.footer.text, lang) };
  if (Array.isArray(json.fields)) {
    json.fields = json.fields.map((f) => ({
      ...f,
      name: typeof f.name === "string" ? translateText(f.name, lang) : f.name,
      value: typeof f.value === "string" ? translateText(f.value, lang) : f.value,
    }));
  }

  return new EmbedBuilder(json);
}

function translateModal(modal, lang = "en") {
  if (lang !== "en" || !modal) return modal;
  const json = typeof modal.toJSON === "function" ? { ...modal.toJSON() } : { ...modal };
  if (typeof json.title === "string") json.title = translateText(json.title, lang);
  if (Array.isArray(json.components)) {
    json.components = json.components.map((c) => translateComponentNode(c, lang));
  }
  try {
    return typeof modal.toJSON === "function" ? new ModalBuilder(json) : json;
  } catch {
    return json;
  }
}

function translatePayload(payload, lang = getCurrentLang()) {
  if (lang !== "en" || payload == null) return payload;
  if (typeof payload === "string") return translateText(payload, lang);
  if (typeof payload !== "object") return payload;
  if (typeof payload.toPayload === "function") return payload;

  const out = { ...payload };
  const overflowSym = Symbol.for("gralonium.v2.overflowSource");
  if (payload[overflowSym]) {
    Object.defineProperty(out, overflowSym, {
      value: payload[overflowSym],
      configurable: true,
      enumerable: false,
      writable: true,
    });
  }
  if (typeof out.content === "string") out.content = translateText(out.content, lang);
  if (Array.isArray(out.embeds)) out.embeds = out.embeds.map((e) => translateEmbed(e, lang));
  if (Array.isArray(out.components)) out.components = out.components.map((c) => translateComponentNode(c, lang));
  return out;
}

function applyAccentColorToComponentNode(node, accentInt) {
  if (!node || typeof node !== "object") return node;
  const plain = typeof node.toJSON === "function" ? node.toJSON() : { ...node };

  if (plain.accent_color === DEFAULT_RED_INT) plain.accent_color = accentInt;
  if (plain.accentColor === DEFAULT_RED_INT) plain.accentColor = accentInt;

  if (Array.isArray(plain.groups)) {
    plain.groups = plain.groups.map((g) => applyAccentColorToComponentNode(g, accentInt));
  }
  if (plain.accessory && typeof plain.accessory === "object") {
    plain.accessory = applyAccentColorToComponentNode(plain.accessory, accentInt);
  }
  if (plain.component && typeof plain.component === "object") {
    plain.component = applyAccentColorToComponentNode(plain.component, accentInt);
  }
  if (Array.isArray(plain.components)) {
    plain.components = plain.components.map((c) => applyAccentColorToComponentNode(c, accentInt));
  }
  if (Array.isArray(plain.items)) {
    plain.items = plain.items.map((it) => (it && typeof it === "object" ? applyAccentColorToComponentNode(it, accentInt) : it));
  }

  return plain;
}

function applyAccentColorToEmbed(embed, accentInt) {
  if (!embed || !Number.isInteger(accentInt) || accentInt === DEFAULT_RED_INT) return embed;
  const json = typeof embed.toJSON === "function" ? { ...embed.toJSON() } : { ...(embed.data ?? embed) };
  if (json.color !== DEFAULT_RED_INT) return embed;
  json.color = accentInt;
  return typeof embed.toJSON === "function" ? new EmbedBuilder(json) : json;
}

function applyAccentColorToPayload(payload, accentInt = getCurrentAccentColor()) {
  if (
    !Number.isInteger(accentInt) ||
    accentInt < 0 ||
    accentInt > 0xffffff ||
    accentInt === DEFAULT_RED_INT ||
    payload == null ||
    typeof payload !== "object" ||
    typeof payload.toPayload === "function"
  ) {
    return payload;
  }

  const out = { ...payload };
  const overflowSym = Symbol.for("gralonium.v2.overflowSource");
  if (payload[overflowSym]) {
    Object.defineProperty(out, overflowSym, {
      value: payload[overflowSym],
      configurable: true,
      enumerable: false,
      writable: true,
    });
  }
  if (Array.isArray(out.embeds)) out.embeds = out.embeds.map((e) => applyAccentColorToEmbed(e, accentInt));
  if (Array.isArray(out.components)) out.components = out.components.map((c) => applyAccentColorToComponentNode(c, accentInt));
  return out;
}

const INTERACTION_I18N_WRAPPED = Symbol.for("redbot.interactionI18nWrapped");

function wrapInteractionForLang(interaction, lang, getDynamicLang = null, getDynamicTheme = null) {
  if (!interaction || typeof interaction !== "object" || interaction[INTERACTION_I18N_WRAPPED]) {
    return interaction;
  }
  const initialTheme = getCurrentAccentColor();
  if (lang !== "en" && initialTheme === null && typeof getDynamicLang !== "function" && typeof getDynamicTheme !== "function") {
    return interaction;
  }
  interaction[INTERACTION_I18N_WRAPPED] = true;

  const resolveLang = () => (typeof getDynamicLang === "function" ? getDynamicLang() : null) ?? langStorage.getStore() ?? lang;
  const resolveTheme = () => {
    if (typeof getDynamicTheme === "function") {
      const dynamicTheme = getDynamicTheme();
      if (dynamicTheme !== undefined) return dynamicTheme;
    }
    const cur = getCurrentAccentColor();
    return cur !== null ? cur : initialTheme;
  };

  for (const method of ["reply", "update", "followUp", "editReply"]) {
    if (typeof interaction[method] === "function") {
      const orig = interaction[method].bind(interaction);
      interaction[method] = (payload, ...rest) => {
        const cur = resolveLang();
        const theme = resolveTheme();
        if (payload && typeof payload === "object" && typeof payload.toPayload === "function") {
          payload._i18nLang = cur;
          if (payload._themeColor === undefined && theme !== null) payload._themeColor = theme;
          return orig(payload, ...rest);
        }
        let next = cur === "en" ? translatePayload(payload, cur) : payload;
        if (theme !== null) next = applyAccentColorToPayload(next, theme);
        return orig(next, ...rest);
      };
    }
  }
  if (typeof interaction.showModal === "function") {
    const origShow = interaction.showModal.bind(interaction);
    interaction.showModal = (modal, ...rest) => {
      const cur = resolveLang();
      return origShow(cur === "en" ? translateModal(modal, cur) : modal, ...rest);
    };
  }
  if (typeof interaction.awaitModalSubmit === "function") {
    const origAwait = interaction.awaitModalSubmit.bind(interaction);
    interaction.awaitModalSubmit = async (...args) => {
      const sub = await origAwait(...args);
      return wrapInteractionForLang(sub, resolveLang(), getDynamicLang, getDynamicTheme);
    };
  }
  return interaction;
}

const V2_HOOKS_INSTALLED = Symbol.for("redbot.v2I18nHooksInstalled");

function installV2I18nHooks() {
  if (globalThis[V2_HOOKS_INSTALLED]) return;
  globalThis[V2_HOOKS_INSTALLED] = true;

  const { ComponentsV2Builder, V2View } = require("gralonium");

  const origBuilderToPayload = ComponentsV2Builder.prototype.toPayload;
  ComponentsV2Builder.prototype.toPayload = function (options = {}) {
    const lang = this._i18nLang || getCurrentLang();
    const accentColor = this._themeColor !== undefined ? this._themeColor : getCurrentAccentColor();
    let payload = origBuilderToPayload.call(this, options);
    if (lang === "en") payload = translatePayload(payload, lang);
    if (accentColor !== null) payload = applyAccentColorToPayload(payload, accentColor);
    return payload;
  };

  const origViewToPayload = V2View.prototype.toPayload;
  V2View.prototype.toPayload = function (options = {}) {
    const cur = langStorage.getStore();
    if (!this._i18nLang && cur) this._i18nLang = cur;
    const lang = this._i18nLang || cur || "es";
    const curTheme = getCurrentAccentColor();
    if (this._themeColor === undefined && curTheme !== null) this._themeColor = curTheme;
    const theme = this._themeColor !== undefined ? this._themeColor : curTheme;
    let payload =
      lang !== cur || theme !== curTheme
        ? runWithGuildContext({ lang, accentColor: theme }, () => origViewToPayload.call(this, options))
        : origViewToPayload.call(this, options);
    if (lang === "en") payload = translatePayload(payload, lang);
    if (theme !== null) payload = applyAccentColorToPayload(payload, theme);
    return payload;
  };

  const origViewSend = V2View.prototype.send;
  V2View.prototype.send = function (target, sendOptions = {}) {
    const cur = langStorage.getStore();
    if (!this._i18nLang && cur) this._i18nLang = cur;
    const lang = this._i18nLang || cur || "es";
    const curTheme = getCurrentAccentColor();
    if (this._themeColor === undefined && curTheme !== null) this._themeColor = curTheme;
    const theme = this._themeColor !== undefined ? this._themeColor : curTheme;
    if (lang !== cur || theme !== curTheme) {
      return runWithGuildContext({ lang, accentColor: theme }, () => origViewSend.call(this, target, sendOptions));
    }
    return origViewSend.call(this, target, sendOptions);
  };

  const origViewAttach = V2View.prototype.attach;
  V2View.prototype.attach = function (messageTarget, collectorOptions = {}) {
    const viewSelf = this;
    const cur = langStorage.getStore();
    if (!viewSelf._i18nLang && cur) viewSelf._i18nLang = cur;
    const initialLang = viewSelf._i18nLang || cur || "es";
    const getViewLang = () => viewSelf._i18nLang || initialLang;
    const curTheme = getCurrentAccentColor();
    if (viewSelf._themeColor === undefined && curTheme !== null) viewSelf._themeColor = curTheme;
    const initialTheme = viewSelf._themeColor !== undefined ? viewSelf._themeColor : curTheme;
    const getViewTheme = () => (viewSelf._themeColor !== undefined ? viewSelf._themeColor : initialTheme);

    const msg = messageTarget?.resource?.message ?? messageTarget?.message ?? messageTarget;
    const origCreate = msg?.createMessageComponentCollector;
    if (typeof origCreate !== "function") {
      return origViewAttach.call(viewSelf, messageTarget, collectorOptions);
    }

    msg.createMessageComponentCollector = function (...cArgs) {
      const collector = origCreate.apply(this, cArgs);
      if (collector && typeof collector.on === "function") {
        const origOn = collector.on.bind(collector);
        collector.on = function (ev, listener) {
          if (typeof listener !== "function") return origOn(ev, listener);
          return origOn(ev, function (...evArgs) {
            const activeLang = getViewLang();
            const activeTheme = getViewTheme();
            return runWithGuildContext({ lang: activeLang, accentColor: activeTheme }, () => {
              if (ev === "collect" && evArgs[0]) {
                wrapInteractionForLang(evArgs[0], activeLang, getViewLang, getViewTheme);
              }
              return listener.apply(this, evArgs);
            });
          });
        };
      }
      return collector;
    };

    try {
      return origViewAttach.call(viewSelf, messageTarget, collectorOptions);
    } finally {
      if (msg.createMessageComponentCollector !== origCreate) {
        delete msg.createMessageComponentCollector;
        if (msg.createMessageComponentCollector !== origCreate) {
          msg.createMessageComponentCollector = origCreate;
        }
      }
    }
  };
}

const COMMAND_DESCRIPTION_ES_TO_EN = {
  // ai
  "Comandos de inteligencia artificial, visión y humor": "Artificial intelligence, vision, and humor commands",
  "Consulta o conversa con la IA": "Ask or chat with the AI",
  "Pregunta o mensaje para la IA": "Question or prompt for the AI",
  "Imagen opcional para analizar junto a tu pregunta": "Optional image to analyze along with your question",
  // help
  "Lista interactiva de comandos disponibles": "Interactive list of available commands",
  // fun/humor subcommands (under /ai)
  "Genera una opinión sarcástica sobre un tema": "Generate a sarcastic opinion on a topic",
  "Tema a opinar": "Topic to opine on",
  "Genera una crítica directa e irónica sobre un tema": "Deliver a sharp, ironic critique of a topic",
  "Tema a criticar": "Topic to critique",
  "Genera una excusa creativa o absurda": "Generate a creative or absurd excuse",
  "Situación o contexto (opcional)": "Situation or context (optional)",
  "Genera una teoría conspirativa sobre un tema": "Generate a conspiracy theory about a topic",
  "Tema de la teoría": "Topic for the theory",
  "Genera un roast humorístico del perfil de un usuario": "Brutally roast a user's profile",
  "Usuario objetivo (opcional)": "Target user (optional)",
  "Selecciona una opción aleatoria de una lista": "Select a random option from a list",
  "Opciones separadas por coma (,) o barra (|)": "Options separated by comma (,) or pipe (|)",
  "Reacción rápida de risa irónica": "Quick ironic laugh reaction",
  // user
  "Información, avatar, banner y roles de usuario": "User information, avatar, banner, and roles",
  "Información general de un usuario": "General information about a user",
  "Usuario a consultar (opcional)": "Target user (optional)",
  "Avatar de un usuario en alta resolución": "High-resolution user avatar",
  "Banner de un usuario en alta resolución": "High-resolution user banner",
  "Lista de roles de un usuario": "List of a user's roles",
  "Lista de permisos de un usuario": "List of a user's permissions",
  "Selecciona un miembro aleatorio del servidor": "Pick a random member from the server",
  "Filtrar por rol específico (opcional)": "Filter by a specific role (optional)",
  // server
  "Información, recursos y configuración del servidor": "Server information, assets, and configuration",
  "Información general y estadísticas del servidor": "General server information and statistics",
  "Logo del servidor en alta resolución": "High-resolution server icon",
  "Banner del servidor en alta resolución": "High-resolution server banner",
  "Lista de emojis del servidor": "List of server emojis",
  "Lista de roles del servidor": "List of server roles",
  "Personaliza avatar, banner, apodo o bio del bot en el servidor": "Customize the bot's avatar, banner, nickname, or bio in this server",
  "Nuevo avatar para el bot en este servidor": "New avatar for the bot in this server",
  "Nuevo banner para el bot en este servidor": "New banner for the bot in this server",
  "Nuevo apodo del bot (máx 32 caracteres)": "New bot nickname in this server (max 32 chars)",
  "Nueva biografía del bot (máx 190 caracteres)": "New bot biography in this server (max 190 chars)",
  "Restaura el perfil original del bot en el servidor": "Restore the bot's default profile in this server",
  "Campo a restaurar (por defecto todos)": "Field to reset (defaults to all)",
  "Panel interactivo de configuración del servidor": "Interactive server configuration panel",
  // channel
  "Gestión, control y utilidades de canales": "Channel management, control, and utilities",
  "Información general y configuración de un canal": "General channel information and configuration",
  "Canal a inspeccionar (opcional, por defecto el actual)": "Channel to inspect (optional, defaults to current)",
  "Modifica el nombre de un canal": "Modify a channel's name",
  "Canal a modificar": "Channel to modify",
  "Nuevo nombre del canal": "New channel name",
  "Restringe el envío de mensajes en un canal (lock)": "Restrict sending messages in a channel (lock)",
  "Canal a restringir (opcional, por defecto el actual)": "Channel to lock (optional, defaults to current)",
  "Restaura el envío de mensajes en un canal (unlock)": "Restore sending messages in a channel (unlock)",
  "Canal a restaurar (opcional, por defecto el actual)": "Channel to unlock (optional, defaults to current)",
  "Configura el slowmode de un canal (0 desactiva, máx 6h)": "Configure channel slowmode (0 disables, max 6h)",
  "Duración (ej: 5s, 10m, 1h, 0 desactiva)": "Duration (e.g. 5s, 10m, 1h, 0 disables)",
  "Canal objetivo (opcional, por defecto el actual)": "Target channel (optional, defaults to current)",
  "Recrea y limpia completamente un canal (nuke)": "Recreate and completely wipe a channel (nuke)",
  "Clona un canal con sus permisos y configuración": "Clone a channel with its permissions and settings",
  "Canal a clonar (opcional, por defecto el actual)": "Channel to clone (optional, defaults to current)",
  "Autoriza el acceso de un usuario a un canal": "Authorize a user's access to a channel",
  "Usuario objetivo": "Target user",
  "Revoca el acceso de un usuario a un canal": "Revoke a user's access to a channel",
  "Oculta un canal para @everyone": "Hide a channel from @everyone",
  "Canal a ocultar (opcional, por defecto el actual)": "Channel to hide (optional, defaults to current)",
  "Resumen con IA de los mensajes recientes del canal": "AI summary of recent messages in the channel",
  "Cantidad de mensajes (10-100, por defecto 50)": "Number of messages (10-100, defaults to 50)",
  // role
  "Información, asignación y gestión de roles": "Role information, assignment, and management",
  "Información general de un rol": "General information about a role",
  "Rol a inspeccionar": "Role to inspect",
  "Icono de un rol en alta resolución": "High-resolution role icon",
  "Lista de miembros con un rol específico": "List of members with a specific role",
  "Rol a consultar": "Role to check",
  "Asigna un rol a un usuario": "Assign a role to a user",
  "Rol a gestionar": "Role to manage",
  "Remueve un rol de un usuario": "Remove a role from a user",
  "Modifica el nombre de un rol": "Modify a role's name",
  "Rol a modificar": "Role to modify",
  "Nuevo nombre del rol": "New role name",
  "Alterna si un rol se muestra separado en la lista (hoist)": "Toggle whether a role displays separately (hoist)",
  "Alterna si un rol es mencionable por todos": "Toggle whether a role is mentionable by everyone",
  "Asigna un rol a todos los miembros del servidor": "Assign a role to all server members",
  "Rol a asignar": "Role to assign",
  "Incluir bots (opcional)": "Include bots (optional)",
  "Remueve un rol de todos los miembros que lo tengan": "Remove a role from all members who have it",
  "Rol a remover": "Role to remove",
  "Incluir bots (por defecto no)": "Include bots (defaults to no)",
  "Asigna o remueve un rol a todos los bots": "Assign or remove a role for all bots",
  "Acción a ejecutar (añadir o remover)": "Action to execute (add or remove)",
  "Asigna o remueve un rol a todos los humanos (sin bots)": "Assign or remove a role for all humans (excluding bots)",
  "Configura o desactiva el rol automático al entrar (autorole)": "Configure or disable auto-role on join (autorole)",
  "Rol automático al entrar (omitir para desactivar)": "Auto-role on join (omit to disable)",
  "Ignorar bots (opcional)": "Ignore bots (optional)",
  "Lista de permisos de un rol": "List of a role's permissions",
  // mod
  "Comandos de moderación, sanciones y logs": "Moderation commands, sanctions, and logs",
  "Banea permanentemente a un usuario del servidor": "Permanently ban a user from the server",
  "Usuario a banear": "User to ban",
  "Motivo de la sanción (opcional)": "Reason for action (optional)",
  "Días de mensajes a eliminar (0-7)": "Days of messages to delete (0-7)",
  "Revoca el ban de un usuario por ID": "Revoke a user's ban by ID",
  "ID del usuario": "User ID",
  "Motivo del unban (opcional)": "Reason for unban (optional)",
  "Banea y desbanea al instante para limpiar mensajes recientes": "Ban and unban immediately to purge recent messages",
  "Usuario a aplicar softban": "User to softban",
  "Días de mensajes a eliminar (1-7)": "Days of messages to delete (1-7)",
  "Banea temporalmente a un usuario del servidor": "Temporarily ban a user from the server",
  "Duración (ej: 1h, 30m, 2d)": "Duration (e.g. 1h, 30m, 2d)",
  "Banea simultáneamente hasta 5 usuarios": "Ban up to 5 users at once",
  "Usuario 1": "User 1",
  "Usuario 2": "User 2",
  "Usuario 3": "User 3",
  "Usuario 4": "User 4",
  "Usuario 5": "User 5",
  "Expulsa a un usuario del servidor (kick)": "Kick a user from the server",
  "Usuario a expulsar": "User to kick",
  "Silencia temporalmente a un usuario (timeout)": "Temporarily timeout a user",
  "Usuario a silenciar": "User to timeout",
  "Duración (ej: 10m, 1h, 1d)": "Duration (e.g. 10m, 1h, 1d)",
  "Remueve el silencio (timeout) de un usuario": "Remove a user's timeout",
  "Usuario a restaurar": "User to untimeout",
  "Motivo (opcional)": "Reason (optional)",
  "Elimina múltiples mensajes recientes del canal": "Delete multiple recent messages in the channel",
  "Cantidad de mensajes a eliminar (1-100)": "Number of messages to delete (1-100)",
  "Filtrar por usuario (opcional)": "Filter by user (optional)",
  "Registra una advertencia (warn) a un usuario": "Issue a warning to a user",
  "Usuario a advertir": "User to warn",
  "Motivo de la advertencia": "Reason for warning",
  "Elimina una advertencia específica por ID": "Remove a specific warning by ID",
  "ID de la advertencia": "Warning ID",
  "Elimina todas las advertencias de un usuario": "Clear all warnings for a user",
  "Historial de sanciones y advertencias de un usuario": "User sanctions and warning history",
  "Usuario a consultar": "User to check",
  "Configura el canal de logs de moderación": "Configure the moderation logs channel",
  "Canal de texto para logs": "Text channel for logs",
  "Desactiva el canal de logs del servidor": "Disable the server logs channel",
  // util
  "Utilidades y herramientas multimedia": "Utilities and multimedia tools",
  "Latencia actual del bot y conexión API": "Current bot latency and API connection",
  "Información técnica y estadísticas del bot": "Technical information and bot statistics",
  "Enlaces de invitación y servidor de soporte": "Invite links and support server",
  "Configura o consulta el prefix del servidor": "Configure or check the server prefix",
  "Nuevo prefix (omitir para ver el actual)": "New prefix (omit to view current)",
  "Reinicia tu memoria de conversación con la IA": "Reset your AI conversation history",
  "Activa tu estado AFK (ausente) en el servidor": "Set your AFK (away) status in the server",
  "Motivo de ausencia (opcional)": "AFK reason (optional)",
  "Amplía un emoji personalizado o estándar en alta resolución": "Enlarge a custom or standard emoji in high resolution",
  "Emoji personalizado o estándar a ampliar": "Custom or standard emoji to enlarge",
  "Traduce texto a otro idioma": "Translate text to another language",
  "Texto a traducir": "Text to translate",
  "Idioma destino (ej: es, en, fr, de)": "Target language (e.g. es, en, fr, de)",
  "Descarga un video desde un enlace (TikTok, X, Instagram, Reddit)": "Download a video from a link (TikTok, X, Instagram, Reddit)",
  "URL o enlace del video": "Video URL or link",
  "Analiza y describe el contenido de una imagen con IA": "Analyze and describe an image with AI",
  "Imagen a analizar (jpg, png, gif, webp)": "Image to analyze (jpg, png, gif, webp)",
  "Transcribe un archivo de audio o video a texto": "Transcribe an audio or video file to text",
  "Audio o video a transcribir (mp3, wav, ogg, webm, mp4, mov — máx 25MB)": "Audio or video to transcribe (mp3, wav, ogg, webm, mp4, mov — max 25MB)",
  "Envía un anuncio por DM a los miembros del servidor": "Send a DM announcement to server members",
  "Título del anuncio": "Announcement title",
  "Contenido del mensaje": "Message content",
  "Filtrar solo miembros con este rol": "Filter only members with this role",
  "Excluir miembros con este rol": "Exclude members with this role",
  "Excluir un usuario específico": "Exclude a specific user",
  "Imagen opcional para el anuncio": "Optional image for the announcement",
  "Genera un resumen conciso de un texto largo con IA": "Generate a concise AI summary of long text",
  "Texto a resumir": "Text to summarize",
  "Crea una encuesta interactiva en el canal": "Create an interactive poll in the channel",
  "Pregunta de la encuesta": "Poll question",
  "Duración en horas (1-768, por defecto 24)": "Duration in hours (1-768, defaults to 24)",
  "Permitir múltiples respuestas (opcional)": "Allow multiple answers (optional)",
  "Programa un recordatorio personal": "Schedule a personal reminder",
  "Tiempo de espera (ej: 30m, 2h, 1d)": "Wait time (e.g. 30m, 2h, 1d)",
  "Nota o mensaje del recordatorio": "Reminder note or message",
  "Extrae el texto visible de una imagen (OCR)": "Extract visible text from an image (OCR)",
  "Imagen con texto (jpg, png, gif, webp)": "Image with text (jpg, png, gif, webp)",
  "Lista o cancela tus recordatorios activos": "List or cancel your active reminders",
  "Configura o consulta el idioma del servidor o tu idioma personal": "Configure or check the server or personal language",
  "Idioma del servidor o personal (es / en)": "Server or personal language (es / en)",
  // Phase 2: /mod purge, /mod history, /mod case, /channel unhide
  "Filtrar tipo de mensajes (opcional)": "Filter message type (optional)",
  "Solo mensajes que contengan este texto (opcional)": "Only messages containing this text (optional)",
  "Consulta el historial unificado de moderación de un usuario": "View a user's unified moderation history",
  "Usuario a consultar": "User to check",
  "Filtrar por tipo de sanción (opcional)": "Filter by sanction type (optional)",
  "Consulta o edita la razón de un caso de moderación": "View or edit the reason of a moderation case",
  "ID del caso o advertencia": "Case or warning ID",
  "Nueva razón para actualizar el caso (opcional)": "New reason to update the case (optional)",
  "Vuelve visible un canal oculto para @everyone": "Unhide a hidden channel for @everyone",
  "Canal a mostrar (opcional, por defecto el actual)": "Channel to unhide (optional, defaults to current)",
  // Phase 3: /help autocomplete
  "Buscar detalle de un comando específico (opcional)": "Look up details for a specific command (optional)",
  "Comandos personalizados, TagScript, embeds, temporizadores y reglas": "Custom commands, TagScript, embeds, timers, and rules",
  "Crea un comando personalizado o auto-respuesta con TagScript (hasta 500)": "Create a custom command or auto-response with TagScript (up to 500)",
  "Nombre del comando o texto activador": "Command name or trigger text",
  "Texto / TagScript ({user}, {server}, {if(...)}, {embed:...})": "Text / TagScript ({user}, {server}, {if(...)}, {embed:...})",
  "Cómo se activa": "How it triggers",
  "Nombre de plantilla embed a adjuntar (opcional)": "Embed template name to attach (optional)",
  "Elimina un comando personalizado": "Delete a custom command",
  "Nombre/activador a eliminar": "Name/trigger to delete",
  "Lista los comandos personalizados del servidor": "List server custom commands",
  "Guarda una plantilla de Embed reutilizable (hasta 500)": "Save a reusable Embed template (up to 500)",
  "Nombre corto de la plantilla (sin espacios)": "Short template name (no spaces)",
  "Contenido principal (soporta TagScript)": "Main content (supports TagScript)",
  "Título del embed (opcional)": "Embed title (optional)",
  "Color hex (ej: #ff383d)": "Hex color (e.g. #ff383d)",
  "URL de imagen grande (opcional)": "Large image URL (optional)",
  "URL de miniatura (opcional)": "Thumbnail URL (optional)",
  "Texto del pie (opcional)": "Footer text (optional)",
  "Previsualiza o envía una plantilla de Embed guardada": "Preview or send a saved Embed template",
  "Nombre de la plantilla": "Template name",
  "Canal donde enviarla (opcional)": "Channel to send it to (optional)",
  "Elimina una plantilla de Embed": "Delete an Embed template",
  "Lista todas las plantillas de Embed del servidor": "List all saved Embed templates in the server",
  "Crea un mensaje automático recurrente en un canal (hasta 100)": "Create a recurring auto message in a channel (up to 100)",
  "Canal destino": "Target channel",
  "Cada cuánto enviar (ej: 15m, 1h, 6h, 1d)": "How often to send (e.g. 15m, 1h, 6h, 1d)",
  "Texto del mensaje (opcional si indicas embed)": "Message text (optional if embed template is set)",
  "Nombre de plantilla embed (opcional)": "Embed template name (optional)",
  "Elimina un mensaje automático recurrente por su ID": "Delete a recurring auto message by ID",
  "ID del temporizador": "Timer ID",
  "Lista los mensajes automáticos recurrentes del servidor": "List server recurring auto messages",
  "Crea una regla lógica de automatización del servidor (hasta 50)": "Create a logical server automation rule (up to 50)",
  "Nombre corto de la regla": "Short rule name",
  "Evento disparador": "Trigger event",
  "Condición a evaluar": "Condition to evaluate",
  "Valor para la condición (texto, ID o días)": "Condition value (text, ID, or days)",
  "Acción a ejecutar": "Action to run",
  "Texto, ID de rol o canalId|mensaje": "Text, role ID, or channelId|message",
  "Elimina una regla lógica de automatización": "Delete a logical automation rule",
  "Nombre de la regla": "Rule name",
  "Lista las reglas lógicas de automatización del servidor": "List server automation rules",
  "Recupera mensajes eliminados recientemente en el canal (hasta 100)": "Recover recently deleted messages in this channel (up to 100)",
  "Número del mensaje borrado (1 = último, hasta 100)": "Deleted message index (1 = latest, up to 100)",
  "Elimina mensajes automáticamente tras un tiempo límite en un canal": "Automatically delete messages after a time limit in a channel",
  "Acción a realizar": "Action to perform",
  "Tiempo máximo de vida (ej: 30s, 5m, 1h, 1d)": "Max message lifetime (e.g. 30s, 5m, 1h, 1d)",
  "Canal objetivo (opcional, por defecto actual)": "Target channel (optional, defaults to current)",
  "Qué mensajes borrar": "Which messages to delete",
  "Fija un mensaje anclado que siempre reaparece al final del canal": "Pin a sticky message that always reposts at the bottom",
  "Texto del mensaje anclado": "Sticky message text",
  "Plantilla embed de /auto embedadd (opcional)": "Embed template from /auto embedadd (optional)",
  "Canal objetivo (opcional)": "Target channel (optional)",
  "Crea canales temporales con autodestrucción o un Hub Join-to-Create": "Create self-destructing temporary channels or a Join-to-Create hub",
  "Crear canal temporal o configurar Hub de voz": "Create timed channel or configure Voice Hub",
  "Nombre del canal temporal o plantilla ({user})": "Temporary channel name or template ({user})",
  "Duración (ej: 30m, 2h, 1d)": "Duration (e.g. 30m, 2h, 1d)",
  "Tipo de canal temporal": "Temporary channel type",
  "Canal de voz que actuará como Hub Join-to-Create": "Voice channel to act as Join-to-Create Hub",
  "Vincula un canal de voz con un canal de texto privado dinámico (Voice-Text Linking)": "Link a voice channel to a dynamic private text channel",
  "Acción": "Action",
  "Canal de voz": "Voice channel",
  "Canal de texto privado a desbloquear al entrar": "Private text channel unlocked on join",
  "Bienvenidas, despedidas, cumpleaños e invitaciones": "Welcomes, goodbyes, birthdays, and invite tracker",
  "Configura o prueba el canal y mensaje de bienvenida": "Configure or test the welcome channel and message",
  "Activar o desactivar": "Enable or disable",
  "Canal de bienvenidas": "Welcome channel",
  "Texto ({user}, {server}, {memberCount}, {inviter})": "Text ({user}, {server}, {memberCount}, {inviter})",
  "Mensaje privado opcional al entrar": "Optional DM message on join",
  "Enviar una vista previa de prueba": "Send a test preview",
  "Configura o prueba el canal y embed de despedidas (separado de bienvenidas)": "Configure or test a separate goodbye channel and embed",
  "Canal dedicado para despedidas": "Dedicated goodbye channel",
  "Texto ({user.tag}, {server}, {memberCount})": "Text ({user.tag}, {server}, {memberCount})",
  "Registra o borra tu fecha de cumpleaños en el servidor": "Save or delete your birthday in this server",
  "Día (1-31, omitir para borrar)": "Day (1-31, omit to remove)",
  "Mes (1-12)": "Month (1-12)",
  "Año de nacimiento (opcional)": "Birth year (optional)",
  "Lista los cumpleaños registrados en el servidor": "List registered birthdays in this server",
  "Configura el canal, rol temporal (24h) y mensaje de cumpleaños": "Configure birthday channel, 24h role, and message",
  "Canal donde anunciar cumpleaños": "Channel for birthday announcements",
  "Rol temporal de cumpleañero (opcional)": "Temporary birthday role (optional)",
  "Mensaje ({user}, {server}, {age})": "Message ({user}, {server}, {age})",
  "Consulta las invitaciones de un usuario": "Check a user's invite stats",
  "Ranking de miembros con más invitaciones": "Leaderboard of top inviters",
  "Suma o resta invitaciones bonus a un usuario": "Add or remove bonus invites for a user",
  "Cantidad (ej: 5 o -2)": "Amount (e.g. 5 or -2)",
  "Configura o quita un rol de recompensa por invitaciones": "Set or remove an invite milestone role reward",
  "Cantidad de invitaciones requeridas": "Required invite count",
  "Rol recompensa (omitir para eliminar)": "Reward role (omit to remove)",
  "Alertas instantáneas de YouTube, Twitch, Kick, TikTok y Reddit": "Instant alerts for YouTube, Twitch, Kick, TikTok, and Reddit",
  "Suscribe un canal de Discord a notificaciones sociales": "Subscribe a Discord channel to social alerts",
  "Red o plataforma social": "Social platform",
  "Usuario, @handle, channel_id o subreddit (ej: r/memes)": "User, @handle, channel_id, or subreddit (e.g. r/memes)",
  "Canal de Discord donde publicar alertas": "Discord channel to post alerts",
  "Mensaje personalizado ({author}, {url}, {title})": "Custom message ({author}, {url}, {title})",
  "Elimina una alerta social configurada": "Remove a configured social feed",
  "Plataforma": "Platform",
  "Cuenta o subreddit a quitar": "Account or subreddit to remove",
  "Lista las alertas sociales activas del servidor": "List active social feeds in the server",
  "Prueba manualmente una alerta social y muestra su última publicación": "Manually test a social feed and preview latest post",
  "Cuenta o subreddit": "Account or subreddit",
  "Configura el filtro automático ampliado y respuestas personalizadas": "Configure extended AutoMod filter and custom responses",
  "Activar o desactivar AutoMod": "Enable or disable AutoMod",
  "Sanción al detectar infracción": "Sanction on rule violation",
  "Detectar mensajes repetidos rápidos": "Detect rapid repeated spam messages",
  "Bloquear invitaciones de Discord": "Block Discord invite links",
  "Bloquear enlaces http/https": "Block http/https links",
  "Bloquear exceso de mayúsculas": "Block excessive uppercase text",
  "Bloquear menciones masivas (>=5)": "Block mass mentions (>=5)",
  "Lista separada por comas de palabras bloqueadas": "Comma-separated list of blocked words",
  "Respuesta custom al sancionar ({user}, {reason})": "Custom response on sanction ({user}, {reason})",
  "Configura el canal de Drama Watcher para moderar con botones y emojis": "Configure Drama Watcher channel to moderate via buttons/emojis",
  "Canal privado para alertas interactivas (omitir para desactivar)": "Private channel for interactive alerts (omit to disable)",
  "Paneles de roles por reacción o botón (normales, únicos o temporales)": "Reaction or button role panels (normal, unique, or temporary)",
  "Acción sobre paneles de roles": "Action on role panels",
  "Nombre corto del panel (ej: colores)": "Short panel name (e.g. colors)",
  "Rol a vincular": "Role to bind",
  "Emoji de reacción/botón (ej: 🔴)": "Reaction/button emoji (e.g. 🔴)",
  "Texto del botón o título del panel": "Button label or panel title",
  "Comportamiento del panel": "Panel behavior",
  "Duración si es temporal (ej: 2h, 1d)": "Duration if temporary (e.g. 2h, 1d)",
  "Canal donde publicar el panel": "Channel to publish panel in",
  "Asigna y quita un rol automáticamente al entrar o salir de canales de voz": "Automatically grant/remove a role on voice join/leave",
  "Rol a otorgar en voz": "Role to grant in voice",
  "Canal de voz específico (omitir para cualquiera)": "Specific voice channel (omit for any)",
  "Asigna un rol temporal a un usuario que se quita solo al expirar": "Assign a temporary role that auto-expires",
  "Rol temporal": "Temporary role",
  "Duración (ej: 30m, 2h, 7d)": "Duration (e.g. 30m, 2h, 7d)",
  "Sistema de tickets de soporte y transcripciones": "Support tickets and transcript system",
  "Configura categoría, rol de soporte y canal de transcripciones": "Configure ticket category, support role, and transcript logs",
  "Categoría donde se crearán los tickets": "Category where tickets will be created",
  "Canal donde guardar transcripciones": "Channel to save transcripts",
  "Rol del equipo de soporte": "Support team role",
  "Mensaje de bienvenida dentro del ticket": "Welcome message inside tickets",
  "Envía un panel interactivo para abrir tickets en un canal": "Send an interactive ticket creation panel to a channel",
  "Canal donde enviar el panel (opcional, por defecto actual)": "Channel to send panel to (optional, defaults to current)",
  "Título del panel": "Panel title",
  "Descripción del panel": "Panel description",
  "Etiqueta o motivo del botón (ej: Soporte)": "Button label or category (e.g. Support)",
  "Texto del botón o placeholder del menú": "Button text or menu placeholder",
  "Opciones del menú separadas por ; (emoji|Nombre|Subtexto|Detalle)": "Dropdown options separated by ; (emoji|Name|Subtext|Detail)",
  "Abre un ticket de soporte": "Open a support ticket",
  "Motivo o categoría (opcional)": "Reason or category (optional)",
  "Cierra el ticket actual y guarda su transcripción": "Close the current ticket and save its transcript",
  "Motivo de cierre (opcional)": "Close reason (optional)",
  "Añade a un usuario al ticket actual": "Add a user to the current ticket",
  "Usuario a añadir": "User to add",
  "Quita el acceso de un usuario al ticket actual": "Remove a user from the current ticket",
  "Usuario a retirar": "User to remove",
  "Reclama el ticket actual como miembro del equipo": "Claim the current ticket as staff",
  "Exporta el historial completo (.html y .txt) del ticket actual": "Export full history (.html & .txt) of current ticket",
  // 2026 New & Modernized Commands
  "Busca mensajes en el historial del servidor con búsqueda nativa e IA": "Search server history with native search and AI",
  "Pregunta o tema a buscar en el servidor": "Question or topic to search in the server",
  "Limitar la búsqueda a un canal específico (opcional)": "Limit search to a specific channel (optional)",
  "Filtrar mensajes enviados por un usuario (opcional)": "Filter messages sent by a user (optional)",
  "Filtrar por tipo de contenido (opcional)": "Filter by content type (optional)",
  "Establece el estado de un canal de voz o activa el auto-estado por juego": "Set a voice channel status or toggle game auto-status",
  "Nuevo estado del canal de voz (usa clear para limpiarlo)": "New voice channel status (use clear to remove)",
  "Canal de voz objetivo (por defecto en el que estás conectado)": "Target voice channel (defaults to your current VC)",
  "Activa o desactiva el auto-estado según el juego/actividad": "Enable or disable auto-status based on game/activity",
  "Limpia el estado actual del canal de voz": "Clear the current voice channel status",
  "Convierte lenguaje natural en reglas nativas de Discord AutoMod (0ms)": "Convert natural language into native Discord AutoMod rules",
  "Describe la regla (ej: bloquea links acortados e invitaciones excepto @Mods)": "Describe rule (e.g. block short links and invites except @Mods)",
  "Crear regla con IA o gestionar reglas nativas existentes": "Create rule with AI or manage existing native rules",
  "Canal donde Discord enviará alertas de esta regla (opcional)": "Channel where Discord sends alerts for this rule (optional)",
  "Rol que ignorará esta regla (opcional)": "Role exempt from this rule (optional)",
  "Canal donde esta regla no aplicará (opcional)": "Channel exempt from this rule (optional)",
  "Consulta o edita el color (sólido, degradado o holográfico) de un rol": "View or edit a role's color (solid, gradient, or holographic)",
  "Rol a consultar o editar": "Role to inspect or edit",
  "Nuevo color hex primario para editar el rol (ej: #ff383d)": "New primary hex color to edit role (e.g. #ff383d)",
  "Color hex secundario para estilo degradado (opcional)": "Secondary hex color for gradient style (optional)",
  "Aplicar estilo holográfico oficial de Discord": "Apply official Discord holographic style",
  "Lista de permisos de un rol (globales o en un canal específico)": "List a role's permissions (global or in a channel)",
  "Canal específico para ver permisos efectivos (opcional)": "Specific channel to inspect effective permissions (optional)",
  "Lista de permisos de un usuario (en el servidor o en un canal)": "List a user's permissions (server-wide or in a channel)",
  "Opciones separadas por / (de 2 a 10, soporta emoji al inicio)": "Options separated by / (2 to 10, supports leading emoji)",
  // Phase 5: /role temprole
  "Asigna, lista o revoca roles temporales en el servidor": "Assign, list, or revoke temporary roles in the server",
  "Acción a realizar (por defecto asignar)": "Action to perform (defaults to assign)",
  // Phase 6: /ai search, /feeds add, /community invitereward
  "Orden de los resultados (opcional)": "Sort order for results (optional)",
  "Limitar antigüedad (ej: 24h, 7d, 30d)": "Limit message age (e.g. 24h, 7d, 30d)",
  "Rol a mencionar en la alerta (opcional)": "Role to mention in the alert (optional)",
  "Configura, lista o quita roles de recompensa por invitaciones": "Configure, list, or remove invite reward roles",
  "Cantidad de invitaciones requeridas (omitir para listar)": "Required number of invites (omit to list)",
};

const CHOICE_NAME_ES_TO_EN = {
  "Todo": "All",
  "Biografía": "Biography",
  "Apodo": "Nickname",
  "Añadir": "Add",
  "Quitar": "Remove",
  "Sí": "Yes",
  "Español (es)": "Spanish (es)",
  "Exacto (prefijo)": "Exact (prefix)",
  "Empieza con": "Starts with",
  "Contiene": "Contains",
  "Mensaje enviado": "Message sent",
  "Miembro nuevo": "Member joined",
  "Entra a voz": "Voice joined",
  "Siempre": "Always",
  "Mensaje contiene texto": "Message contains text",
  "Tiene rol (ID)": "Has role (ID)",
  "Es bot": "Is bot",
  "No es bot": "Not a bot",
  "En canal (ID)": "In channel (ID)",
  "Cuenta menor a X días": "Account newer than X days",
  "Enviar mensaje en canal": "Send message in channel",
  "Enviar DM al usuario": "Send DM to user",
  "Dar rol (ID)": "Add role (ID)",
  "Quitar rol (ID)": "Remove role (ID)",
  "Borrar mensaje": "Delete message",
  "Configurar": "Configure",
  "Ver lista": "View list",
  "Todos": "All",
  "Solo bots": "Bots only",
  "Solo humanos": "Humans only",
  "Fijar": "Pin sticky",
  "Canal con temporizador": "Timed channel",
  "Configurar Voice Hub": "Configure Voice Hub",
  "Desactivar Voice Hub": "Disable Voice Hub",
  "Texto": "Text",
  "Voz": "Voice",
  "Vincular": "Link",
  "Desvincular": "Unlink",
  "Listar": "List",
  "Activar": "Enable",
  "Desactivar": "Disable",
  "Solo borrar": "Delete only",
  "Borrar + Warn": "Delete + Warn",
  "Borrar + Mute 5m": "Delete + Mute 5m",
  "Borrar + Kick": "Delete + Kick",
  "Crear panel": "Create panel",
  "Añadir rol al panel": "Add role to panel",
  "Quitar rol del panel": "Remove role from panel",
  "Publicar / actualizar panel": "Publish / update panel",
  "Listar paneles": "List panels",
  "Eliminar panel": "Delete panel",
  "Normal (poner/quitar)": "Normal (toggle)",
  "Único (solo 1 por panel)": "Unique (only 1 per panel)",
  "Verificación (solo poner)": "Verify (add only)",
  "Temporal (expira tras tiempo)": "Temporary (auto-expires)",
  "Enlaces": "Links",
  "Imágenes": "Images",
  "Archivos": "Files",
  "Activar auto-estado por juego": "Enable game auto-status",
  "Desactivar auto-estado": "Disable auto-status",
  "Crear con IA": "Create with AI",
  "Listar / Gestionar reglas": "List / Manage rules",
  "Sí (estilo holográfico)": "Yes (holographic style)",
  // Phase 2: /mod purge, /mod history
  "Solo bots": "Bots only",
  "Solo humanos": "Humans only",
  "Con enlaces": "With links",
  "Con adjuntos": "With attachments",
  "Con embeds": "With embeds",
  "Advertencia": "Warning",
  "Silencio": "Mute",
  "Expulsión": "Kick",
  "Baneo": "Ban",
  "Baneo temporal": "Tempban",
  "Softban": "Softban",
  // Phase 5: /role temprole
  "Asignar": "Assign",
  "Listar activos": "List active",
  "Revocar": "Revoke",
  // Phase 6: /ai search
  "Relevancia": "Relevance",
  "Más recientes": "Most recent",
};

const CONTEXT_MENU_NAME_ES_TO_EN = {
  "Traducir": "Translate",
  "Extraer texto (OCR)": "Extract text (OCR)",
  "Transcribir audio": "Transcribe audio",
  "Resumir mensaje": "Summarize message",
  "Recordar después": "Remind me later",
  "Expediente Mod": "Mod Dossier",
};

function buildEnLocaleMap(enText, maxLen, existing = null) {
  const clipped = String(enText).slice(0, maxLen);
  return {
    "en-US": clipped,
    "en-GB": clipped,
    ...(existing && typeof existing === "object" ? existing : {}),
  };
}

function localizeCommandNode(node) {
  if (!node || typeof node !== "object") return node;

  if (typeof node.description === "string" && node.description.trim()) {
    const mappedDesc =
      COMMAND_DESCRIPTION_ES_TO_EN[node.description] ?? translateText(node.description, "en");
    if (mappedDesc && typeof mappedDesc === "string") {
      node.description_localizations = buildEnLocaleMap(
        mappedDesc,
        100,
        node.description_localizations
      );
    }
  }

  if (Array.isArray(node.choices)) {
    for (const choice of node.choices) {
      if (!choice || typeof choice.name !== "string") continue;
      const mappedChoice =
        CHOICE_NAME_ES_TO_EN[choice.name] ?? translateText(choice.name, "en");
      if (mappedChoice && typeof mappedChoice === "string") {
        choice.name_localizations = buildEnLocaleMap(
          mappedChoice,
          100,
          choice.name_localizations
        );
      }
    }
  }

  if (Array.isArray(node.options)) {
    for (const option of node.options) {
      localizeCommandNode(option);
    }
  }

  return node;
}

function localizeCommand(cmdJson) {
  if (!cmdJson || typeof cmdJson !== "object") return cmdJson;

  if ((cmdJson.type === 2 || cmdJson.type === 3) && typeof cmdJson.name === "string") {
    const mappedName =
      CONTEXT_MENU_NAME_ES_TO_EN[cmdJson.name] ?? translateText(cmdJson.name, "en");
    if (mappedName && typeof mappedName === "string") {
      cmdJson.name_localizations = buildEnLocaleMap(
        mappedName,
        32,
        cmdJson.name_localizations
      );
    }
  }

  return localizeCommandNode(cmdJson);
}

installV2I18nHooks();

module.exports = {
  DEFAULT_RED_INT,
  normalizeLang,
  detectLocaleLang,
  t,
  getCurrentLang,
  runWithLang,
  parseHexColorInt,
  getCurrentAccentColor,
  runWithTheme,
  runWithGuildContext,
  translateEmbed,
  translateModal,
  translatePayload,
  applyAccentColorToEmbed,
  applyAccentColorToPayload,
  wrapInteractionForLang,
  localizeCommand,
};
