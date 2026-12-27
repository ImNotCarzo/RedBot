const { EmbedBuilder, ModalBuilder } = require("discord.js");
const { translateText } = require("./patterns");
const {
  langStorage,
  DEFAULT_RED_INT,
  getCurrentLang,
  getCurrentAccentColor,
  runWithGuildContext,
} = require("./runtime");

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
    plain.items = plain.items.map((it) =>
      it && typeof it === "object" ? applyAccentColorToComponentNode(it, accentInt) : it
    );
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
  if (Array.isArray(out.components))
    out.components = out.components.map((c) => applyAccentColorToComponentNode(c, accentInt));
  return out;
}

const INTERACTION_I18N_WRAPPED = Symbol.for("redbot.interactionI18nWrapped");

function wrapInteractionForLang(interaction, lang, getDynamicLang = null, getDynamicTheme = null) {
  if (!interaction || typeof interaction !== "object" || interaction[INTERACTION_I18N_WRAPPED]) {
    return interaction;
  }
  const initialTheme = getCurrentAccentColor();
  if (
    lang !== "en" &&
    initialTheme === null &&
    typeof getDynamicLang !== "function" &&
    typeof getDynamicTheme !== "function"
  ) {
    return interaction;
  }
  interaction[INTERACTION_I18N_WRAPPED] = true;

  const resolveLang = () =>
    (typeof getDynamicLang === "function" ? getDynamicLang() : null) ?? langStorage.getStore() ?? lang;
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

module.exports = {
  translateComponentNode,
  translateEmbed,
  translateModal,
  translatePayload,
  applyAccentColorToComponentNode,
  applyAccentColorToEmbed,
  applyAccentColorToPayload,
  wrapInteractionForLang,
  installV2I18nHooks,
};
