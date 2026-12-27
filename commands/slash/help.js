const { CommandBuilder, ComponentsV2Builder, MessageFlags, ParamsBuilder, V2Text, V2View } = require("gralonium");
const { getId, RED, USER_APP_CONFIG } = require("../../src/config");
const { getPrefix } = require("../../src/guild");
const { THIRD_PARTY_MESSAGE } = require("../../src/shared/ui");
const { Logger, handleCommandError, INVITE_URL, SUPPORT_URL } = require("../../src/runtime");
const log = new Logger("CMD_HELP");

const IDS = {
  ai: () => getId("ai"),
  util: () => getId("util"),
  user: () => getId("user"),
  mod: () => getId("mod"),
  server: () => getId("server"),
  role: () => getId("role"),
  channel: () => getId("channel"),
  tickets: () => getId("tickets"),
  auto: () => getId("auto"),
  feeds: () => getId("feeds"),
  community: () => getId("community"),
};

// ─────────────────────────────────────────────
//  CATEGORÍAS
// ─────────────────────────────────────────────

const CATEGORIES = [
  "utilidad",
  "ai",
  "moderacion",
  "servidor",
  "usuario",
  "roles",
  "canal",
  "tickets",
  "automatizacion",
  "comunidad",
];

const CATEGORY_LABELS = {
  utilidad: "Utilidad",
  ai: "IA",
  moderacion: "Moderación",
  servidor: "Servidor",
  usuario: "Usuario",
  roles: "Roles",
  canal: "Canal",
  tickets: "Tickets",
  automatizacion: "Auto",
  comunidad: "Comunidad",
};

// ─────────────────────────────────────────────
//  COMANDOS
// ─────────────────────────────────────────────

