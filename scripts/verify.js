/**
 * Script de verificación previa al despliegue de RedBot.
 * Comprueba:
 *  1. Sintaxis (`node --check`) de todos los archivos `.js`.
 *  2. Conteos estructurales: 12 raíces slash (128 subcomandos), 128 comandos con prefijo,
 *     12 módulos de interacción (6 menús contextuales), 24 listeners de eventos (13 archivos)
 *     y paridad 1:1 con `commands/slash/help.js`.
 *  3. Integridad y comparación de `i18n` (`STRINGS`, claves `t()`, `localizeCommand` y `translatePayload`)
 *     frente al commit base `397385c` cuando el historial Git está disponible.
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { createRequire } = require("module");
const { execFileSync } = require("child_process");
const { createBot } = require("../src/runtime");

const ROOT = path.resolve(__dirname, "..");
const BASELINE_COMMIT = "397385c";
const IGNORE_DIRS = new Set(["node_modules", ".git"]);
const EXPECTED = {
  slashRoots: 12,
  slashSubcommands: 131,
  prefixed: 131,
  helpEntries: 131,
  contextMenus: 6,
  interactions: 17,
  eventFiles: 13,
  eventListeners: 24,
};

function collectJsFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectJsFiles(full));
    } else if (entry.name.endsWith(".js")) {
      results.push(full);
    }
  }
  return results.sort();
}

function assertCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function checkSyntax(files) {
  for (const file of files) {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  }
  return files.length;
}

function countEventListeners() {
  const eventsDir = path.join(ROOT, "events");
  const eventFiles = fs
    .readdirSync(eventsDir)
    .filter((f) => f.endsWith(".js"))
    .sort();
  let listenerCount = 0;

  for (const file of eventFiles) {
    const mod = require(path.join(eventsDir, file));
    const data = mod?.data;
    const defs = Array.isArray(data) ? data : data ? [data] : [];
    for (const def of defs) {
      assertCondition(
        Boolean((def?.name || def?.data?.name) && typeof def?.code === "function"),
        `Listener inválido en events/${file}`
      );
      listenerCount++;
    }
  }

  return { eventFiles: eventFiles.length, listenerCount };
}

async function checkCountsAndLoad() {
  const bot = createBot();
  try {
    bot.loader.setLocalizer(null);
    await bot.load(path.join(ROOT, "commands"));
    const rawPayloads = await bot.loader.buildApplicationCommands();

    const slashPayloads = rawPayloads.filter((c) => c.type === 1);
    const contextMenus = rawPayloads.filter((c) => c.type === 2 || c.type === 3);
    const slashSubNames = new Set();

    for (const cmd of slashPayloads) {
      const subs = Array.isArray(cmd.options) ? cmd.options.filter((o) => o.type === 1) : [];
      for (const sub of subs) {
        slashSubNames.add(`${cmd.name} ${sub.name}`);
      }
    }

    assertCondition(
      slashPayloads.length === EXPECTED.slashRoots,
      `Raíces slash: esperadas ${EXPECTED.slashRoots}, encontradas ${slashPayloads.length}`
    );
    assertCondition(
      slashSubNames.size === EXPECTED.slashSubcommands,
      `Subcomandos slash: esperados ${EXPECTED.slashSubcommands}, encontrados ${slashSubNames.size}`
    );
    assertCondition(
      contextMenus.length === EXPECTED.contextMenus,
      `Menús contextuales: esperados ${EXPECTED.contextMenus}, encontrados ${contextMenus.length}`
    );

    const prefixedCatalog = require(path.join(ROOT, "commands/prefixed/catalog"));
    const prefixedCmds = Array.isArray(prefixedCatalog?.data) ? prefixedCatalog.data : [];
    assertCondition(
      prefixedCmds.length === EXPECTED.prefixed,
      `Comandos prefijo: esperados ${EXPECTED.prefixed}, encontrados ${prefixedCmds.length}`
    );

    const seenPrefixedTokens = new Map();
    for (const cmd of prefixedCmds) {
      const name = cmd?.data?.name;
      assertCondition(Boolean(name) && typeof cmd?.code === "function", `Comando prefijo inválido: ${name}`);
      for (const token of [name, ...(cmd.data.aliases || [])]) {
        assertCondition(
          !seenPrefixedTokens.has(token),
          `Colisión de nombre/alias prefijo "${token}" entre ${seenPrefixedTokens.get(token)} y ${name}`
        );
        seenPrefixedTokens.set(token, name);
      }
    }

    const { getCommands } = require(path.join(ROOT, "commands/slash/help"));
    const helpCommands = getCommands();
    const helpSlashNames = new Set();
    const prefixedByName = new Map(prefixedCmds.map((c) => [c.data.name, c.data]));
    for (const [cat, group] of Object.entries(helpCommands)) {
      for (const [key, entry] of Object.entries(group)) {
        helpSlashNames.add(entry.slash);
        const prefixed = prefixedByName.get(entry.short);
        assertCondition(
          Boolean(prefixed),
          `help.js (${cat}.${key}) apunta a prefijo inexistente "${entry.short}" en catalog.js`
        );
        assertCondition(
          JSON.stringify(entry.aliases || []) === JSON.stringify(prefixed.aliases || []),
          `Desfase alias help.js vs catalog.js en ${cat}.${key}`
        );
        const usageCmd = String(entry.usage || "")
          .split(/\s+/)[0]
          .replace(/^\./, "");
        assertCondition(
          usageCmd === entry.short,
          `Desfase usage vs short en help.js (${cat}.${key}): "${usageCmd}" vs "${entry.short}"`
        );
      }
    }
    const catalogSrc = fs.readFileSync(path.join(ROOT, "commands/prefixed/catalog.js"), "utf8");
    for (const cmd of prefixedCmds) {
      const { name, aliases = [] } = cmd.data;
      const re = new RegExp(`\\{\\s*name:\\s*"${name}"[^}]*?descriptionText:\\s*"((?:[^"\\\\]|\\\\.)*)"`, "s");
      const m = catalogSrc.match(re);
      if (!m) continue;
      const am = m[1].match(/\*\*Aliases:\*\*\\n([^\n\\]+)/);
      assertCondition(Boolean(am), `Falta sección **Aliases:** en catalog.js para "${name}"`);
      const listed = [...am[1].matchAll(/`([^`]+)`/g)].map((x) => x[1]);
      assertCondition(
        JSON.stringify(aliases) === JSON.stringify(listed),
        `Desfase **Aliases:** en catalog.js para "${name}": ${JSON.stringify(listed)} vs ${JSON.stringify(aliases)}`
      );
    }
    assertCondition(
      helpSlashNames.size === EXPECTED.helpEntries,
      `Entradas help.js: esperadas ${EXPECTED.helpEntries}, encontradas ${helpSlashNames.size}`
    );
    const missingInHelp = [...slashSubNames].filter((s) => !helpSlashNames.has(s));
    const extraInHelp = [...helpSlashNames].filter((s) => !slashSubNames.has(s));
    assertCondition(
      missingInHelp.length === 0 && extraInHelp.length === 0,
      `Desfase help.js vs slash: faltan=${missingInHelp.join(",")} sobran=${extraInHelp.join(",")}`
    );

    let interactionCount = 0;
    const interactionsDir = path.join(ROOT, "commands/interactions");
    for (const file of fs
      .readdirSync(interactionsDir)
      .filter((f) => f.endsWith(".js"))
      .sort()) {
      const mod = require(path.join(interactionsDir, file));
      const items = Array.isArray(mod?.data) ? mod.data : mod?.data ? [mod.data] : [];
      interactionCount += items.length;
    }
    assertCondition(
      interactionCount === EXPECTED.interactions,
      `Módulos de interacción: esperados ${EXPECTED.interactions}, encontrados ${interactionCount}`
    );

    const events = countEventListeners();
    assertCondition(
      events.eventFiles === EXPECTED.eventFiles,
      `Archivos de eventos: esperados ${EXPECTED.eventFiles}, encontrados ${events.eventFiles}`
    );
    assertCondition(
      events.listenerCount === EXPECTED.eventListeners,
      `Listeners de eventos: esperados ${EXPECTED.eventListeners}, encontrados ${events.listenerCount}`
    );

    return {
      rawPayloads,
      helpCommands,
      slashRoots: slashPayloads.length,
      slashSubs: slashSubNames.size,
      prefixed: prefixedCmds.length,
      contextMenus: contextMenus.length,
      interactions: interactionCount,
      events,
    };
  } finally {
    await bot.destroy().catch(() => {});
  }
}

function loadI18nWithInternals(source) {
  const mod = { exports: {} };
  const i18nFile = path.join(ROOT, "src/i18n.js");
  const req = createRequire(i18nFile);
  const exposed = `${source}\nmodule.exports.__internals = { STRINGS, EXACT_ES_TO_EN, PATTERN_ES_TO_EN, COMMAND_DESCRIPTION_ES_TO_EN, CHOICE_NAME_ES_TO_EN, CONTEXT_MENU_NAME_ES_TO_EN, translateText };`;
  vm.runInNewContext(exposed, {
    module: mod,
    exports: mod.exports,
    require: req,
    __filename: i18nFile,
    __dirname: path.dirname(i18nFile),
    console,
    process,
    Buffer,
    setTimeout,
    clearTimeout,
  });
  return mod.exports;
}

function extractPlaceholders(str) {
  return [...String(str).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

function assertLocalizationsComplete(node, trail) {
  if (node.description && (!node.description_localizations?.["en-US"] || !node.description_localizations?.["en-GB"])) {
    throw new Error(`Falta description_localizations EN en ${trail}`);
  }
  if (Array.isArray(node.choices)) {
    for (const c of node.choices) {
      if (!c.name_localizations?.["en-US"] || !c.name_localizations?.["en-GB"]) {
        throw new Error(`Falta choice.name_localizations EN en ${trail} (${c.name})`);
      }
    }
  }
  if (Array.isArray(node.options)) {
    for (const opt of node.options) {
      assertLocalizationsComplete(opt, `${trail}.${opt.name}`);
    }
  }
}

function checkI18n(jsFiles, rawPayloads, helpCommands = {}) {
  const currentI18n = {
    ...require(path.join(ROOT, "src/i18n")),
    __internals: require(path.join(ROOT, "src/i18n/internal.js")),
  };
  const { STRINGS, EXACT_ES_TO_EN, PATTERN_ES_TO_EN } = currentI18n.__internals;

  const esKeys = Object.keys(STRINGS.es).sort();
  const enKeys = Object.keys(STRINGS.en).sort();
  assertCondition(
    JSON.stringify(esKeys) === JSON.stringify(enKeys),
    `Desfase entre STRINGS.es (${esKeys.length}) y STRINGS.en (${enKeys.length})`
  );

  for (const key of esKeys) {
    assertCondition(
      JSON.stringify(extractPlaceholders(STRINGS.es[key])) === JSON.stringify(extractPlaceholders(STRINGS.en[key])),
      `Placeholders distintos en STRINGS.${key}`
    );
  }

  for (const file of jsFiles) {
    if (path.resolve(file) === __filename) continue;
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/\bt\(\s*[^,]+,\s*["']([a-z0-9_.]+)["']/g)) {
      const key = m[1];
      assertCondition(
        Object.prototype.hasOwnProperty.call(STRINGS.es, key),
        `Clave t("${key}") inexistente en STRINGS (${path.relative(ROOT, file)})`
      );
    }
  }

  for (const [idx, pair] of PATTERN_ES_TO_EN.entries()) {
    assertCondition(
      Array.isArray(pair) &&
        Object.prototype.toString.call(pair[0]) === "[object RegExp]" &&
        (typeof pair[1] === "string" || typeof pair[1] === "function"),
      `Entrada inválida en PATTERN_ES_TO_EN[${idx}]`
    );
  }

  const localizedCurrent = new Map();
  for (const p of rawPayloads) {
    const loc = currentI18n.localizeCommand(JSON.parse(JSON.stringify(p)));
    if (p.type === 2 || p.type === 3) {
      assertCondition(
        Boolean(loc.name_localizations?.["en-US"] && loc.name_localizations?.["en-GB"]),
        `Falta name_localizations EN en menú contextual "${p.name}"`
      );
    }
    assertLocalizationsComplete(loc, p.name);
    localizedCurrent.set(`${p.type}:${p.name}`, loc);
  }

  let baselineStatus = "omitida";
  let baselineSource = null;
  let baselineOrigin = null;
  const fixtureFile = path.join(ROOT, "test/fixtures/baselines", BASELINE_COMMIT, "src-i18n.js");
  try {
    if (fs.existsSync(fixtureFile)) {
      baselineSource = fs.readFileSync(fixtureFile, "utf8");
      baselineOrigin = "fixture";
    }
  } catch {
    baselineSource = null;
  }
  if (!baselineSource) {
    try {
      baselineSource = execFileSync("git", ["show", `${BASELINE_COMMIT}:src/i18n.js`], {
        cwd: ROOT,
        encoding: "utf8",
        maxBuffer: 10 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
      });
      baselineOrigin = "git";
    } catch {
      baselineSource = null;
    }
  }

  if (baselineSource) {
    const oldI18n = loadI18nWithInternals(baselineSource);
    const oldInternals = oldI18n.__internals;

    const dictChecks = [
      [
        "COMMAND_DESCRIPTION_ES_TO_EN",
        oldInternals.COMMAND_DESCRIPTION_ES_TO_EN,
        currentI18n.__internals.COMMAND_DESCRIPTION_ES_TO_EN,
      ],
      ["CHOICE_NAME_ES_TO_EN", oldInternals.CHOICE_NAME_ES_TO_EN, currentI18n.__internals.CHOICE_NAME_ES_TO_EN],
      [
        "CONTEXT_MENU_NAME_ES_TO_EN",
        oldInternals.CONTEXT_MENU_NAME_ES_TO_EN,
        currentI18n.__internals.CONTEXT_MENU_NAME_ES_TO_EN,
      ],
    ];
    for (const [dictName, oldDict, currDict] of dictChecks) {
      const dictDiffs = [];
      for (const [k, v] of Object.entries(currDict)) {
        if (!Object.prototype.hasOwnProperty.call(oldDict, k)) continue;
        if (oldDict[k] !== v) dictDiffs.push(k);
      }
      assertCondition(
        dictDiffs.length === 0,
        `Regresión en ${dictName} vs ${BASELINE_COMMIT}: ${dictDiffs.join(" | ")}`
      );
    }

    const stringDiffs = [];
    for (const key of Object.keys(STRINGS.es)) {
      if (!Object.prototype.hasOwnProperty.call(oldInternals.STRINGS.es, key)) continue;
      const sampleVars = {
        perms: "ManageGuild",
        secs: 5,
        param: "x",
        detail: "y",
        count: 3,
        duration: "5m",
        lang: "en",
      };
      const prev = oldI18n.t("en", key, sampleVars);
      const curr = currentI18n.t("en", key, sampleVars);
      if (prev !== curr) stringDiffs.push(key);
    }
    assertCondition(stringDiffs.length === 0, `Regresión en STRINGS vs ${BASELINE_COMMIT}: ${stringDiffs.join(", ")}`);

    const exactDiffs = [];
    for (const esText of Object.keys(EXACT_ES_TO_EN)) {
      if (!Object.prototype.hasOwnProperty.call(oldInternals.EXACT_ES_TO_EN, esText)) continue;
      const prev = oldI18n.translatePayload({ content: esText }, "en").content;
      const curr = currentI18n.translatePayload({ content: esText }, "en").content;
      if (prev !== curr) exactDiffs.push(esText);
    }
    assertCondition(
      exactDiffs.length === 0,
      `Regresión en EXACT_ES_TO_EN vs ${BASELINE_COMMIT}: ${exactDiffs.join(" | ")}`
    );

    const oldPatternSigs = new Set(
      oldInternals.PATTERN_ES_TO_EN.map((p) => `${p[0].source}__${p[0].flags}__${String(p[1])}`)
    );
    const missingPatternEntries = [];
    for (const pair of PATTERN_ES_TO_EN) {
      const sig = `${pair[0].source}__${pair[0].flags}__${String(pair[1])}`;
      if (!oldPatternSigs.has(sig)) missingPatternEntries.push(pair[0].source);
    }
    assertCondition(
      missingPatternEntries.length === 0,
      `Patrones alterados respecto a ${BASELINE_COMMIT}: ${missingPatternEntries.join(" | ")}`
    );

    const patternSamples = [
      "Moderador: @Mod",
      "Permisos de @User",
      "Canal #general",
      "Página 1/3",
      "Página 1/3 · 30 en total",
      "500 → 120 caracteres",
      "Español (es) → Inglés (en)",
      "No puedes banear al dueño del servidor",
      "No puedo silenciar a alguien con igual o mayor rango que el mío",
      "Fuiste advertido en **Server**",
      "Razón: Spam",
      "Advertencia `abc123` aplicada (total: `2`).",
    ];
    const patternDiffs = [];
    for (const sample of patternSamples) {
      const prev = oldI18n.translatePayload({ content: sample }, "en").content;
      const curr = currentI18n.translatePayload({ content: sample }, "en").content;
      if (prev !== curr) patternDiffs.push(sample);
    }
    assertCondition(
      patternDiffs.length === 0,
      `Regresión en PATTERN_ES_TO_EN vs ${BASELINE_COMMIT}: ${patternDiffs.join(" | ")}`
    );

    const codeDiff = execFileSync(
      "git",
      [
        "diff",
        "-U0",
        BASELINE_COMMIT,
        "--",
        "commands/",
        "events/",
        "src/",
        ":(exclude)src/i18n.js",
        ":(exclude)src/i18n/",
      ],
      { cwd: ROOT, encoding: "utf8", maxBuffer: 10 * 1024 * 1024 }
    );
    const diffLines = codeDiff.split(/\r?\n/);
    const removedLiterals = new Set();
    for (const line of diffLines) {
      if (!line.startsWith("-") || line.startsWith("---")) continue;
      for (const m of line.matchAll(/"([^"\n]{3,200})"/g)) {
        if (/\s/.test(m[1])) removedLiterals.add(m[1]);
      }
    }
    const knownEnValues = new Set(Object.values(EXACT_ES_TO_EN));
    const addedMessages = new Set();
    for (const line of diffLines) {
      if (!line.startsWith("+") || line.startsWith("+++")) continue;
      if (
        !/(?:ephemeral\(|replyError\(|replyEphemeral\(|replyInteractionEphemeral\(|ctx\.send\(|return "|error:|Msg\b)/.test(
          line
        )
      )
        continue;
      for (const m of line.matchAll(/"([^"\n]{3,200})"/g)) {
        const msg = m[1];
        if (!/\s/.test(msg) || removedLiterals.has(msg) || knownEnValues.has(msg)) continue;
        addedMessages.add(msg);
      }
    }

    const extractInlineBilingualPairs = (src) => {
      const pairs = [];
      const nestedRe =
        /(?:isEn|lang\s*===\s*["']en["'])\s*\?\s*\(\s*\w+\s*\?\s*"([^"]+)"\s*:\s*"([^"]+)"\s*\)\s*:\s*\(\s*\w+\s*\?\s*"([^"]+)"\s*:\s*"([^"]+)"\s*\)/g;
      for (const m of src.matchAll(nestedRe)) {
        pairs.push([m[1], m[3]], [m[2], m[4]]);
      }
      const simpleRe =
        /(?:isEn|(?:lang|currentLang|nextLang|active)\s*===\s*["']en["'])\s*\?\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1\s*:\s*(["'`])((?:\\.|(?!\3)[^\\])*)\3/g;
      for (const m of src.matchAll(simpleRe)) {
        pairs.push([m[2], m[4]]);
      }
      return pairs;
    };

    const inlineFiles = [
      "events/messageCreate.js",
      "commands/interactions/dramaWatcher.js",
      "commands/interactions/reactionRoles.js",
      "commands/interactions/reminderSnooze.js",
      "commands/interactions/ticketActions.js",
    ];
    let verifiedInlinePairs = 0;
    for (const relFile of inlineFiles) {
      const currSrc = fs.readFileSync(path.join(ROOT, relFile), "utf8");
      let oldSrc = "";
      try {
        oldSrc = execFileSync("git", ["show", `${BASELINE_COMMIT}:${relFile}`], {
          cwd: ROOT,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        });
      } catch {}
      const oldPairs = extractInlineBilingualPairs(oldSrc);
      const currPairs = extractInlineBilingualPairs(currSrc);
      const oldEsToEn = new Map(oldPairs.map(([en, es]) => [es, en]));
      const oldEnSet = new Set(oldPairs.map(([en]) => en));

      for (const [en, es] of currPairs) {
        assertCondition(
          Boolean(en && es && en !== es),
          `Par bilingüe inline inválido en ${relFile}: EN="${en}" ES="${es}"`
        );
        verifiedInlinePairs++;
        if (!oldEsToEn.has(es)) {
          assertCondition(
            !oldEnSet.has(en),
            `Texto inline modificado en ${relFile} sin actualizar su par EN: ES="${es}" sigue con EN antiguo="${en}"`
          );
          if (!es.includes("${")) addedMessages.add(es);
        }
      }
    }

    const modifiedMsgs = [...addedMessages];
    const missingEn = [];
    for (const msg of modifiedMsgs) {
      if (currentI18n.translatePayload({ content: msg }, "en").content === msg) {
        missingEn.push(msg);
      }
    }
    assertCondition(
      missingEn.length === 0,
      `Mensaje modificado sin traducción EN en src/i18n.js: ${missingEn.map((s) => `"${s}"`).join(", ")}`
    );

    for (const [cat, group] of Object.entries(helpCommands)) {
      for (const [key, entry] of Object.entries(group)) {
        if (entry.aliases?.length) {
          const aliasCodes = entry.aliases.map((a) => `\`.${a}\``).join(", ");
          const trAlias = currentI18n.translatePayload({ content: `> **Alias:** ${aliasCodes}` }, "en").content;
          assertCondition(
            trAlias === `> **Aliases:** ${aliasCodes}`,
            `Traducción EN de alias corrupta en help.js (${cat}.${key}): ${trAlias}`
          );
        }
        const shortPrefix = `.${entry.short}`;
        assertCondition(
          currentI18n.translatePayload({ content: shortPrefix }, "en").content === shortPrefix,
          `short alterado al traducir EN en help.js (${cat}.${key}): ${entry.short}`
        );
        const trUsage = currentI18n.translatePayload({ content: `> **Uso:** \`${entry.usage}\`` }, "en").content;
        assertCondition(
          trUsage.startsWith(`> **Usage:** \`.${entry.short}`),
          `Traducción EN de usage corrupta en help.js (${cat}.${key}): ${trUsage}`
        );
        assertCondition(
          !trUsage.includes("<titulo>"),
          `Placeholder <titulo> sin traducir en help.js (${cat}.${key}): ${trUsage}`
        );
      }
    }

    baselineStatus =
      `0 regresiones vs ${baselineOrigin} ${BASELINE_COMMIT} (${Object.keys(EXACT_ES_TO_EN).length} exact, ` +
      `${PATTERN_ES_TO_EN.length}/${oldInternals.PATTERN_ES_TO_EN.length} pattern, ` +
      `${modifiedMsgs.length} msg nuevos + ${verifiedInlinePairs} pares inline verificados, ${localizedCurrent.size} payloads)`;
  }

  return {
    stringsCount: esKeys.length,
    exactCount: Object.keys(EXACT_ES_TO_EN).length,
    patternCount: PATTERN_ES_TO_EN.length,
    baselineStatus,
  };
}

async function checkSchedulersAndRestoration() {
  const mongoose = require("mongoose");
  const { MAX_TIMEOUT_MS, clearTimerMap, scheduleLongTimeout } = require(path.join(ROOT, "src/shared/utils"));
  const { Reminder, TempBan, TempRole, TempChannel, UserConfig } = require(path.join(ROOT, "src/database"));
  const { restoreReminders, stopReminderTimers } = require(path.join(ROOT, "src/reminders"));
  const { scheduleTempUnban, stopTempBanTimers } = require(path.join(ROOT, "src/moderation"));
  const { restoreTempRoles, stopTempRoleTimers } = require(path.join(ROOT, "src/reactionRoles"));
  const { restoreTempChannels, stopChannelsWorkers } = require(path.join(ROOT, "src/channelsExtra"));

  const origDateNow = Date.now;
  const origSetTimeout = global.setTimeout;
  const origClearTimeout = global.clearTimeout;
  const origConnDesc = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
  const origUserConfigFindOne = UserConfig.findOne;
  const origReminderFind = Reminder.find;
  const origReminderFindOneAndDelete = Reminder.findOneAndDelete;
  const origTempBanExists = TempBan.exists;
  const origTempBanDeleteOne = TempBan.deleteOne;
  const origTempRoleFind = TempRole.find;
  const origTempRoleFindOne = TempRole.findOne;
  const origTempRoleDeleteOne = TempRole.deleteOne;
  const origTempChannelFind = TempChannel.find;
  const origTempChannelFindOne = TempChannel.findOne;
  const origTempChannelDeleteOne = TempChannel.deleteOne;

  let virtualNow = 1_700_000_000_000;
  let nextTimerId = 1;
  const pendingTimers = new Map();

  const flushMicrotasks = async () => {
    for (let i = 0; i < 6; i++) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  };

  const advanceTimeBy = async (deltaMs) => {
    const targetNow = virtualNow + deltaMs;
    while (true) {
      let earliest = null;
      for (const entry of pendingTimers.values()) {
        if (
          entry.fireAt <= targetNow &&
          (!earliest || entry.fireAt < earliest.fireAt || (entry.fireAt === earliest.fireAt && entry.id < earliest.id))
        ) {
          earliest = entry;
        }
      }
      if (!earliest) break;
      pendingTimers.delete(earliest.id);
      virtualNow = earliest.fireAt;
      await earliest.fn();
      await flushMicrotasks();
    }
    virtualNow = targetNow;
    await flushMicrotasks();
  };

  try {
    Date.now = () => virtualNow;
    global.setTimeout = (fn, delay = 0, ...args) => {
      const numericDelay = Math.max(0, Number(delay) || 0);
      const id = nextTimerId++;
      const handle = {
        id,
        delay: numericDelay,
        fireAt: virtualNow + numericDelay,
        fn: () => fn(...args),
        unref() {
          return this;
        },
      };
      pendingTimers.set(id, handle);
      return handle;
    };
    global.clearTimeout = (handle) => {
      if (handle && typeof handle.id === "number") {
        pendingTimers.delete(handle.id);
      }
    };

    // 1. Plazo corto (< 24.8 días)
    const testMap = new Map();
    let shortFired = 0;
    scheduleLongTimeout(testMap, "short", virtualNow + 5_000, () => {
      shortFired++;
    });
    assertCondition(testMap.size === 1, "scheduleLongTimeout corto: no registró el timer en el Map");
    await advanceTimeBy(4_999);
    assertCondition(shortFired === 0 && testMap.size === 1, "scheduleLongTimeout corto: disparó antes de tiempo");
    await advanceTimeBy(1);
    assertCondition(
      shortFired === 1 && testMap.size === 0,
      "scheduleLongTimeout corto: no disparó al vencer o no limpió el Map"
    );

    // 2. Plazo largo (> 24.8 días: 60 días = 2 tramos MAX_TIMEOUT_MS + 1 tramo final)
    const sixtyDaysMs = 60 * 86_400_000;
    let longFired = 0;
    scheduleLongTimeout(testMap, "long60d", virtualNow + sixtyDaysMs, () => {
      longFired++;
    });
    assertCondition(
      testMap.get("long60d")?.delay === MAX_TIMEOUT_MS,
      "scheduleLongTimeout >24.8d: primer tramo no usó MAX_TIMEOUT_MS"
    );
    await advanceTimeBy(MAX_TIMEOUT_MS);
    assertCondition(
      longFired === 0 && testMap.get("long60d")?.delay === MAX_TIMEOUT_MS,
      "scheduleLongTimeout >24.8d: no encadenó segundo tramo MAX_TIMEOUT_MS"
    );
    await advanceTimeBy(MAX_TIMEOUT_MS);
    const remainingChunk = sixtyDaysMs - 2 * MAX_TIMEOUT_MS;
    assertCondition(
      longFired === 0 && testMap.get("long60d")?.delay === remainingChunk,
      "scheduleLongTimeout >24.8d: tercer tramo con delay incorrecto"
    );
    await advanceTimeBy(remainingChunk - 1);
    assertCondition(longFired === 0, "scheduleLongTimeout >24.8d: disparó 1ms antes del tramo final");
    await advanceTimeBy(1);
    assertCondition(
      longFired === 1 && testMap.size === 0,
      "scheduleLongTimeout >24.8d: no disparó al finalizar el último tramo"
    );

    // 3. Cancelación a mitad de un tramo largo
    let cancelFired = 0;
    scheduleLongTimeout(testMap, "cancel40d", virtualNow + 40 * 86_400_000, () => {
      cancelFired++;
    });
    await advanceTimeBy(MAX_TIMEOUT_MS);
    assertCondition(
      cancelFired === 0 && testMap.has("cancel40d"),
      "scheduleLongTimeout cancelación: no estaba activo en el segundo tramo"
    );
    clearTimerMap(testMap, "cancel40d");
    await advanceTimeBy(30 * 86_400_000);
    assertCondition(
      cancelFired === 0 && !testMap.has("cancel40d"),
      "scheduleLongTimeout cancelación: disparó tras clearTimerMap"
    );

    // 4. Restauración tras reinicio de los 4 schedulers (con plazos > 24.8 días)
    Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true, writable: true });
    UserConfig.findOne = () => ({ select: () => ({ lean: async () => ({ lang: "es" }) }) });

    const thirtyDaysMs = 30 * 86_400_000;
    const deliveredReminders = [];
    const reminderDocs = [
      { _id: "rem_due", userId: "u1", text: "Vencido", remindAt: new Date(virtualNow - 1_000) },
      { _id: "rem_30d", userId: "u1", text: "En 30d", remindAt: new Date(virtualNow + thirtyDaysMs) },
    ];
    Reminder.find = () => ({ lean: async () => reminderDocs });
    Reminder.findOneAndDelete = ({ _id }) => ({
      lean: async () => reminderDocs.find((d) => d._id === _id) ?? null,
    });

    const unbannedUsers = [];
    const deletedTempBans = [];
    TempBan.exists = async ({ guildId, userId }) => guildId === "g1" && userId === "u_ban";
    TempBan.deleteOne = async ({ guildId, userId }) => {
      deletedTempBans.push(`${guildId}:${userId}`);
    };

    const removedRoles = [];
    const deletedTempRoles = [];
    const tempRoleExpireAt = new Date(virtualNow + thirtyDaysMs);
    TempRole.find = () => ({
      lean: async () => [{ guildId: "g1", userId: "u_role", roleId: "r1", expiresAt: tempRoleExpireAt }],
    });
    TempRole.findOne = () => ({
      lean: async () => ({ guildId: "g1", userId: "u_role", roleId: "r1", expiresAt: tempRoleExpireAt }),
    });
    TempRole.deleteOne = async ({ guildId, userId, roleId }) => {
      deletedTempRoles.push(`${guildId}:${userId}:${roleId}`);
    };

    const deletedChannels = [];
    const deletedTempChannels = [];
    const tempChannelExpireAt = new Date(virtualNow + thirtyDaysMs);
    TempChannel.find = () => ({
      lean: async () => [{ guildId: "g1", channelId: "c_temp", expiresAt: tempChannelExpireAt }],
    });
    TempChannel.findOne = () => ({
      lean: async () => ({ guildId: "g1", channelId: "c_temp", expiresAt: tempChannelExpireAt }),
    });
    TempChannel.deleteOne = async ({ channelId }) => {
      deletedTempChannels.push(channelId);
    };

    const mockGuild = {
      id: "g1",
      members: {
        unban: async (userId) => {
          unbannedUsers.push(userId);
        },
        fetch: async (userId) => ({
          id: userId,
          roles: {
            cache: new Map([["r1", { id: "r1" }]]),
            remove: async (roleId) => {
              removedRoles.push(`${userId}:${roleId}`);
            },
          },
        }),
      },
    };
    const mockClient = {
      users: {
        fetch: async (userId) => ({
          id: userId,
          send: async () => {
            deliveredReminders.push(userId);
          },
        }),
      },
      guilds: {
        cache: new Map([["g1", mockGuild]]),
        fetch: async (guildId) => (guildId === "g1" ? mockGuild : null),
      },
      channels: {
        cache: new Map([
          [
            "c_temp",
            {
              id: "c_temp",
              delete: async () => {
                deletedChannels.push("c_temp");
              },
            },
          ],
        ]),
        fetch: async () => null,
      },
    };

    await restoreReminders(mockClient);
    scheduleTempUnban(mockClient, "g1", "u_ban", new Date(virtualNow + thirtyDaysMs));
    await restoreTempRoles(mockClient);
    await restoreTempChannels(mockClient);
    await flushMicrotasks();

    assertCondition(
      deliveredReminders.length === 1,
      "restoreReminders: el recordatorio vencido no se entregó al restaurar"
    );
    assertCondition(
      unbannedUsers.length === 0 && removedRoles.length === 0 && deletedChannels.length === 0,
      "Restauración: algún scheduler de 30d disparó prematuramente en t=0"
    );

    // Avanzar primer tramo (24.85 días): ninguno de los de 30 días debe haber disparado aún
    await advanceTimeBy(MAX_TIMEOUT_MS);
    assertCondition(
      deliveredReminders.length === 1 &&
        unbannedUsers.length === 0 &&
        removedRoles.length === 0 &&
        deletedChannels.length === 0,
      "Restauración >24.8d: algún scheduler de 30d disparó al terminar el primer tramo de 24.8d"
    );

    // Avanzar tramo restante hasta completar los 30 días
    await advanceTimeBy(thirtyDaysMs - MAX_TIMEOUT_MS);
    assertCondition(
      deliveredReminders.length === 2,
      "restoreReminders >24.8d: el recordatorio de 30d no se entregó tras 30 días"
    );
    assertCondition(
      unbannedUsers.includes("u_ban") && deletedTempBans.includes("g1:u_ban"),
      "scheduleTempUnban >24.8d: no desbaneó o no limpió TempBan tras 30 días"
    );
    assertCondition(
      removedRoles.includes("u_role:r1") && deletedTempRoles.includes("g1:u_role:r1"),
      "restoreTempRoles >24.8d: no quitó el rol o no limpió TempRole tras 30 días"
    );
    assertCondition(
      deletedChannels.includes("c_temp") && deletedTempChannels.includes("c_temp"),
      "restoreTempChannels >24.8d: no eliminó el canal o no limpió TempChannel tras 30 días"
    );
  } finally {
    stopReminderTimers();
    stopTempBanTimers();
    stopTempRoleTimers();
    stopChannelsWorkers();
    Date.now = origDateNow;
    global.setTimeout = origSetTimeout;
    global.clearTimeout = origClearTimeout;
    if (origConnDesc) Object.defineProperty(mongoose.connection, "readyState", origConnDesc);
    else delete mongoose.connection.readyState;
    UserConfig.findOne = origUserConfigFindOne;
    Reminder.find = origReminderFind;
    Reminder.findOneAndDelete = origReminderFindOneAndDelete;
    TempBan.exists = origTempBanExists;
    TempBan.deleteOne = origTempBanDeleteOne;
    TempRole.find = origTempRoleFind;
    TempRole.findOne = origTempRoleFindOne;
    TempRole.deleteOne = origTempRoleDeleteOne;
    TempChannel.find = origTempChannelFind;
    TempChannel.findOne = origTempChannelFindOne;
    TempChannel.deleteOne = origTempChannelDeleteOne;
  }
}

async function checkGuildConfigCacheInvalidation() {
  const mongoose = require("mongoose");
  const { PermissionFlagsBits, ChannelType } = require("discord.js");
  const { GuildConfig, Ticket } = require(path.join(ROOT, "src/database"));
  const {
    getGuildConfigCached,
    invalidateGuildConfigCache,
    getPrefix,
    setPrefix,
    getLang,
    setLang,
    getAiContext,
    setAiContext,
    getWarnPolicy,
    setWarnPolicy,
  } = require(path.join(ROOT, "src/guild"));
  const { getAutomodConfig, updateAutomodConfig, getDramaChannelId } = require(path.join(ROOT, "src/moderationExtra"));
  const { getTicketConfig, updateTicketConfig, openTicket } = require(path.join(ROOT, "src/tickets"));
  const { isVoiceAutoStatusEnabled } = require(path.join(ROOT, "src/channelsExtra"));

  const channelSlash = require(path.join(ROOT, "commands/slash/channel")).data.data;
  const communitySlash = require(path.join(ROOT, "commands/slash/community")).data.data;
  const modSlash = require(path.join(ROOT, "commands/slash/mod")).data.data;

  const findSubcommand = (group, name) => {
    const subs = group.commands ?? group.subcommands ?? [];
    return subs.find((c) => (c.data?.name ?? c.name) === name);
  };

  const tempCmd = findSubcommand(channelSlash, "temp");
  const voiceStatusCmd = findSubcommand(channelSlash, "voicestatus");
  const welcomeCmd = findSubcommand(communitySlash, "welcome");
  const goodbyeCmd = findSubcommand(communitySlash, "goodbye");
  const birthdaySetupCmd = findSubcommand(communitySlash, "birthdaysetup");
  const dramaWatcherCmd = findSubcommand(modSlash, "dramawatcher");

  const origConnDesc = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
  const origFindOne = GuildConfig.findOne;
  const origFindOneAndUpdate = GuildConfig.findOneAndUpdate;
  const origTicketFindOne = Ticket.findOne;
  const origTicketCreate = Ticket.create;

  let findOneCount = 0;
  let updateCount = 0;
  let currentDoc = {};

  const applyDotPatch = (target, patchObj) => {
    const next = structuredClone(target);
    for (const [k, v] of Object.entries(patchObj)) {
      const parts = k.split(".");
      let cur = next;
      for (let i = 0; i < parts.length - 1; i++) {
        cur[parts[i]] = cur[parts[i]] && typeof cur[parts[i]] === "object" ? { ...cur[parts[i]] } : {};
        cur = cur[parts[i]];
      }
      cur[parts[parts.length - 1]] = v;
    }
    return next;
  };

  try {
    Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true, writable: true });

    GuildConfig.findOne = ({ guildId }) => {
      findOneCount++;
      const snapshot = { guildId, ...structuredClone(currentDoc) };
      const queryObj = {
        select() {
          return this;
        },
        lean: async () => snapshot,
        then(onFulfilled, onRejected) {
          return Promise.resolve(snapshot).then(onFulfilled, onRejected);
        },
      };
      return queryObj;
    };

    GuildConfig.findOneAndUpdate = ({ guildId }, update = {}) => {
      updateCount++;
      let next = { guildId, ...structuredClone(currentDoc) };
      if (update.$set) next = applyDotPatch(next, update.$set);
      if (update.$inc) {
        for (const [k, delta] of Object.entries(update.$inc)) {
          const parts = k.split(".");
          let cur = next;
          for (let i = 0; i < parts.length - 1; i++) {
            cur[parts[i]] = cur[parts[i]] && typeof cur[parts[i]] === "object" ? { ...cur[parts[i]] } : {};
            cur = cur[parts[i]];
          }
          const leaf = parts[parts.length - 1];
          cur[leaf] = (Number(cur[leaf]) || 0) + Number(delta);
        }
      }
      for (const [k, v] of Object.entries(update)) {
        if (!k.startsWith("$")) next[k] = v;
      }
      currentDoc = next;
      const snapshot = structuredClone(currentDoc);
      return {
        lean: async () => snapshot,
        then(onFulfilled, onRejected) {
          return Promise.resolve(snapshot).then(onFulfilled, onRejected);
        },
      };
    };

    Ticket.findOne = () => ({ lean: async () => null });
    Ticket.create = async (data) => ({ ...data });

    const makeMockCtx = (guildId, params = {}) => ({
      guild: {
        id: guildId,
        name: "TestGuild",
        ownerId: "u_admin",
        roles: { everyone: { id: guildId }, cache: new Map() },
        channels: { cache: new Map() },
      },
      user: { id: "u_admin", tag: "admin#0001", username: "admin" },
      member: {
        id: "u_admin",
        permissions: { has: () => true },
        roles: { highest: { position: 99 }, cache: new Map() },
      },
      get: (k) => (Object.prototype.hasOwnProperty.call(params, k) ? params[k] : null),
      defer: async () => {},
      send: async () => {},
      ephemeral: async () => {},
    });

    const guildId = "g_cache_test";
    const verifyWriteInvalidates = async (label, writeFn, readAndAssertFn) => {
      currentDoc = {
        guildId,
        prefix: ".",
        lang: "es",
        langSource: "auto",
        aiContext: "inicial",
        warnThreshold: 0,
        warnMuteMs: 600_000,
        automodConfig: { enabled: false },
        dramaChannelId: null,
        voiceAutoStatus: false,
        voiceHubId: "vh_old",
        ticketConfig: { enabled: true, counter: 1, categoryId: null },
        welcomeConfig: { enabled: false },
        goodbyeConfig: { enabled: false },
        birthdayConfig: { enabled: false },
      };
      invalidateGuildConfigCache(guildId);
      findOneCount = 0;
      updateCount = 0;

      // Calentar caché unificada y comprobar que múltiples lectores comparten la misma entrada
      await getPrefix(guildId);
      await getLang(guildId);
      await getAiContext(guildId);
      await getWarnPolicy(guildId);
      await getAutomodConfig(guildId);
      await getDramaChannelId(guildId);
      await getTicketConfig(guildId);
      await isVoiceAutoStatusEnabled(guildId);
      assertCondition(
        findOneCount === 1,
        `Caché unificada GuildConfig (${label}): se esperaban 1 lectura DB al calentar, ocurrieron ${findOneCount}`
      );

      const prevUpdates = updateCount;
      await writeFn();
      assertCondition(updateCount === prevUpdates + 1, `Escritura GuildConfig (${label}): no ejecutó findOneAndUpdate`);

      // La siguiente lectura debe consultar DB de nuevo (findOneCount: 1 -> 2) por haberse invalidado la caché
      await readAndAssertFn();
      assertCondition(
        findOneCount === 2,
        `Invalidación GuildConfig (${label}): la caché no se invalidó tras escribir (findOneCount=${findOneCount}, esperado=2)`
      );
    };

    // 1. setLang
    await verifyWriteInvalidates(
      "setLang",
      () => setLang(guildId, "en"),
      async () => {
        const lang = await getLang(guildId);
        assertCondition(lang === "en", "setLang: no devolvió el nuevo idioma tras invalidar");
      }
    );

    // 2. setAiContext
    await verifyWriteInvalidates(
      "setAiContext",
      () => setAiContext(guildId, "contexto actualizado"),
      async () => {
        const ctxText = await getAiContext(guildId);
        assertCondition(
          ctxText === "contexto actualizado",
          "setAiContext: no devolvió el nuevo contexto tras invalidar"
        );
      }
    );

    // 3. setWarnPolicy
    await verifyWriteInvalidates(
      "setWarnPolicy",
      () => setWarnPolicy(guildId, { warnThreshold: 4, warnMuteMs: 120_000 }),
      async () => {
        const pol = await getWarnPolicy(guildId);
        assertCondition(
          pol.warnThreshold === 4 && pol.warnMuteMs === 120_000,
          "setWarnPolicy: no devolvió la nueva política"
        );
      }
    );

    // 4. setPrefix
    await verifyWriteInvalidates(
      "setPrefix",
      () => setPrefix(guildId, "!"),
      async () => {
        const p = await getPrefix(guildId);
        assertCondition(p === "!", "setPrefix: no devolvió el nuevo prefijo");
      }
    );

    // 5. updateAutomodConfig
    await verifyWriteInvalidates(
      "updateAutomodConfig",
      () => updateAutomodConfig(guildId, { enabled: true }),
      async () => {
        const cfg = await getAutomodConfig(guildId);
        assertCondition(cfg.enabled === true, "updateAutomodConfig: no devolvió automod activado");
      }
    );

    // 6. updateTicketConfig
    await verifyWriteInvalidates(
      "updateTicketConfig",
      () => updateTicketConfig(guildId, { categoryId: "cat_99" }),
      async () => {
        const cfg = await getTicketConfig(guildId);
        assertCondition(cfg.categoryId === "cat_99", "updateTicketConfig: no devolvió la nueva categoría");
      }
    );

    // 7. openTicket
    await verifyWriteInvalidates(
      "openTicket",
      () =>
        openTicket({
          guild: {
            id: guildId,
            roles: { everyone: { id: guildId }, cache: new Map() },
            members: {
              me: { id: "bot_1", permissions: { has: (p) => p === PermissionFlagsBits.ManageChannels } },
            },
            channels: {
              cache: new Map(),
              create: async () => ({ id: "tkt_ch_1", send: async () => {}, delete: async () => {} }),
            },
          },
          user: { id: "u_opener", username: "opener" },
        }),
      async () => {
        const cfg = await getTicketConfig(guildId);
        assertCondition(cfg.counter === 2, "openTicket: no reflejó el incremento de counter tras invalidar");
      }
    );

    // 8. /channel temp (off)
    await verifyWriteInvalidates(
      "/channel temp (off)",
      () => tempCmd.code(makeMockCtx(guildId, { modo: "off" })),
      async () => {
        const doc = await getGuildConfigCached(guildId);
        assertCondition(doc?.voiceHubId === null, "/channel temp (off): no invalidó voiceHubId");
      }
    );

    // 9. /channel temp (hub)
    await verifyWriteInvalidates(
      "/channel temp (hub)",
      () =>
        tempCmd.code(
          makeMockCtx(guildId, {
            modo: "hub",
            canal_hub: { id: "vh_new", type: ChannelType.GuildVoice, parentId: "cat_v" },
            nombre: "Sala {user.username}",
          })
        ),
      async () => {
        const doc = await getGuildConfigCached(guildId);
        assertCondition(doc?.voiceHubId === "vh_new", "/channel temp (hub): no invalidó voiceHubId");
      }
    );

    // 10. /channel voicestatus (modo_auto)
    await verifyWriteInvalidates(
      "/channel voicestatus (modo_auto)",
      () => voiceStatusCmd.code(makeMockCtx(guildId, { modo_auto: "on" })),
      async () => {
        const enabled = await isVoiceAutoStatusEnabled(guildId);
        assertCondition(enabled === true, "/channel voicestatus: no reflejó voiceAutoStatus=true");
      }
    );

    // 11a. /community welcome
    await verifyWriteInvalidates(
      "/community welcome",
      () => welcomeCmd.code(makeMockCtx(guildId, { estado: "on", mensaje: "Hola {user}" })),
      async () => {
        const doc = await getGuildConfigCached(guildId);
        assertCondition(doc?.welcomeConfig?.enabled === true, "/community welcome: no invalidó welcomeConfig");
      }
    );

    // 11b. /community goodbye
    await verifyWriteInvalidates(
      "/community goodbye",
      () => goodbyeCmd.code(makeMockCtx(guildId, { estado: "on", mensaje: "Adiós {user}" })),
      async () => {
        const doc = await getGuildConfigCached(guildId);
        assertCondition(doc?.goodbyeConfig?.enabled === true, "/community goodbye: no invalidó goodbyeConfig");
      }
    );

    // 12. /community birthdaysetup
    await verifyWriteInvalidates(
      "/community birthdaysetup",
      () => birthdaySetupCmd.code(makeMockCtx(guildId, { estado: "on" })),
      async () => {
        const doc = await getGuildConfigCached(guildId);
        assertCondition(doc?.birthdayConfig?.enabled === true, "/community birthdaysetup: no invalidó birthdayConfig");
      }
    );

    // 13. /mod dramawatcher
    await verifyWriteInvalidates(
      "/mod dramawatcher",
      () =>
        dramaWatcherCmd.code(
          makeMockCtx(guildId, {
            accion: "set",
            canal: { id: "ch_drama_1", isTextBased: () => true },
          })
        ),
      async () => {
        const id = await getDramaChannelId(guildId);
        assertCondition(id === "ch_drama_1", "/mod dramawatcher: no invalidó dramaChannelId");
      }
    );
  } finally {
    invalidateGuildConfigCache();
    if (origConnDesc) Object.defineProperty(mongoose.connection, "readyState", origConnDesc);
    else delete mongoose.connection.readyState;
    GuildConfig.findOne = origFindOne;
    GuildConfig.findOneAndUpdate = origFindOneAndUpdate;
    Ticket.findOne = origTicketFindOne;
    Ticket.create = origTicketCreate;
  }
}

async function checkV2AndHotfixes() {
  const mongoose = require("mongoose");
  const { lintComponents } = require("gralonium");
  const { isValidMenuEmoji } = require(path.join(ROOT, "src/shared/utils"));
  const { buildDramaWatcherCard } = require(path.join(ROOT, "src/moderationExtra"));
  const { buildSetupCard } = require(path.join(ROOT, "src/panels"));
  const { buildTicketControlCard, buildTicketSetupCard, buildTicketPanelPayload } = require(
    path.join(ROOT, "src/tickets")
  );
  const { buildReactionRolePanelPayload } = require(path.join(ROOT, "src/reactionRoles"));
  const { buildDossierPayload } = require(path.join(ROOT, "src/contextMenus"));
  const { translatePayload } = require(path.join(ROOT, "src/i18n"));
  const { ReactionRolePanel, GuildConfig } = require(path.join(ROOT, "src/database"));
  const roleSlash = require(path.join(ROOT, "commands/slash/role")).data.data;
  const communitySlash = require(path.join(ROOT, "commands/slash/community")).data.data;

  const findSub = (group, name) =>
    (group.commands ?? group.subcommands ?? []).find((c) => (c.data?.name ?? c.name) === name);

  // 1. Gralonium lint + Game Mode check en todos los cards/menus principales
  const mockView = { id: (action) => `v2_verify:${action}` };
  const mockGuild = { id: "g_verify", name: "VerifyGuild", iconURL: () => "https://cdn.discordapp.com/icons/1/a.png" };
  const mockUser = {
    id: "u_verify",
    tag: "verify#0001",
    username: "verify",
    createdTimestamp: Date.now() - 86_400_000,
    displayAvatarURL: () => "https://cdn.discordapp.com/avatars/1/a.png",
  };
  const lintTargets = [
    [
      "DramaWatcher(ES)",
      buildDramaWatcherCard({
        targetUser: mockUser,
        channelId: "c1",
        reason: "Spam",
        ruleName: "AutoMod",
        excerpt: "hola",
        lang: "es",
      }),
    ],
    [
      "DramaWatcher(EN)",
      buildDramaWatcherCard({
        targetUser: mockUser,
        channelId: "c1",
        reason: "Spam",
        ruleName: "AutoMod",
        excerpt: "hi",
        lang: "en",
      }),
    ],
    [
      "ServerSetup",
      buildSetupCard({
        guild: mockGuild,
        prefix: ".",
        logChannelId: "c1",
        joinRoleDoc: { roleId: "r1", ignoreBots: false },
        lang: "es",
        view: mockView,
        isEnded: false,
        hasCustomBot: true,
      }),
    ],
    [
      "TicketControl",
      buildTicketControlCard({
        ticket: { number: 1, openerId: "u1", category: "Soporte" },
        openerUser: mockUser,
        formAnswers: [
          ["Motivo", "Ayuda con permisos"],
          ["Prioridad", "Alta"],
        ],
        lang: "es",
      }),
    ],
    [
      "TicketSetup",
      buildTicketSetupCard({
        guild: mockGuild,
        cfg: { enabled: true, categoryId: "cat1", logChannelId: "c1", supportRoleId: "r1", welcomeMessage: "Hola" },
        lang: "es",
        view: mockView,
        isEnded: false,
      }),
    ],
    [
      "TicketPanel(button)",
      buildTicketPanelPayload({ title: "Soporte", category: "General", buttonLabel: "Abrir", lang: "es" }),
    ],
    [
      "TicketPanel(menu)",
      buildTicketPanelPayload({
        title: "Soporte",
        options: "🎫 | General | Ayuda\n🛡️ | Reportes | Moderación",
        lang: "es",
      }),
    ],
    [
      "ReactionRole(buttons)",
      buildReactionRolePanelPayload({
        panelId: "p1",
        title: "Roles",
        color: "#23a55a",
        displayType: "buttons",
        entries: [{ key: "k1", emoji: "🎮", label: "Gamer", roleId: "r1" }],
      }),
    ],
    [
      "ReactionRole(select)",
      buildReactionRolePanelPayload({
        panelId: "p2",
        title: "Roles",
        color: "#3498db",
        displayType: "select",
        entries: [
          { key: "k1", emoji: "🎮", label: "Gamer", roleId: "r1" },
          { key: "k2", emoji: null, label: "Music", roleId: "r2" },
        ],
      }),
    ],
    [
      "ModDossier",
      buildDossierPayload({
        targetUser: mockUser,
        member: { joinedTimestamp: Date.now(), roles: { highest: { position: 1 } } },
        cases: [],
        modMember: { id: "m1", permissions: { has: () => true }, roles: { highest: { position: 10 } } },
        guild: { ownerId: "o1" },
        ids: { warn: "w1", mute: "m1", kick: "k1" },
      }),
    ],
  ];
  for (const [label, target] of lintTargets) {
    const res = lintComponents(target, { strictGameMode: true });
    assertCondition(
      res.ok && res.errors.length === 0 && res.warnings.length === 0,
      `V2 lint (${label}): ${JSON.stringify([...res.errors, ...res.warnings])}`
    );
  }

  // 2. Validación estricta de un solo grafema en isValidMenuEmoji
  for (const okEmoji of ["🎮", "❤️", "🇲🇽", "1️⃣", "<:ok:123456789012345678>", "<a:ok:123456789012345678>"]) {
    assertCondition(isValidMenuEmoji(okEmoji) === true, `isValidMenuEmoji rechazó emoji válido: ${okEmoji}`);
  }
  for (const badEmoji of ["🎮🔥", "🔴:", "✨ -", "©", "abc", ""]) {
    assertCondition(isValidMenuEmoji(badEmoji) === false, `isValidMenuEmoji aceptó entrada inválida: ${badEmoji}`);
  }

  // 3. /role reaction accion:send reintenta sin emojis ante 50035 COMPONENT_INVALID_EMOJI
  const origRrFindOne = ReactionRolePanel.findOne;
  const origFindOneAndUpdate = GuildConfig.findOneAndUpdate;
  const origConnDesc = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
  try {
    const reactionCmd = findSub(roleSlash, "reaction");
    const fakePanel = {
      guildId: "g_rr",
      panelId: "p1",
      channelId: "ch_rr",
      title: "Roles",
      entries: [{ key: "k1", emoji: "🎮", label: "Gamer", roleId: "r1" }],
      save: async () => {},
    };
    ReactionRolePanel.findOne = async () => fakePanel;

    const sendCalls = [];
    const replies = [];
    const fakeChannel = {
      id: "ch_rr",
      isTextBased: () => true,
      send: async (payload) => {
        sendCalls.push(payload);
        if (sendCalls.length === 1) {
          throw Object.assign(new Error("Invalid Form Body\ncomponents[0]: COMPONENT_INVALID_EMOJI"), { code: 50035 });
        }
        return { id: "sent_rr_1", react: async () => {} };
      },
    };
    const rrParams = { accion: "send", panel_id: "p1", canal: fakeChannel };
    await reactionCmd.code({
      guild: { id: "g_rr", channels: { cache: new Map([["ch_rr", fakeChannel]]) } },
      channel: fakeChannel,
      get: (k) => (k in rrParams ? rrParams[k] : null),
      defer: async () => {},
      ephemeral: async (msg) => replies.push(msg),
    });
    assertCondition(
      sendCalls.length === 2,
      `/role reaction send retry: se esperaban 2 intentos, hubo ${sendCalls.length}`
    );
    const serializedContainer =
      typeof sendCalls[1]?.components?.[0]?.toJSON === "function"
        ? sendCalls[1].components[0].toJSON()
        : sendCalls[1]?.components?.[0];
    const retryButtons = serializedContainer?.components?.find?.((c) => c.type === 1)?.components ?? [];
    assertCondition(
      retryButtons.length === 1 && !retryButtons[0].emoji,
      "/role reaction send retry: no omitió emoji inválido"
    );
    assertCondition(
      replies.some((m) => String(m).includes("p1")),
      "/role reaction send retry: faltó confirmación"
    );

    // 4. /community welcome ejecuta ctx.defer() antes de escribir en DB
    Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true, writable: true });
    const callOrder = [];
    GuildConfig.findOneAndUpdate = () => {
      callOrder.push("db");
      return { lean: async () => ({ welcomeConfig: { enabled: true, message: "Hola" } }) };
    };
    const welcomeCmd = findSub(communitySlash, "welcome");
    const wParams = { estado: "on", mensaje: "Hola" };
    await welcomeCmd.code({
      guild: { id: "g_w" },
      user: { id: "u1" },
      member: null,
      get: (k) => (k in wParams ? wParams[k] : null),
      defer: async () => {
        callOrder.push("defer");
      },
      send: async () => {
        callOrder.push("send");
      },
      ephemeral: async () => {},
    });
    assertCondition(
      callOrder[0] === "defer" && callOrder[1] === "db" && callOrder[2] === "send",
      `/community welcome orden inválido: ${JSON.stringify(callOrder)}`
    );
  } finally {
    ReactionRolePanel.findOne = origRrFindOne;
    GuildConfig.findOneAndUpdate = origFindOneAndUpdate;
    if (origConnDesc) Object.defineProperty(mongoose.connection, "readyState", origConnDesc);
    else delete mongoose.connection.readyState;
  }

  // 5. Traducción EN en OVERFLOW_MENU (25) + preservación de OVERFLOW_SOURCE_SYMBOL
  const esDrama = buildDramaWatcherCard({
    targetUser: mockUser,
    channelId: "c1",
    reason: "Spam",
    ruleName: "AutoMod",
    lang: "es",
  });
  const enPayload = translatePayload(esDrama.toPayload({ forceNativeOverflow: true }), "en");
  const containerChildren = enPayload.components?.[0]?.components ?? [];
  const overflowAccessory = containerChildren.find((c) => c?.accessory?.type === 25)?.accessory;
  assertCondition(Boolean(overflowAccessory), "i18n Overflow: no encontró accessory type 25");
  assertCondition(
    overflowAccessory.groups?.[0]?.label === "Sanctions",
    `i18n Overflow group[0]: ${overflowAccessory.groups?.[0]?.label}`
  );
  const group1Items = overflowAccessory.groups?.[1]?.components ?? overflowAccessory.groups?.[1]?.items;
  assertCondition(
    group1Items?.[0]?.label === "Security (Invites/DMs)",
    `i18n Overflow item label: ${group1Items?.[0]?.label}`
  );
  assertCondition(
    Boolean(enPayload[Symbol.for("gralonium.v2.overflowSource")]),
    "i18n Overflow: translatePayload no preservó OVERFLOW_SOURCE_SYMBOL"
  );

  // 6. V2ModalBuilder + ColorPicker (28) + fileTypes + translateModal EN + extractFields
  const { ComponentsV2Builder, V2ModalBuilder } = require("gralonium");
  const { translateModal } = require(path.join(ROOT, "src/i18n"));
  const { buildListCard, sendWithCollapsibleFallback, resetCollapsibleFallback } = require(
    path.join(ROOT, "src/shared/ui")
  );
  const { buildActionCard } = require(path.join(ROOT, "src/runtime"));
  const { setVoiceChannelStatus } = require(path.join(ROOT, "src/channelsExtra"));

  const sampleModal = new V2ModalBuilder({ customId: "v2_verify_modal", title: "Editar color del rol" })
    .addColorPicker({ label: "Color primario", customId: "primario", defaultColor: "#ff383d", required: false })
    .addFileUpload({ label: "Avatar", customId: "avatar", maxValues: 1, required: false, fileTypes: ["image"] })
    .addRadioGroup({
      label: "Estilo de color",
      customId: "estilo",
      required: true,
      options: [
        { label: "Sólido", value: "solid", default: true },
        { label: "Quitar color", value: "clear" },
      ],
    })
    .addCheckboxGroup({
      label: "¿Qué campos deseas restablecer?",
      customId: "scopes",
      required: true,
      minValues: 1,
      maxValues: 2,
      options: [
        { label: "Avatar del servidor", value: "avatar", default: true },
        { label: "Color del bot", value: "color", default: true },
      ],
    })
    .addCheckbox({ label: "Notificar al usuario por DM", customId: "notify_dm", default: true })
    .build();

  const enModal = translateModal(sampleModal, "en");
  const enModalJson = typeof enModal.toJSON === "function" ? enModal.toJSON() : enModal;
  assertCondition(enModalJson.title === "Edit role color", `translateModal title: ${enModalJson.title}`);
  assertCondition(enModalJson.components?.[0]?.component?.type === 28, "translateModal ColorPicker type != 28");
  assertCondition(
    enModalJson.components?.[0]?.component?.default === 0xff383d,
    "translateModal ColorPicker default alterado"
  );
  assertCondition(
    JSON.stringify(enModalJson.components?.[1]?.component?.file_types) === JSON.stringify(["image"]),
    "translateModal FileUpload file_types alterado"
  );
  assertCondition(enModalJson.components?.[2]?.component?.type === 21, "translateModal RadioGroup type != 21");
  assertCondition(
    enModalJson.components?.[2]?.component?.options?.[0]?.label === "Solid",
    `translateModal RadioGroup label: ${enModalJson.components?.[2]?.component?.options?.[0]?.label}`
  );
  assertCondition(enModalJson.components?.[3]?.component?.type === 22, "translateModal CheckboxGroup type != 22");
  assertCondition(enModalJson.components?.[4]?.component?.type === 23, "translateModal Checkbox type != 23");

  const extracted = V2ModalBuilder.extractFields({
    components: [
      { type: 18, component: { type: 28, custom_id: "primario", value: 0x23a55a } },
      { type: 18, component: { type: 19, custom_id: "avatar", values: ["att_1"] } },
      { type: 18, component: { type: 21, custom_id: "estilo", value: "solid" } },
      { type: 18, component: { type: 22, custom_id: "scopes", values: ["avatar"] } },
      { type: 18, component: { type: 23, custom_id: "notify_dm", value: true } },
    ],
  });
  assertCondition(
    extracted.primario === 0x23a55a &&
      extracted.estilo === "solid" &&
      extracted.notify_dm === true &&
      Array.isArray(extracted.avatar) &&
      extracted.avatar[0] === "att_1" &&
      Array.isArray(extracted.scopes) &&
      extracted.scopes[0] === "avatar",
    `V2ModalBuilder.extractFields inesperado: ${JSON.stringify(extracted)}`
  );

  // 7. ThumbnailSize + Collapsible (24) lint + i18n
  const listCardSmall = buildListCard({
    title: "Roles",
    lines: ["1. Admin", "2. Mod"],
    thumbnail: "https://cdn.discordapp.com/icons/1/a.png",
    thumbnailSize: "small",
  });
  const actionCardSmall = buildActionCard({
    title: "Rol añadido",
    fields: [["Rol", "`Admin`"]],
    thumbnail: "https://cdn.discordapp.com/avatars/1/a.png",
    thumbnailSize: "small",
  });
  const collapsibleCard = new ComponentsV2Builder({ color: "#ff383d" }).addText("### Perfil").addCollapsible((c) => {
    c.addItem("Tag de servidor", "Etiqueta: `TEST`", { expanded: false });
    c.addItem("Decoraciones", "Activa", { expanded: false });
  });

  for (const [label, target] of [
    ["ListCard(small)", listCardSmall],
    ["ActionCard(small)", actionCardSmall],
    ["Collapsible", collapsibleCard],
  ]) {
    const res = lintComponents(target, { strictGameMode: true });
    assertCondition(
      res.ok && res.errors.length === 0 && res.warnings.length === 0,
      `V2 lint (${label}): ${JSON.stringify([...res.errors, ...res.warnings])}`
    );
  }
  assertCondition(
    lintComponents(collapsibleCard).stats.hasCollapsible === true,
    "Collapsible stats.hasCollapsible != true"
  );
  const enCollapsiblePayload = translatePayload(collapsibleCard.toPayload(), "en");
  const enCollNode = enCollapsiblePayload.components?.[0]?.components?.find((c) => c?.type === 24);
  assertCondition(
    enCollNode?.items?.[0]?.label === "Server Tag",
    `i18n Collapsible label inesperado: ${enCollNode?.items?.[0]?.label}`
  );

  // 8. setVoiceChannelStatus usa ch.setStatus() nativo cuando está en caché y fallback REST si no
  const statusCalls = [];
  const cachedClient = {
    channels: {
      cache: new Map([
        [
          "vc_1",
          {
            setStatus: async (s, r) => statusCalls.push({ via: "native", s, r }),
          },
        ],
      ]),
    },
    rest: {
      put: async (route, opts) => statusCalls.push({ via: "rest", route, opts }),
    },
  };
  await setVoiceChannelStatus(cachedClient, "vc_1", "Jugando", "test");
  await setVoiceChannelStatus(cachedClient, "vc_uncached", "Chilling", "fallback");
  assertCondition(
    statusCalls[0]?.via === "native" && statusCalls[0]?.s === "Jugando" && statusCalls[0]?.r === "test",
    `setVoiceChannelStatus nativo falló: ${JSON.stringify(statusCalls[0])}`
  );
  assertCondition(
    statusCalls[1]?.via === "rest" && statusCalls[1]?.opts?.body?.status === "Chilling",
    `setVoiceChannelStatus fallback REST falló: ${JSON.stringify(statusCalls[1])}`
  );

  // 9. sendWithCollapsibleFallback degrada ante 50035 en type 24
  resetCollapsibleFallback();
  const fbAttempts = [];
  const fbResult = await sendWithCollapsibleFallback(
    async (flag) => {
      fbAttempts.push(flag);
      if (flag) {
        throw Object.assign(
          new Error("Invalid Form Body: components[0].components[1].type: Value must be one of (1, 9, 10, 12, 13, 14)"),
          { code: 50035 }
        );
      }
      return "ok_fallback";
    },
    ({ useCollapsible }) => useCollapsible
  );
  resetCollapsibleFallback();
  assertCondition(
    fbResult === "ok_fallback" && fbAttempts.length === 2 && fbAttempts[0] === true && fbAttempts[1] === false,
    `sendWithCollapsibleFallback inesperado: ${JSON.stringify({ fbResult, fbAttempts })}`
  );

  // 10. AI fallback tagging (isAiUnavailable), cooldown helper, and EN translation
  const { generateWithFallback, resetAiCooldowns } = require(path.join(ROOT, "src/ai"));
  assertCondition(typeof resetAiCooldowns === "function", "src/ai.js no exporta resetAiCooldowns");
  resetAiCooldowns();
  const aiMsgEs = "La IA está saturada o temporalmente no disponible. Intenta de nuevo en unos segundos.";
  const aiMsgEn = translatePayload({ content: aiMsgEs }, "en").content;
  assertCondition(
    aiMsgEn !== aiMsgEs && aiMsgEn.toLowerCase().includes("unavailable"),
    `Traducción EN faltante para mensaje de indisponibilidad IA: ${aiMsgEn}`
  );
  const triedModels = [];
  let aiErr = null;
  try {
    await generateWithFallback(
      { model: "mock-a", contents: [{ role: "user", parts: [{ text: "hi" }] }], config: {}, timeoutMs: 2000 },
      ["mock-a", "mock-b"],
      {
        fixedClient: {
          models: {
            generateContent: async (p) => {
              triedModels.push(p.model);
              throw Object.assign(new Error("503 Service Unavailable"), { status: 503 });
            },
          },
        },
      }
    );
  } catch (err) {
    aiErr = err;
  }
  resetAiCooldowns();
  assertCondition(
    aiErr?.isAiUnavailable === true && triedModels.includes("mock-a") && triedModels.includes("mock-b"),
    `generateWithFallback (503) inesperado: ${JSON.stringify({ isAiUnavailable: aiErr?.isAiUnavailable, triedModels })}`
  );
}

async function checkSchedulerIdempotency() {
  const mongoose = require("mongoose");
  const { Reminder, TempRole, TempChannel } = require(path.join(ROOT, "src/database"));
  const channelsExtra = require(path.join(ROOT, "src/channelsExtra"));
  const feeds = require(path.join(ROOT, "src/feeds"));
  const automation = require(path.join(ROOT, "src/automation"));
  const community = require(path.join(ROOT, "src/community"));
  const reminders = require(path.join(ROOT, "src/reminders"));
  const moderation = require(path.join(ROOT, "src/moderation"));
  const reactionRoles = require(path.join(ROOT, "src/reactionRoles"));

  const warnings = [];
  const onWarning = (w) => warnings.push(w);
  const origConnDesc = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
  const origReminderFind = Reminder.find;
  const origTempRoleFind = TempRole.find;
  const origTempChannelFind = TempChannel.find;
  const future = new Date(Date.now() + 30 * 86_400_000);
  const mockClient = {
    guilds: { fetch: async () => null, cache: new Map() },
    users: { fetch: async () => null },
    channels: { cache: new Map(), fetch: async () => null },
  };

  try {
    process.on("warning", onWarning);
    Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true, writable: true });

    channelsExtra.startChannelsWorkers(mockClient);
    const c1 = channelsExtra.getSchedulerStats().intervalCount;
    channelsExtra.startChannelsWorkers(mockClient);
    const c2 = channelsExtra.getSchedulerStats();
    assertCondition(
      c1 === 1 && c2.intervalCount === 1 && c2.started === true,
      `startChannelsWorkers duplico intervalos: ${JSON.stringify({ c1, c2 })}`
    );

    feeds.startSocialFeedWorker(mockClient);
    const f1 = feeds.getSchedulerStats().intervalCount;
    feeds.startSocialFeedWorker(mockClient);
    const f2 = feeds.getSchedulerStats();
    assertCondition(
      f1 === 1 && f2.intervalCount === 1 && f2.started === true,
      `startSocialFeedWorker duplico intervalos: ${JSON.stringify({ f1, f2 })}`
    );

    automation.startAutomationWorkers(mockClient);
    const a1 = automation.getSchedulerStats().intervalCount;
    automation.startAutomationWorkers(mockClient);
    const a2 = automation.getSchedulerStats();
    assertCondition(
      a1 === 1 && a2.intervalCount === 1 && a2.started === true,
      `startAutomationWorkers duplico intervalos: ${JSON.stringify({ a1, a2 })}`
    );

    community.startCommunityWorkers(mockClient);
    const cm1 = community.getSchedulerStats().intervalCount;
    community.startCommunityWorkers(mockClient);
    const cm2 = community.getSchedulerStats();
    assertCondition(
      cm1 === 1 && cm2.intervalCount === 1 && cm2.started === true,
      `startCommunityWorkers duplico intervalos: ${JSON.stringify({ cm1, cm2 })}`
    );

    Reminder.find = () => ({ lean: async () => [{ _id: "r_idem", userId: "u1", text: "x", remindAt: future }] });
    TempRole.find = () => ({ lean: async () => [{ guildId: "g1", userId: "u1", roleId: "r1", expiresAt: future }] });
    TempChannel.find = () => ({ lean: async () => [{ guildId: "g1", channelId: "c_idem", expiresAt: future }] });
    Reminder.findOneAndDelete = () => ({ lean: async () => null });
    TempRole.findOne = () => ({ lean: async () => null });
    TempChannel.findOne = () => ({ lean: async () => null });

    await reminders.restoreReminders(mockClient);
    const rem1 = reminders.getSchedulerStats().timerCount;
    await reminders.restoreReminders(mockClient);
    const rem2 = reminders.getSchedulerStats();
    assertCondition(
      rem1 === 1 && rem2.timerCount === 1 && rem2.started === true,
      `restoreReminders duplico timers: ${JSON.stringify({ rem1, rem2 })}`
    );

    await reactionRoles.restoreTempRoles(mockClient);
    const rr1 = reactionRoles.getSchedulerStats().timerCount;
    await reactionRoles.restoreTempRoles(mockClient);
    const rr2 = reactionRoles.getSchedulerStats();
    assertCondition(
      rr1 === 1 && rr2.timerCount === 1,
      `restoreTempRoles duplico timers: ${JSON.stringify({ rr1, rr2 })}`
    );

    await channelsExtra.restoreTempChannels(mockClient);
    const tc1 = channelsExtra.getSchedulerStats().timerCount;
    await channelsExtra.restoreTempChannels(mockClient);
    const tc2 = channelsExtra.getSchedulerStats();
    assertCondition(
      tc1 === 1 && tc2.timerCount === 1,
      `restoreTempChannels duplico timers: ${JSON.stringify({ tc1, tc2 })}`
    );

    moderation.scheduleTempUnban(mockClient, "g1", "u_ban", future);
    const tb1 = moderation.getSchedulerStats().timerCount;
    moderation.scheduleTempUnban(mockClient, "g1", "u_ban", future);
    const tb2 = moderation.getSchedulerStats();
    assertCondition(
      tb1 === 1 && tb2.timerCount === 1,
      `scheduleTempUnban duplico timers: ${JSON.stringify({ tb1, tb2 })}`
    );

    const maxListeners = warnings.filter((w) => w && w.name === "MaxListenersExceededWarning");
    assertCondition(maxListeners.length === 0, `MaxListenersExceededWarning detectado: ${maxListeners.length}`);
  } finally {
    process.removeListener("warning", onWarning);
    reminders.stopReminderTimers();
    moderation.stopTempBanTimers();
    reactionRoles.stopTempRoleTimers();
    channelsExtra.stopChannelsWorkers();
    feeds.stopSocialFeedWorker();
    automation.stopAutomationWorkers();
    community.stopCommunityWorkers();
    if (origConnDesc) Object.defineProperty(mongoose.connection, "readyState", origConnDesc);
    else delete mongoose.connection.readyState;
    Reminder.find = origReminderFind;
    TempRole.find = origTempRoleFind;
    TempChannel.find = origTempChannelFind;
  }
}

async function main() {
  const jsFiles = collectJsFiles(ROOT);
  const checkedFiles = checkSyntax(jsFiles);
  console.log(`[OK] Sintaxis: ${checkedFiles} archivos .js válidos`);

  const counts = await checkCountsAndLoad();
  console.log(
    `[OK] Conteos: ${counts.slashRoots} raíces / ${counts.slashSubs} subcomandos slash, ` +
      `${counts.prefixed} prefijo, ${counts.contextMenus} menús (${counts.interactions} interacciones), ` +
      `${counts.events.listenerCount} eventos en ${counts.events.eventFiles} archivos`
  );

  const i18nStats = checkI18n(jsFiles, counts.rawPayloads, counts.helpCommands);
  console.log(
    `[OK] i18n: ${i18nStats.stringsCount} claves STRINGS, ${i18nStats.exactCount} EXACT, ` +
      `${i18nStats.patternCount} PATTERN (${i18nStats.baselineStatus})`
  );

  await checkSchedulersAndRestoration();

  console.log(
    "[OK] Schedulers: scheduleLongTimeout (<24.8d, >24.8d, cancelación) y restauración de 4 servicios verificados"
  );

  await checkSchedulerIdempotency();
  console.log(
    "[OK] Schedulers idempotentes: doble start*/restore*/schedule* sin duplicar timers/intervalos ni MaxListenersExceededWarning"
  );

  await checkGuildConfigCacheInvalidation();
  console.log(
    "[OK] GuildConfig: caché unificada (8 lectores) e invalidación en los 14 flujos de escritura verificadas"
  );

  await checkV2AndHotfixes();
  console.log(
    "[OK] V2 & Hotfixes: 8 cards linted (Game Mode OK), emoji estricto/rescate 50035, defer en greetings e i18n Overflow verificados"
  );

  const { runB2Tests } = require("./test-b2");
  const b2Summary = await runB2Tests();
  console.log(`[OK] B2: ${b2Summary}`);

  const { runAdapterTests } = require("./test-adapter");
  const adapterSummary = runAdapterTests();
  console.log(`[OK] Adapter: ${adapterSummary}`);

  const { runApiTests } = require("./test-api");
  const apiSummary = await runApiTests();
  console.log(`[OK] API: ${apiSummary}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(`[FAIL] ${err?.message || err}`);
    process.exit(1);
  });
