const { EXACT_ES_TO_EN, LANG_NAME_ES_TO_EN } = require("./exact");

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

module.exports = { PATTERN_ES_TO_EN, mapModAct, lookupExactEn, applyPatterns, translateUsageCode, translateSingleLine, translateText };
