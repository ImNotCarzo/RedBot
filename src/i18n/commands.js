const { translateText } = require("./patterns");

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
  "Personaliza avatar, banner, apodo o bio del bot en el servidor":
    "Customize the bot's avatar, banner, nickname, or bio in this server",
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
  "Amplía un emoji personalizado o estándar en alta resolución":
    "Enlarge a custom or standard emoji in high resolution",
  "Emoji personalizado o estándar a ampliar": "Custom or standard emoji to enlarge",
  "Traduce texto a otro idioma": "Translate text to another language",
  "Texto a traducir": "Text to translate",
  "Idioma destino (ej: es, en, fr, de)": "Target language (e.g. es, en, fr, de)",
  "Descarga un video desde un enlace (TikTok, X, Instagram, Reddit)":
    "Download a video from a link (TikTok, X, Instagram, Reddit)",
  "URL o enlace del video": "Video URL or link",
  "Analiza y describe el contenido de una imagen con IA": "Analyze and describe an image with AI",
  "Imagen a analizar (jpg, png, gif, webp)": "Image to analyze (jpg, png, gif, webp)",
  "Transcribe un archivo de audio o video a texto": "Transcribe an audio or video file to text",
  "Audio o video a transcribir (mp3, wav, ogg, webm, mp4, mov — máx 25MB)":
    "Audio or video to transcribe (mp3, wav, ogg, webm, mp4, mov — max 25MB)",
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
  "Configura o consulta el idioma del servidor o tu idioma personal":
    "Configure or check the server or personal language",
  "Idioma del servidor o personal (es / en)": "Server or personal language (es / en)",
  // Phase 2: /mod purge, /mod history, /mod case, /channel unhide
  "Filtrar tipo de mensajes (opcional)": "Filter message type (optional)",
  "Solo mensajes que contengan este texto (opcional)": "Only messages containing this text (optional)",
  "Consulta el historial unificado de moderación de un usuario": "View a user's unified moderation history",
  "Filtrar por tipo de sanción (opcional)": "Filter by sanction type (optional)",
  "Consulta o edita la razón de un caso de moderación": "View or edit the reason of a moderation case",
  "ID del caso o advertencia": "Case or warning ID",
  "Nueva razón para actualizar el caso (opcional)": "New reason to update the case (optional)",
  "Vuelve visible un canal oculto para @everyone": "Unhide a hidden channel for @everyone",
  "Canal a mostrar (opcional, por defecto el actual)": "Channel to unhide (optional, defaults to current)",
  // Phase 3: /help autocomplete
  "Buscar detalle de un comando específico (opcional)": "Look up details for a specific command (optional)",
  "Comandos personalizados, TagScript, embeds, temporizadores y reglas":
    "Custom commands, TagScript, embeds, timers, and rules",
  "Crea un comando personalizado o auto-respuesta con TagScript (hasta 500)":
    "Create a custom command or auto-response with TagScript (up to 500)",
  "Nombre del comando o texto activador": "Command name or trigger text",
  "Texto / TagScript ({user}, {server}, {if(...)}, {embed:...})":
    "Text / TagScript ({user}, {server}, {if(...)}, {embed:...})",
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
  "Crea un mensaje automático recurrente en un canal (hasta 100)":
    "Create a recurring auto message in a channel (up to 100)",
  "Canal destino": "Target channel",
  "Cada cuánto enviar (ej: 15m, 1h, 6h, 1d)": "How often to send (e.g. 15m, 1h, 6h, 1d)",
  "Texto del mensaje (opcional si indicas embed)": "Message text (optional if embed template is set)",
  "Nombre de plantilla embed (opcional)": "Embed template name (optional)",
  "Elimina un mensaje automático recurrente por su ID": "Delete a recurring auto message by ID",
  "ID del temporizador": "Timer ID",
  "Lista los mensajes automáticos recurrentes del servidor": "List server recurring auto messages",
  "Crea una regla lógica de automatización del servidor (hasta 50)":
    "Create a logical server automation rule (up to 50)",
  "Nombre corto de la regla": "Short rule name",
  "Evento disparador": "Trigger event",
  "Condición a evaluar": "Condition to evaluate",
  "Valor para la condición (texto, ID o días)": "Condition value (text, ID, or days)",
  "Acción a ejecutar": "Action to run",
  "Texto, ID de rol o canalId|mensaje": "Text, role ID, or channelId|message",
  "Elimina una regla lógica de automatización": "Delete a logical automation rule",
  "Nombre de la regla": "Rule name",
  "Lista las reglas lógicas de automatización del servidor": "List server automation rules",
  "Recupera mensajes eliminados recientemente en el canal (hasta 100)":
    "Recover recently deleted messages in this channel (up to 100)",
  "Número del mensaje borrado (1 = último, hasta 100)": "Deleted message index (1 = latest, up to 100)",
  "Elimina mensajes automáticamente tras un tiempo límite en un canal":
    "Automatically delete messages after a time limit in a channel",
  "Acción a realizar": "Action to perform",
  "Tiempo máximo de vida (ej: 30s, 5m, 1h, 1d)": "Max message lifetime (e.g. 30s, 5m, 1h, 1d)",
  "Canal objetivo (opcional, por defecto actual)": "Target channel (optional, defaults to current)",
  "Qué mensajes borrar": "Which messages to delete",
  "Fija un mensaje anclado que siempre reaparece al final del canal":
    "Pin a sticky message that always reposts at the bottom",
  "Texto del mensaje anclado": "Sticky message text",
  "Plantilla embed de /auto embedadd (opcional)": "Embed template from /auto embedadd (optional)",
  "Canal objetivo (opcional)": "Target channel (optional)",
  "Crea canales temporales con autodestrucción o un Hub Join-to-Create":
    "Create self-destructing temporary channels or a Join-to-Create hub",
  "Crear canal temporal o configurar Hub de voz": "Create timed channel or configure Voice Hub",
  "Nombre del canal temporal o plantilla ({user})": "Temporary channel name or template ({user})",
  "Duración (ej: 30m, 2h, 1d)": "Duration (e.g. 30m, 2h, 1d)",
  "Tipo de canal temporal": "Temporary channel type",
  "Canal de voz que actuará como Hub Join-to-Create": "Voice channel to act as Join-to-Create Hub",
  "Vincula un canal de voz con un canal de texto privado dinámico (Voice-Text Linking)":
    "Link a voice channel to a dynamic private text channel",
  Acción: "Action",
  "Canal de voz": "Voice channel",
  "Canal de texto privado a desbloquear al entrar": "Private text channel unlocked on join",
  "Bienvenidas, despedidas, cumpleaños e invitaciones": "Welcomes, goodbyes, birthdays, and invite tracker",
  "Configura o prueba el canal y mensaje de bienvenida": "Configure or test the welcome channel and message",
  "Activar o desactivar": "Enable or disable",
  "Canal de bienvenidas": "Welcome channel",
  "Texto ({user}, {server}, {memberCount}, {inviter})": "Text ({user}, {server}, {memberCount}, {inviter})",
  "Mensaje privado opcional al entrar": "Optional DM message on join",
  "Enviar una vista previa de prueba": "Send a test preview",
  "Configura o prueba el canal y embed de despedidas (separado de bienvenidas)":
    "Configure or test a separate goodbye channel and embed",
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
  "Alertas instantáneas de YouTube, Twitch, Kick, TikTok y Reddit":
    "Instant alerts for YouTube, Twitch, Kick, TikTok, and Reddit",
  "Suscribe un canal de Discord a notificaciones sociales": "Subscribe a Discord channel to social alerts",
  "Red o plataforma social": "Social platform",
  "Usuario, @handle, channel_id o subreddit (ej: r/memes)": "User, @handle, channel_id, or subreddit (e.g. r/memes)",
  "Canal de Discord donde publicar alertas": "Discord channel to post alerts",
  "Mensaje personalizado ({author}, {url}, {title})": "Custom message ({author}, {url}, {title})",
  "Elimina una alerta social configurada": "Remove a configured social feed",
  Plataforma: "Platform",
  "Cuenta o subreddit a quitar": "Account or subreddit to remove",
  "Lista las alertas sociales activas del servidor": "List active social feeds in the server",
  "Prueba manualmente una alerta social y muestra su última publicación":
    "Manually test a social feed and preview latest post",
  "Cuenta o subreddit": "Account or subreddit",
  "Configura el filtro automático ampliado y respuestas personalizadas":
    "Configure extended AutoMod filter and custom responses",
  "Activar o desactivar AutoMod": "Enable or disable AutoMod",
  "Sanción al detectar infracción": "Sanction on rule violation",
  "Detectar mensajes repetidos rápidos": "Detect rapid repeated spam messages",
  "Bloquear invitaciones de Discord": "Block Discord invite links",
  "Bloquear enlaces http/https": "Block http/https links",
  "Bloquear exceso de mayúsculas": "Block excessive uppercase text",
  "Bloquear menciones masivas (>=5)": "Block mass mentions (>=5)",
  "Lista separada por comas de palabras bloqueadas": "Comma-separated list of blocked words",
  "Respuesta custom al sancionar ({user}, {reason})": "Custom response on sanction ({user}, {reason})",
  "Configura el canal de Drama Watcher para moderar con botones y emojis":
    "Configure Drama Watcher channel to moderate via buttons/emojis",
  "Canal privado para alertas interactivas (omitir para desactivar)":
    "Private channel for interactive alerts (omit to disable)",
  "Paneles de roles por reacción o botón (normales, únicos o temporales)":
    "Reaction or button role panels (normal, unique, or temporary)",
  "Acción sobre paneles de roles": "Action on role panels",
  "Nombre corto del panel (ej: colores)": "Short panel name (e.g. colors)",
  "Rol a vincular": "Role to bind",
  "Emoji de reacción/botón (ej: 🔴)": "Reaction/button emoji (e.g. 🔴)",
  "Texto del botón o título del panel": "Button label or panel title",
  "Comportamiento del panel": "Panel behavior",
  "Duración si es temporal (ej: 2h, 1d)": "Duration if temporary (e.g. 2h, 1d)",
  "Canal donde publicar el panel": "Channel to publish panel in",
  "Asigna y quita un rol automáticamente al entrar o salir de canales de voz":
    "Automatically grant/remove a role on voice join/leave",
  "Rol a otorgar en voz": "Role to grant in voice",
  "Canal de voz específico (omitir para cualquiera)": "Specific voice channel (omit for any)",
  "Asigna un rol temporal a un usuario que se quita solo al expirar": "Assign a temporary role that auto-expires",
  "Rol temporal": "Temporary role",
  "Duración (ej: 30m, 2h, 7d)": "Duration (e.g. 30m, 2h, 7d)",
  "Sistema de tickets de soporte y transcripciones": "Support tickets and transcript system",
  "Configura categoría, rol de soporte y canal de transcripciones":
    "Configure ticket category, support role, and transcript logs",
  "Categoría donde se crearán los tickets": "Category where tickets will be created",
  "Canal donde guardar transcripciones": "Channel to save transcripts",
  "Rol del equipo de soporte": "Support team role",
  "Mensaje de bienvenida dentro del ticket": "Welcome message inside tickets",
  "Envía un panel interactivo para abrir tickets en un canal": "Send an interactive ticket creation panel to a channel",
  "Canal donde enviar el panel (opcional, por defecto actual)":
    "Channel to send panel to (optional, defaults to current)",
  "Título del panel": "Panel title",
  "Descripción del panel": "Panel description",
  "Etiqueta o motivo del botón (ej: Soporte)": "Button label or category (e.g. Support)",
  "Texto del botón o placeholder del menú": "Button text or menu placeholder",
  "Opciones del menú separadas por ; (emoji|Nombre|Subtexto|Detalle)":
    "Dropdown options separated by ; (emoji|Name|Subtext|Detail)",
  "Abre un ticket de soporte": "Open a support ticket",
  "Motivo o categoría (opcional)": "Reason or category (optional)",
  "Cierra el ticket actual y guarda su transcripción": "Close the current ticket and save its transcript",
  "Motivo de cierre (opcional)": "Close reason (optional)",
  "Añade a un usuario al ticket actual": "Add a user to the current ticket",
  "Usuario a añadir": "User to add",
  "Quita el acceso de un usuario al ticket actual": "Remove a user from the current ticket",
  "Usuario a retirar": "User to remove",
  "Reclama el ticket actual como miembro del equipo": "Claim the current ticket as staff",
  "Exporta el historial completo (.html y .txt) del ticket actual":
    "Export full history (.html & .txt) of current ticket",
  // 2026 New & Modernized Commands
  "Busca mensajes en el historial del servidor con búsqueda nativa e IA":
    "Search server history with native search and AI",
  "Pregunta o tema a buscar en el servidor": "Question or topic to search in the server",
  "Limitar la búsqueda a un canal específico (opcional)": "Limit search to a specific channel (optional)",
  "Filtrar mensajes enviados por un usuario (opcional)": "Filter messages sent by a user (optional)",
  "Filtrar por tipo de contenido (opcional)": "Filter by content type (optional)",
  "Establece el estado de un canal de voz o activa el auto-estado por juego":
    "Set a voice channel status or toggle game auto-status",
  "Nuevo estado del canal de voz (usa clear para limpiarlo)": "New voice channel status (use clear to remove)",
  "Canal de voz objetivo (por defecto en el que estás conectado)": "Target voice channel (defaults to your current VC)",
  "Activa o desactiva el auto-estado según el juego/actividad": "Enable or disable auto-status based on game/activity",
  "Limpia el estado actual del canal de voz": "Clear the current voice channel status",
  "Convierte lenguaje natural en reglas nativas de Discord AutoMod (0ms)":
    "Convert natural language into native Discord AutoMod rules",
  "Describe la regla (ej: bloquea links acortados e invitaciones excepto @Mods)":
    "Describe rule (e.g. block short links and invites except @Mods)",
  "Crear regla con IA o gestionar reglas nativas existentes": "Create rule with AI or manage existing native rules",
  "Canal donde Discord enviará alertas de esta regla (opcional)":
    "Channel where Discord sends alerts for this rule (optional)",
  "Rol que ignorará esta regla (opcional)": "Role exempt from this rule (optional)",
  "Canal donde esta regla no aplicará (opcional)": "Channel exempt from this rule (optional)",
  "Consulta o edita el color (sólido, degradado o holográfico) de un rol":
    "View or edit a role's color (solid, gradient, or holographic)",
  "Rol a consultar o editar": "Role to inspect or edit",
  "Nuevo color hex primario para editar el rol (ej: #ff383d)": "New primary hex color to edit role (e.g. #ff383d)",
  "Color hex secundario para estilo degradado (opcional)": "Secondary hex color for gradient style (optional)",
  "Aplicar estilo holográfico oficial de Discord": "Apply official Discord holographic style",
  "Lista de permisos de un rol (globales o en un canal específico)":
    "List a role's permissions (global or in a channel)",
  "Canal específico para ver permisos efectivos (opcional)":
    "Specific channel to inspect effective permissions (optional)",
  "Lista de permisos de un usuario (en el servidor o en un canal)":
    "List a user's permissions (server-wide or in a channel)",
  "Opciones separadas por / (de 2 a 10, soporta emoji al inicio)":
    "Options separated by / (2 to 10, supports leading emoji)",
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
  Todo: "All",
  Biografía: "Biography",
  Apodo: "Nickname",
  Añadir: "Add",
  Quitar: "Remove",
  Sí: "Yes",
  "Español (es)": "Spanish (es)",
  "Exacto (prefijo)": "Exact (prefix)",
  "Empieza con": "Starts with",
  Contiene: "Contains",
  "Mensaje enviado": "Message sent",
  "Miembro nuevo": "Member joined",
  "Entra a voz": "Voice joined",
  Siempre: "Always",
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
  Configurar: "Configure",
  "Ver lista": "View list",
  Todos: "All",
  "Solo bots": "Bots only",
  "Solo humanos": "Humans only",
  Fijar: "Pin sticky",
  "Canal con temporizador": "Timed channel",
  "Configurar Voice Hub": "Configure Voice Hub",
  "Desactivar Voice Hub": "Disable Voice Hub",
  Texto: "Text",
  Voz: "Voice",
  Vincular: "Link",
  Desvincular: "Unlink",
  Listar: "List",
  Activar: "Enable",
  Desactivar: "Disable",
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
  Enlaces: "Links",
  Imágenes: "Images",
  Archivos: "Files",
  "Activar auto-estado por juego": "Enable game auto-status",
  "Desactivar auto-estado": "Disable auto-status",
  "Crear con IA": "Create with AI",
  "Listar / Gestionar reglas": "List / Manage rules",
  "Sí (estilo holográfico)": "Yes (holographic style)",
  // Phase 2: /mod purge, /mod history
  "Con enlaces": "With links",
  "Con adjuntos": "With attachments",
  "Con embeds": "With embeds",
  Advertencia: "Warning",
  Silencio: "Mute",
  Expulsión: "Kick",
  Baneo: "Ban",
  "Baneo temporal": "Tempban",
  Softban: "Softban",
  // Phase 5: /role temprole
  Asignar: "Assign",
  "Listar activos": "List active",
  Revocar: "Revoke",
  // Phase 6: /ai search
  Relevancia: "Relevance",
  "Más recientes": "Most recent",
};