const getCommands = () => ({
  ai: {
    ask: {
      short: "ask",
      slash: "ai ask",
      id: IDS.ai(),
      usage: ".ask <pregunta>",
      aliases: ["ia", "ai"],
      description: "Hazle una pregunta o envíale una imagen a la IA.",
    },
    askreset: {
      short: "askreset",
      slash: "ai askreset",
      id: IDS.ai(),
      usage: ".askreset",
      aliases: ["reset", "aireset"],
      description: "Limpia tu historial de conversación con la IA.",
    },
    transcribe: {
      short: "transcribe",
      slash: "ai transcribe",
      id: IDS.ai(),
      usage: ".transcribe <url | adjunto>",
      aliases: ["transcribir"],
      description: "Transcribe un audio o video a texto.",
    },
    describe: {
      short: "describe",
      slash: "ai describe",
      id: IDS.ai(),
      usage: ".describe <url | adjunto>",
      aliases: ["describir"],
      description: "Describe el contenido de una imagen.",
    },
    resume: {
      short: "resume",
      slash: "ai resume",
      id: IDS.ai(),
      usage: ".resume <texto>",
      aliases: ["resumir", "summarize"],
      description: "Resume un texto largo de 100 caracteres o más.",
    },
    ocr: {
      short: "ocr",
      slash: "ai ocr",
      id: IDS.ai(),
      usage: ".ocr <url | adjunto>",
      aliases: ["leer", "extraer"],
      description: "Extrae el texto de una imagen.",
    },
    opinion: {
      short: "opinion",
      slash: "ai opinion",
      id: IDS.ai(),
      usage: ".opinion <tema>",
      aliases: ["op", "opina"],
      description: "Pide mi opinión sin filtro sobre algo.",
    },
    critica: {
      short: "critica",
      slash: "ai critica",
      id: IDS.ai(),
      usage: ".critica <tema>",
      aliases: ["criticar", "criticize"],
      description: "Te doy una crítica despiadada de algo.",
    },
    excusa: {
      short: "excusa",
      slash: "ai excusa",
      id: IDS.ai(),
      usage: ".excusa [situacion]",
      aliases: ["coartada", "excuse"],
      description: "Genera una excusa ridícula pero creativa.",
    },
    teoria: {
      short: "teoria",
      slash: "ai teoria",
      id: IDS.ai(),
      usage: ".teoria <tema>",
      aliases: ["conspira", "conspiracion", "theory"],
      description: "Una teoría conspirativa sobre cualquier cosa.",
    },
    roast: {
      short: "roast",
      slash: "ai roast",
      id: IDS.ai(),
      usage: ".roast [@usuario]",
      aliases: ["quemar", "burn"],
      description: "Critica despiadadamente a un usuario.",
    },
    search: {
      short: "aisearch",
      slash: "ai search",
      id: IDS.ai(),
      usage: ".aisearch <consulta>",
      aliases: ["buscar", "searchmsg", "findmsg"],
      description: "Busca mensajes en el servidor con búsqueda nativa e IA.",
    },
  },
  utilidad: {
    afk: {
      short: "afk",
      slash: "util afk",
      id: IDS.util(),
      usage: ".afk [razón]",
      aliases: ["ausente"],
      description: "Establece tu estado como ausente (AFK).",
    },
    jumbo: {
      short: "jumbo",
      slash: "util jumbo",
      id: IDS.util(),
      usage: ".jumbo <emoji>",
      aliases: ["emojijumbo", "bigemoji"],
      description: "Muestra un emoji en tamaño grande.",
    },
    ping: {
      short: "ping",
      slash: "util ping",
      id: IDS.util(),
      usage: ".ping",
      aliases: [],
      description: "Muestra la latencia actual del bot.",
    },
    botinfo: {
      short: "botinfo",
      slash: "util botinfo",
      id: IDS.util(),
      usage: ".botinfo",
      aliases: ["bot", "info"],
      description: "Muestra información general del bot.",
    },
    invite: {
      short: "invite",
      slash: "util invite",
      id: IDS.util(),
      usage: ".invite",
      aliases: ["inv"],
      description: "Envía la invitación del bot y el servidor de soporte.",
    },
    setprefix: {
      short: "setprefix",
      slash: "util setprefix",
      id: IDS.util(),
      usage: ".setprefix <nuevo>",
      aliases: ["prefix"],
      description: "Cambia o muestra el prefijo del bot en este servidor.",
    },
    translate: {
      short: "translate",
      slash: "util translate",
      id: IDS.util(),
      usage: ".translate <texto> [idioma]",
      aliases: ["traducir", "trans"],
      description: "Traduce texto a otro idioma.",
    },
    download: {
      short: "download",
      slash: "util download",
      id: IDS.util(),
      usage: ".download <url>",
      aliases: ["dl", "video", "bajar"],
      description: "Descarga un video desde un enlace.",
    },
    dm: {
      short: "dmall",
      slash: "util dm",
      id: IDS.util(),
      usage: ".dmall <titulo>,<texto> [--solo @rol]",
      aliases: ["dm", "dmeveryone", "dmerveryone"],
      description: "Envía un mensaje privado a miembros del servidor.",
    },
    choose: {
      short: "choose",
      slash: "util choose",
      id: IDS.util(),
      usage: ".choose <op1, op2, ...>",
      aliases: ["elegir", "escoger", "pick"],
      description: "Elige una opción al azar entre varias.",
    },
    lol: {
      short: "lol",
      slash: "util lol",
      id: IDS.util(),
      usage: ".lol",
      aliases: [],
      description: "Ríete de algo así bien jaja.",
    },
    poll: {
      short: "poll",
      slash: "util poll",
      id: IDS.util(),
      usage: ".poll <pregunta> / <op1> / <op2>",
      aliases: ["encuesta"],
      description: "Crea una encuesta nativa de Discord.",
    },
    remind: {
      short: "remind",
      slash: "util remind",
      id: IDS.util(),
      usage: ".remind <tiempo> <texto>",
      aliases: ["recordar", "recordatorio", "reminder"],
      description: "Te recuerda algo por mensaje privado.",
    },
    reminders: {
      short: "reminders",
      slash: "util reminders",
      id: IDS.util(),
      usage: ".reminders",
      aliases: ["recordatorios", "myreminders"],
      description: "Lista o cancela tus recordatorios activos.",
    },
    setlang: {
      short: "setlang",
      slash: "util setlang",
      id: IDS.util(),
      usage: ".setlang [es|en]",
      aliases: ["lang", "idioma"],
      description: "Cambia o muestra el idioma del servidor o personal.",
    },
  },
  usuario: {
    info: {
      short: "user",
      slash: "user info",
      id: IDS.user(),
      usage: ".user [@usuario]",
      aliases: ["userinfo", "ui", "whois"],
      description: "Muestra información general de un usuario.",
    },
    avatar: {
      short: "avatar",
      slash: "user avatar",
      id: IDS.user(),
      usage: ".avatar [@usuario]",
      aliases: ["av", "useravatar", "pfp"],
      description: "Muestra el avatar de un usuario.",
    },
    banner: {
      short: "ubanner",
      slash: "user banner",
      id: IDS.user(),
      usage: ".ubanner [@usuario]",
      aliases: ["userbanner", "banner", "ub"],
      description: "Muestra el banner de un usuario.",
    },
    roles: {
      short: "uroles",
      slash: "user roles",
      id: IDS.user(),
      usage: ".uroles [@usuario]",
      aliases: ["userroles", "ur"],
      description: "Muestra los roles de un usuario.",
    },
    permissions: {
      short: "userperms",
      slash: "user permissions",
      id: IDS.user(),
      usage: ".userperms [@usuario] [#canal]",
      aliases: ["perms", "permissions", "uperms", "up"],
      description: "Muestra los permisos de un usuario en el servidor o en un canal.",
    },
    random: {
      short: "randomuser",
      slash: "user random",
      id: IDS.user(),
      usage: ".randomuser [@rol]",
      aliases: ["urandom", "userrandom", "ruser"],
      description: "Elige a un miembro del servidor al azar.",
    },
  },
  moderacion: {
    ban: {
      short: "ban",
      slash: "mod ban",
      id: IDS.mod(),
      usage: ".ban <@usuario> [razón]",
      aliases: ["modban"],
      description: "Banea a un usuario del servidor.",
    },
    unban: {
      short: "unban",
      slash: "mod unban",
      id: IDS.mod(),
      usage: ".unban <id> [razón]",
      aliases: ["modunban", "desbanear"],
      description: "Desbanea a un usuario por ID.",
    },
    softban: {
      short: "softban",
      slash: "mod softban",
      id: IDS.mod(),
      usage: ".softban <@usuario> [razón]",
      aliases: ["modsoftban", "sban", "sb"],
      description: "Banea y desbanea al instante para borrar mensajes recientes.",
    },
    tempban: {
      short: "tempban",
      slash: "mod tempban",
      id: IDS.mod(),
      usage: ".tempban <@usuario> <tiempo> [razón]",
      aliases: ["modtempban", "tban", "tb"],
      description: "Banea a un usuario por un tiempo determinado.",
    },
    massban: {
      short: "massban",
      slash: "mod massban",
      id: IDS.mod(),
      usage: ".massban <@u1> [@u2] ... [razón]",
      aliases: ["modmassban", "mban", "mb"],
      description: "Banea hasta 5 usuarios seleccionados.",
    },
    kick: {
      short: "kick",
      slash: "mod kick",
      id: IDS.mod(),
      usage: ".kick <@usuario> [razón]",
      aliases: ["modkick", "expulsar"],
      description: "Expulsa a un usuario del servidor.",
    },
    mute: {
      short: "mute",
      slash: "mod mute",
      id: IDS.mod(),
      usage: ".mute <@usuario> <tiempo> [razón]",
      aliases: ["modmute", "timeout", "silenciar"],
      description: "Silencia a un usuario con timeout.",
    },
    unmute: {
      short: "unmute",
      slash: "mod unmute",
      id: IDS.mod(),
      usage: ".unmute <@usuario> [razón]",
      aliases: ["modunmute", "untimeout", "desmutear"],
      description: "Quita el timeout a un usuario.",
    },
    purge: {
      short: "purge",
      slash: "mod purge",
      id: IDS.mod(),
      usage: ".purge <cantidad> [@usuario]",
      aliases: ["modpurge", "clear", "prune", "limpiar"],
      description: "Elimina mensajes del canal.",
    },
    warn: {
      short: "warn",
      slash: "mod warn",
      id: IDS.mod(),
      usage: ".warn <@usuario> <razón>",
      aliases: ["modwarn", "advertir"],
      description: "Advierte a un usuario.",
    },
    removewarn: {
      short: "removewarn",
      slash: "mod removewarn",
      id: IDS.mod(),
      usage: ".removewarn <warnID>",
      aliases: ["delwarn", "warnremove", "rwarn"],
      description: "Elimina una advertencia por su ID.",
    },
    clearwarns: {
      short: "clearwarns",
      slash: "mod clearwarns",
      id: IDS.mod(),
      usage: ".clearwarns <@usuario>",
      aliases: ["warnsclear", "clearwarn", "cwarns", "resetwarns"],
      description: "Borra todas las advertencias de un usuario.",
    },
    warnings: {
      short: "warnings",
      slash: "mod warnings",
      id: IDS.mod(),
      usage: ".warnings <@usuario>",
      aliases: ["warns", "modwarnings", "infracciones"],
      description: "Ver advertencias de un usuario.",
    },
    history: {
      short: "history",
      slash: "mod history",
      id: IDS.mod(),
      usage: ".history <@usuario> [tipo]",
      aliases: ["modhistory", "historial", "cases"],
      description: "Consulta el historial unificado de moderación.",
    },
    case: {
      short: "case",
      slash: "mod case",
      id: IDS.mod(),
      usage: ".case <caseID> [nueva razón]",
      aliases: ["modcase", "caso"],
      description: "Consulta o edita la razón de un caso.",
    },
    setlogs: {
      short: "setlogs",
      slash: "mod setlogs",
      id: IDS.mod(),
      usage: ".setlogs <#canal>",
      aliases: ["modsetlogs", "logchannel", "setlog", "logs"],
      description: "Establece el canal de logs para RedBot.",
    },
    removelogs: {
      short: "removelogs",
      slash: "mod removelogs",
      id: IDS.mod(),
      usage: ".removelogs",
      aliases: ["modremovelogs", "removelog", "unsetlogs", "dellogs", "nologs"],
      description: "Desactiva los logs de RedBot en el servidor.",
    },
    automod: {
      short: "automod",
      slash: "mod automod",
      id: IDS.mod(),
      usage: ".automod [on|off] [accion]",
      aliases: ["am"],
      description: "Configura el filtro automático ampliado y respuestas custom.",
    },
    "automod-ai": {
      short: "automodai",
      slash: "mod automod-ai",
      id: IDS.mod(),
      usage: ".automodai <regla>",
      aliases: ["amai", "automodnative", "nativeautomod"],
      description: "Crea reglas nativas de Discord AutoMod desde lenguaje natural.",
    },
    dramawatcher: {
      short: "dramawatcher",
      slash: "mod dramawatcher",
      id: IDS.mod(),
      usage: ".dramawatcher [#canal]",
      aliases: ["drama", "dw"],
      description: "Canal de alertas con sanciones por botones o emojis.",
    },
  },
  servidor: {
    info: {
      short: "server",
      slash: "server info",
      id: IDS.server(),
      usage: ".server",
      aliases: ["sv", "serverinfo", "si"],
      description: "Muestra información general del servidor.",
    },
    logo: {
      short: "logo",
      slash: "server logo",
      id: IDS.server(),
      usage: ".logo",
      aliases: ["serverlogo", "servericon", "icon"],
      description: "Muestra el logo del servidor.",
    },
    banner: {
      short: "serverbanner",
      slash: "server banner",
      id: IDS.server(),
      usage: ".serverbanner",
      aliases: ["sbanner"],
      description: "Muestra el banner del servidor.",
    },
    emojis: {
      short: "emojis",
      slash: "server emojis",
      id: IDS.server(),
      usage: ".emojis",
      aliases: ["serveremojis", "emoji"],
      description: "Muestra todos los emojis del servidor.",
    },
    roles: {
      short: "roles",
      slash: "server roles",
      id: IDS.server(),
      usage: ".roles",
      aliases: ["serverroles", "sroles", "listroles"],
      description: "Lista los roles del servidor.",
    },
    custombot: {
      short: "custombot",
      slash: "server custombot",
      id: IDS.server(),
      usage: ".custombot",
      aliases: ["botprofile", "cbot"],
      description: "Personaliza avatar, banner, apodo y biografía del bot en el servidor.",
    },
    customreset: {
      short: "customreset",
      slash: "server customreset",
      id: IDS.server(),
      usage: ".customreset [campo]",
      aliases: ["botreset", "creset"],
      description: "Restablece el perfil personalizado del bot en el servidor.",
    },
    setup: {
      short: "setup",
      slash: "server setup",
      id: IDS.server(),
      usage: ".setup",
      aliases: ["config", "panel"],
      description: "Panel interactivo de configuración del servidor.",
    },
  },
  roles: {
    info: {
      short: "role",
      slash: "role info",
      id: IDS.role(),
      usage: ".role <@rol>",
      aliases: ["roleinfo", "inforole", "ri"],
      description: "Muestra información de un rol.",
    },
    icon: {
      short: "roleicon",
      slash: "role icon",
      id: IDS.role(),
      usage: ".roleicon <@rol>",
      aliases: ["iconrole", "ricon"],
      description: "Muestra el icono de un rol.",
    },
    color: {
      short: "color",
      slash: "role color",
      id: IDS.role(),
      usage: ".color <@rol> [#hex1] [#hex2]",
      aliases: ["colorrole", "rolecolor", "rcolor", "rolcolor"],
      description: "Consulta o edita el color (sólido, degradado o holográfico) de un rol.",
    },
    users: {
      short: "roleusers",
      slash: "role users",
      id: IDS.role(),
      usage: ".roleusers <@rol>",
      aliases: ["rusers", "usersrole", "rwho"],
      description: "Lista usuarios con un rol.",
    },
    add: {
      short: "roleadd",
      slash: "role add",
      id: IDS.role(),
      usage: ".roleadd <@usuario> <@rol>",
      aliases: ["addrole", "radd"],
      description: "Añade un rol a un usuario.",
    },
    remove: {
      short: "roleremove",
      slash: "role remove",
      id: IDS.role(),
      usage: ".roleremove <@usuario> <@rol>",
      aliases: ["removerole", "rremove", "delrole"],
      description: "Quita un rol a un usuario.",
    },
    rename: {
      short: "rolerename",
      slash: "role rename",
      id: IDS.role(),
      usage: ".rolerename <@rol> <nombre>",
      aliases: ["renamerole", "rrename"],
      description: "Renombra un rol.",
    },
    hoist: {
      short: "rolehoist",
      slash: "role hoist",
      id: IDS.role(),
      usage: ".rolehoist <@rol>",
      aliases: ["hoistrole", "rhoist"],
      description: "Activa o desactiva si un rol se muestra separado.",
    },
    mentionable: {
      short: "rolementionable",
      slash: "role mentionable",
      id: IDS.role(),
      usage: ".rolementionable <@rol>",
      aliases: ["rolemention", "mentionrole", "rmention"],
      description: "Activa o desactiva si un rol es mencionable.",
    },
    all: {
      short: "roleall",
      slash: "role all",
      id: IDS.role(),
      usage: ".roleall <@rol> [bots]",
      aliases: ["allrole", "rall"],
      description: "Añade un rol a todos los miembros.",
    },
    removeall: {
      short: "roleremoveall",
      slash: "role removeall",
      id: IDS.role(),
      usage: ".roleremoveall <@rol>",
      aliases: ["removeroleall", "removeallrole", "rremoveall"],
      description: "Quita un rol a todos los miembros que lo tengan.",
    },
    bots: {
      short: "rolebots",
      slash: "role bots",
      id: IDS.role(),
      usage: ".rolebots <@rol> <add|remove>",
      aliases: ["botsrole"],
      description: "Añade o quita un rol a todos los bots.",
    },
    humans: {
      short: "rolehumans",
      slash: "role humans",
      id: IDS.role(),
      usage: ".rolehumans <@rol> <add|remove>",
      aliases: ["humansrole"],
      description: "Añade o quita un rol a todos los usuarios.",
    },
    join: {
      short: "rolejoin",
      slash: "role join",
      id: IDS.role(),
      usage: ".rolejoin <@rol>",
      aliases: ["joinrole", "autorole"],
      description: "Configura o desactiva el rol automático al entrar.",
    },
    permissions: {
      short: "roleperms",
      slash: "role permissions",
      id: IDS.role(),
      usage: ".roleperms <@rol> [#canal]",
      aliases: ["rperms"],
      description: "Muestra los permisos de un rol (globales o en un canal).",
    },
    reaction: {
      short: "reactionrole",
      slash: "role reaction",
      id: IDS.role(),
      usage: ".reactionrole <create|add|remove|send|list|delete>",
      aliases: ["rr", "reactionroles", "rpanel"],
      description: "Paneles de roles por reacción o botón (normales y temporales).",
    },
    voicelink: {
      short: "voicerole",
      slash: "role voicelink",
      id: IDS.role(),
      usage: ".voicerole <add|remove|list> [@rol] [#voz]",
      aliases: ["vrole", "vr"],
      description: "Asigna un rol automáticamente al entrar a un canal de voz.",
    },
    temprole: {
      short: "temprole",
      slash: "role temprole",
      id: IDS.role(),
      usage: ".temprole <@usuario> <@rol> <duracion>",
      aliases: ["trole"],
      description: "Asigna un rol temporal con expiración automática.",
    },
  },
  canal: {
    info: {
      short: "channelinfo",
      slash: "channel info",
      id: IDS.channel(),
      usage: ".channelinfo [#canal]",
      aliases: ["chinfo", "cinfo"],
      description: "Muestra información de un canal.",
    },
    rename: {
      short: "rename",
      slash: "channel rename",
      id: IDS.channel(),
      usage: ".rename <#canal> <nombre>",
      aliases: ["chrename", "channelrename", "crename", "chanrename"],
      description: "Renombra un canal.",
    },
    lock: {
      short: "lock",
      slash: "channel lock",
      id: IDS.channel(),
      usage: ".lock [#canal]",
      aliases: ["chlock", "lockdown", "channellock", "cerrar"],
      description: "Bloquea un canal para usuarios normales.",
    },
    unlock: {
      short: "unlock",
      slash: "channel unlock",
      id: IDS.channel(),
      usage: ".unlock [#canal]",
      aliases: ["chunlock", "channelunlock", "cunlock", "abrir", "desbloquear"],
      description: "Abre un canal bloqueado.",
    },
    slowmode: {
      short: "slowmode",
      slash: "channel slowmode",
      id: IDS.channel(),
      usage: ".slowmode <tiempo> [#canal]",
      aliases: ["sm", "chslowmode", "channelslowmode", "lento"],
      description: "Establece el slowmode de un canal.",
    },
    nuke: {
      short: "nuke",
      slash: "channel nuke",
      id: IDS.channel(),
      usage: ".nuke [#canal]",
      aliases: ["chnuke", "channelnuke", "vaciar"],
      description: "Recrea el canal borrando todos sus mensajes.",
    },
    clone: {
      short: "clone",
      slash: "channel clone",
      id: IDS.channel(),
      usage: ".clone [#canal]",
      aliases: ["chclone", "channelclone", "clonechannel", "clonar", "duplicar"],
      description: "Clona un canal con su configuración.",
    },
    permit: {
      short: "permit",
      slash: "channel permit",
      id: IDS.channel(),
      usage: ".permit <@usuario> [#canal]",
      aliases: ["chpermit", "channelpermit", "allow", "acceso"],
      description: "Da acceso a un usuario en un canal.",
    },
    deny: {
      short: "deny",
      slash: "channel deny",
      id: IDS.channel(),
      usage: ".deny <@usuario> [#canal]",
      aliases: ["chdeny", "channeldeny", "block", "denegar"],
      description: "Quita el acceso a un usuario en un canal.",
    },
    hide: {
      short: "hide",
      slash: "channel hide",
      id: IDS.channel(),
      usage: ".hide [#canal]",
      aliases: ["chhide", "hidechannel", "channelhide", "ocultar", "esconder"],
      description: "Oculta un canal a @everyone.",
    },
    unhide: {
      short: "unhide",
      slash: "channel unhide",
      id: IDS.channel(),
      usage: ".unhide [#canal]",
      aliases: ["chunhide", "unhidechannel", "channelunhide", "mostrar"],
      description: "Vuelve visible un canal oculto para @everyone.",
    },
    snipe: {
      short: "snipe",
      slash: "channel snipe",
      id: IDS.channel(),
      usage: ".snipe [indice]",
      aliases: ["borrado"],
      description: "Recupera mensajes eliminados recientemente (hasta 100 por canal).",
    },
    autopurge: {
      short: "autopurge",
      slash: "channel autopurge",
      id: IDS.channel(),
      usage: ".autopurge <set|remove|list> [tiempo] [#canal]",
      aliases: ["ap"],
      description: "Elimina mensajes automáticamente tras un tiempo límite.",
    },
    sticky: {
      short: "sticky",
      slash: "channel sticky",
      id: IDS.channel(),
      usage: ".sticky <set|remove|list> [mensaje] [#canal]",
      aliases: ["stickymessage", "fijar"],
      description: "Fija un mensaje anclado al final del canal.",
    },
    temp: {
      short: "temp",
      slash: "channel temp",
      id: IDS.channel(),
      usage: ".temp <timed|hub|off> [duracion|#voz] [nombre]",
      aliases: ["tempchannel", "tempch", "voicehub"],
      description: "Crea canales temporales o un Voice Hub Join-to-Create.",
    },
    voicelink: {
      short: "voicelink",
      slash: "channel voicelink",
      id: IDS.channel(),
      usage: ".voicelink <add|remove|list> [#voz] [#texto]",
      aliases: ["voicetext", "vtext", "vlink"],
      description: "Vincula un canal de voz a un canal de texto privado.",
    },
    voicestatus: {
      short: "voicestatus",
      slash: "channel voicestatus",
      id: IDS.channel(),
      usage: ".voicestatus <texto | clear>",
      aliases: ["vstatus", "vcstatus"],
      description: "Cambia el estado de un canal de voz o activa el auto-estado por juego.",
    },
    recap: {
      short: "recap",
      slash: "channel recap",
      id: IDS.channel(),
      usage: ".recap [cantidad]",
      aliases: ["resumen", "tldr"],
      description: "Resume los últimos mensajes del canal.",
    },
  },
  tickets: {
    setup: {
      short: "ticketsetup",
      slash: "tickets setup",
      id: IDS.tickets(),
      usage: ".ticketsetup [#categoria] [#logs] [@rol]",
      aliases: ["tsetup"],
      description: "Configura categoría, rol soporte y canal de transcripciones.",
    },
    panel: {
      short: "ticketpanel",
      slash: "tickets panel",
      id: IDS.tickets(),
      usage: ".ticketpanel [#canal] [titulo | desc | cat]",
      aliases: ["tpanel"],
      description: "Publica un panel interactivo para abrir tickets.",
    },
    create: {
      short: "ticket",
      slash: "tickets create",
      id: IDS.tickets(),
      usage: ".ticket [motivo]",
      aliases: ["nuevo"],
      description: "Abre un ticket de soporte.",
    },
    close: {
      short: "ticketclose",
      slash: "tickets close",
      id: IDS.tickets(),
      usage: ".ticketclose [motivo]",
      aliases: ["tclose", "cerrarticket"],
      description: "Cierra el ticket y exporta transcripción .html/.txt.",
    },
    add: {
      short: "ticketadd",
      slash: "tickets add",
      id: IDS.tickets(),
      usage: ".ticketadd <@usuario>",
      aliases: ["tadd"],
      description: "Añade a un usuario al ticket actual.",
    },
    remove: {
      short: "ticketremove",
      slash: "tickets remove",
      id: IDS.tickets(),
      usage: ".ticketremove <@usuario>",
      aliases: ["tremove"],
      description: "Quita a un usuario del ticket actual.",
    },
    claim: {
      short: "ticketclaim",
      slash: "tickets claim",
      id: IDS.tickets(),
      usage: ".ticketclaim",
      aliases: ["tclaim"],
      description: "Reclama el ticket como miembro del equipo.",
    },
    transcript: {
      short: "transcript",
      slash: "tickets transcript",
      id: IDS.tickets(),
      usage: ".transcript",
      aliases: ["tickettranscript", "ttranscript"],
      description: "Exporta el historial completo (.html y .txt) del ticket.",
    },
  },
  automatizacion: {
    cmdadd: {
      short: "cmdadd",
      slash: "auto cmdadd",
      id: IDS.auto(),
      usage: ".cmdadd <disparador> <respuesta>",
      aliases: ["addcmd", "ccadd"],
      description: "Crea hasta 500 comandos personalizados con TagScript.",
    },
    cmdremove: {
      short: "cmdremove",
      slash: "auto cmdremove",
      id: IDS.auto(),
      usage: ".cmdremove <disparador>",
      aliases: ["delcmd", "ccremove"],
      description: "Elimina un comando personalizado.",
    },
    cmdlist: {
      short: "cmdlist",
      slash: "auto cmdlist",
      id: IDS.auto(),
      usage: ".cmdlist",
      aliases: ["listcmd", "cclist"],
      description: "Lista los comandos personalizados.",
    },
    embedadd: {
      short: "embedadd",
      slash: "auto embedadd",
      id: IDS.auto(),
      usage: ".embedadd <nombre> <descripcion>",
      aliases: ["addembed"],
      description: "Guarda hasta 500 plantillas de tipo Embed.",
    },
    embedview: {
      short: "embedview",
      slash: "auto embedview",
      id: IDS.auto(),
      usage: ".embedview <nombre> [#canal]",
      aliases: ["viewembed", "sendembed"],
      description: "Previsualiza o envía una plantilla Embed.",
    },
    embedremove: {
      short: "embedremove",
      slash: "auto embedremove",
      id: IDS.auto(),
      usage: ".embedremove <nombre>",
      aliases: ["delembed"],
      description: "Elimina una plantilla Embed.",
    },
    embedlist: {
      short: "embedlist",
      slash: "auto embedlist",
      id: IDS.auto(),
      usage: ".embedlist",
      aliases: ["listembed"],
      description: "Lista las plantillas Embed guardadas.",
    },
    timeradd: {
      short: "timeradd",
      slash: "auto timeradd",
      id: IDS.auto(),
      usage: ".timeradd <#canal> <intervalo> <mensaje>",
      aliases: ["addtimer"],
      description: "Crea hasta 100 mensajes recurrentes.",
    },
    timerremove: {
      short: "timerremove",
      slash: "auto timerremove",
      id: IDS.auto(),
      usage: ".timerremove <id>",
      aliases: ["deltimer"],
      description: "Elimina un mensaje recurrente.",
    },
    timerlist: {
      short: "timerlist",
      slash: "auto timerlist",
      id: IDS.auto(),
      usage: ".timerlist",
      aliases: ["listtimer"],
      description: "Lista los mensajes recurrentes.",
    },
    ruleadd: {
      short: "ruleadd",
      slash: "auto ruleadd",
      id: IDS.auto(),
      usage: ".ruleadd <nombre> <evento> <cond> <accion>",
      aliases: ["addrule"],
      description: "Crea hasta 50 reglas lógicas de automatización.",
    },
    ruleremove: {
      short: "ruleremove",
      slash: "auto ruleremove",
      id: IDS.auto(),
      usage: ".ruleremove <nombre>",
      aliases: ["delrule"],
      description: "Elimina una regla de automatización.",
    },
    rulelist: {
      short: "rulelist",
      slash: "auto rulelist",
      id: IDS.auto(),
      usage: ".rulelist",
      aliases: ["listrule"],
      description: "Lista las reglas de automatización.",
    },
    feeds_add: {
      short: "feedadd",
      slash: "feeds add",
      id: IDS.feeds(),
      usage: ".feedadd <plataforma> <cuenta> <#canal> [msg]",
      aliases: ["addfeed", "feedsadd"],
      description: "Alertas de YouTube, Twitch, Kick, TikTok y Reddit.",
    },
    feeds_remove: {
      short: "feedremove",
      slash: "feeds remove",
      id: IDS.feeds(),
      usage: ".feedremove <plataforma> <cuenta>",
      aliases: ["delfeed", "feedsremove"],
      description: "Elimina una alerta social configurada.",
    },
    feeds_list: {
      short: "feedlist",
      slash: "feeds list",
      id: IDS.feeds(),
      usage: ".feedlist",
      aliases: ["feeds", "feedslist"],
      description: "Lista las alertas sociales activas.",
    },
    feeds_test: {
      short: "feedtest",
      slash: "feeds test",
      id: IDS.feeds(),
      usage: ".feedtest <plataforma> <cuenta>",
      aliases: ["testfeed", "feedstest"],
      description: "Prueba manualmente una alerta social.",
    },
  },
  comunidad: {
    welcome: {
      short: "welcome",
      slash: "community welcome",
      id: IDS.community(),
      usage: ".welcome [on|off] [#canal] [mensaje]",
      aliases: ["bienvenida"],
      description: "Configura el canal y plantilla de bienvenidas.",
    },
    goodbye: {
      short: "goodbye",
      slash: "community goodbye",
      id: IDS.community(),
      usage: ".goodbye [on|off] [#canal] [mensaje]",
      aliases: ["despedida"],
      description: "Configura un canal y embed separado de despedidas.",
    },
    birthday: {
      short: "birthday",
      slash: "community birthday",
      id: IDS.community(),
      usage: ".birthday [dia mes [año]]",
      aliases: ["cumple", "cumpleanos", "bday"],
      description: "Registra o borra tu fecha de cumpleaños.",
    },
    birthdays: {
      short: "birthdays",
      slash: "community birthdays",
      id: IDS.community(),
      usage: ".birthdays",
      aliases: ["cumples", "bdays"],
      description: "Lista los cumpleaños del servidor.",
    },
    birthdaysetup: {
      short: "birthdaysetup",
      slash: "community birthdaysetup",
      id: IDS.community(),
      usage: ".birthdaysetup [#canal] [@rol] [on|off]",
      aliases: ["cumplesetup", "bdaysetup"],
      description: "Configura anuncios automáticos de cumpleaños.",
    },
    invites: {
      short: "invites",
      slash: "community invites",
      id: IDS.community(),
      usage: ".invites [@usuario]",
      aliases: ["invitaciones"],
      description: "Consulta las invitaciones de un miembro.",
    },
    inviteleaderboard: {
      short: "invitetop",
      slash: "community inviteleaderboard",
      id: IDS.community(),
      usage: ".invitetop",
      aliases: ["inviteleaderboard", "topinvites"],
      description: "Ranking de usuarios con más invitaciones.",
    },
    inviteadd: {
      short: "inviteadd",
      slash: "community inviteadd",
      id: IDS.community(),
      usage: ".inviteadd <@usuario> <cantidad>",
      aliases: ["addinvites"],
      description: "Ajusta invitaciones bonus de un usuario.",
    },
    invitereward: {
      short: "invitereward",
      slash: "community invitereward",
      id: IDS.community(),
      usage: ".invitereward <invitaciones> [@rol]",
      aliases: ["rewardinvites"],
      description: "Configura roles de recompensa por invitaciones.",
    },
  },
});