const CONTEXT_MENU_NAME_ES_TO_EN = {
  Traducir: "Translate",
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
    const mappedDesc = COMMAND_DESCRIPTION_ES_TO_EN[node.description] ?? translateText(node.description, "en");
    if (mappedDesc && typeof mappedDesc === "string") {
      node.description_localizations = buildEnLocaleMap(mappedDesc, 100, node.description_localizations);
    }
  }

  if (Array.isArray(node.choices)) {
    for (const choice of node.choices) {
      if (!choice || typeof choice.name !== "string") continue;
      const mappedChoice = CHOICE_NAME_ES_TO_EN[choice.name] ?? translateText(choice.name, "en");
      if (mappedChoice && typeof mappedChoice === "string") {
        choice.name_localizations = buildEnLocaleMap(mappedChoice, 100, choice.name_localizations);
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
    const mappedName = CONTEXT_MENU_NAME_ES_TO_EN[cmdJson.name] ?? translateText(cmdJson.name, "en");
    if (mappedName && typeof mappedName === "string") {
      cmdJson.name_localizations = buildEnLocaleMap(mappedName, 32, cmdJson.name_localizations);
    }
  }

  return localizeCommandNode(cmdJson);
}

module.exports = {
  COMMAND_DESCRIPTION_ES_TO_EN,
  CHOICE_NAME_ES_TO_EN,
  CONTEXT_MENU_NAME_ES_TO_EN,
  buildEnLocaleMap,
  localizeCommandNode,
  localizeCommand,
};