const COLLECTOR_TIMEOUT = 5 * 60 * 1000;
const SEP = "||";

const formatSelectLabel = (cmd) =>
  cmd.slash
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

// ─────────────────────────────────────────────
//  DATA
// ─────────────────────────────────────────────

const data = {
  data: new CommandBuilder({
    name: "help",
    description: "Lista interactiva de comandos disponibles",
    as_prefix: true,
    as_slash: true,
    ...USER_APP_CONFIG,
  }),
  params: new ParamsBuilder().addString({
    name: "comando",
    description: "Buscar detalle de un comando específico (opcional)",
    required: false,
    autocomplete: true,
  }),

  async code(ctx) {
    try {
      await ctx.defer();
      const isSlash = Boolean(ctx.interaction);
      const authorId = ctx.user?.id;
      const prefix = ctx.guild?.id ? await getPrefix(ctx.guild.id) : ".";
      const COMMANDS = getCommands();

      const buildDetailCard = (cmd) => {
        const prefixedUsage = cmd.usage?.startsWith(".") ? `${prefix}${cmd.usage.slice(1)}` : cmd.usage;
        const usoValue = isSlash
          ? `</${cmd.slash}:${cmd.id}>`
          : cmd.short
            ? V2Text.code(prefixedUsage)
            : `</${cmd.slash}:${cmd.id}>`;

        return ComponentsV2Builder.card({
          title: formatSelectLabel(cmd),
          fields: [
            ["Uso", usoValue],
            ["Descripción", cmd.description],
            cmd.aliases.length ? ["Alias", cmd.aliases.map((a) => V2Text.code(`${prefix}${a}`)).join(", ")] : null,
          ],
          fieldsSeparator: false,
          color: RED,
        });
      };

      const rawQuery = String(ctx.get?.("comando") ?? "")
        .trim()
        .toLowerCase()
        .replace(/^[./]/, "");
      if (rawQuery) {
        let matched = null;
        for (const group of Object.values(COMMANDS)) {
          for (const cmd of Object.values(group)) {
            if (
              cmd.slash.toLowerCase() === rawQuery ||
              cmd.short.toLowerCase() === rawQuery ||
              (cmd.aliases || []).some((a) => a.toLowerCase() === rawQuery)
            ) {
              matched = cmd;
              break;
            }
          }
          if (matched) break;
        }
        if (!matched) {
          return ctx.ephemeral("No encontré ese comando");
        }
        return ctx.send(buildDetailCard(matched));
      }

      const formatCommand = (cmd) => {
        if (isSlash) return `</${cmd.slash}:${cmd.id}>`;
        return cmd.short ? `${prefix}${cmd.short}` : `</${cmd.slash}:${cmd.id}>`;
      };

      const buildCommandList = (category) => Object.values(COMMANDS[category]).map(formatCommand).join("\n");

      const ensureAuthor = async (interaction) => {
        if (!authorId || interaction.user.id === authorId) return true;
        await interaction.reply({ content: THIRD_PARTY_MESSAGE, flags: MessageFlags.Ephemeral }).catch(() => {});
        return false;
      };

      const helpView = new V2View({
        authorId,
        timeout: COLLECTOR_TIMEOUT,
        thirdPartyMode: "allow",
        onEnd: "static",
        state: { category: "utilidad" },
        render: ({ state, view }) => {
          const category = state.category;
          return new ComponentsV2Builder()
            .addText("### <:redbot:1474109778044260478> RedBot")
            .addButtonsRow(
              CATEGORIES.map((cat) => ({
                label: CATEGORY_LABELS[cat],
                customId: view.id("cat", cat),
                style: cat === category ? "danger" : "secondary",
              })),
              { autoWrap: true }
            )
            .addSeparator("small")
            .addText(buildCommandList(category))
            .addSeparator("small")
            .addSelectMenu({
              customId: view.id("select", category),
              placeholder: "Selecciona un comando",
              options: Object.entries(COMMANDS[category]).map(([key, cmd]) => ({
                label: formatSelectLabel(cmd),
                value: `${category}${SEP}${key}`,
                description: cmd.description.slice(0, 100),
              })),
            })
            .addSeparator("small")
            .addButtonsRow([
              { label: "Invitar", style: "link", url: INVITE_URL },
              { label: "Soporte", style: "link", url: SUPPORT_URL },
              { label: "Dashboard", style: "link", url: "https://redbot.me/dashboard" },
            ])
            .outside()
            .addButton({ label: "✖", customId: view.id("del"), style: "secondary" })
            .inside();
        },
        renderStatic: ({ state }) =>
          new ComponentsV2Builder()
            .addText("### <:redbot:1474109778044260478> RedBot")
            .addSeparator("small")
            .addText(buildCommandList(state.category)),
        actions: {
          cat: async ({ parts, interaction, setState }) => {
            if (!(await ensureAuthor(interaction))) return false;
            const category = parts[0];
            if (!COMMANDS[category]) return false;
            setState({ category });
          },
          del: async ({ interaction, view }) => {
            if (!(await ensureAuthor(interaction))) return false;
            await interaction.deferUpdate().catch(() => {});
            view.stop("deleted");
            await interaction.message?.delete?.().catch(() => {});
            return false;
          },
          select: async ({ values, interaction }) => {
            const selected = values[0] ?? "";
            const sepIdx = selected.indexOf(SEP);
            const category = sepIdx >= 0 ? selected.slice(0, sepIdx) : "";
            const key = sepIdx >= 0 ? selected.slice(sepIdx + SEP.length) : "";
            const cmd = COMMANDS[category]?.[key];

            if (!cmd) {
              await interaction
                .reply({ content: "No encontré ese comando", flags: MessageFlags.Ephemeral })
                .catch(() => {});
              return false;
            }

            const detailCard = buildDetailCard(cmd);
            await interaction.reply(detailCard.toPayload({ ephemeral: true })).catch(() => {});
            return false;
          },
        },
      });

      await helpView.send(ctx, { allowedMentions: { repliedUser: false } });
    } catch (err) {
      log.error("[help]", { err: err?.message ?? String(err) });
      handleCommandError(ctx, err);
    }
  },
};

module.exports = { data, getCommands, CATEGORIES, CATEGORY_LABELS };
