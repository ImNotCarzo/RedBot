const { Logger } = require("./runtime");
const { fetchPublic, readBodyLimited } = require("./security");
const { VALID_IMAGE_TYPES } = require("./shared/utils");

const log = new Logger("WELCOME_CARD");

const CARD_WIDTH = 900;
const CARD_HEIGHT = 400;
const MAX_CARD_IMAGE_BYTES = 6 * 1024 * 1024;
const IMAGE_FETCH_TIMEOUT_MS = 5000;
const BG_CACHE_TTL_MS = 5 * 60_000;
const MAX_BG_CACHE = 20;

const BG_PRESETS = {
  obsidian: { a: "#161820", b: "#232734", glow: "rgba(88, 101, 242, 0.28)" },
  crimson: { a: "#1c1114", b: "#3b151a", glow: "rgba(255, 56, 61, 0.34)" },
  indigo: { a: "#13162b", b: "#272f66", glow: "rgba(88, 101, 242, 0.42)" },
  emerald: { a: "#0f1c17", b: "#16382b", glow: "rgba(35, 165, 90, 0.32)" },
  sunset: { a: "#24151c", b: "#4a232b", glow: "rgba(240, 177, 50, 0.28)" },
  slate: { a: "#181b20", b: "#2b303a", glow: "rgba(148, 163, 184, 0.22)" },
};

const FONT_STACKS = {
  "Plus Jakarta Sans": '"Plus Jakarta Sans", "DejaVu Sans", "Liberation Sans", "Noto Sans", "Segoe UI", sans-serif',
  "Segoe UI": '"Segoe UI", "DejaVu Sans", "Liberation Sans", "Noto Sans", sans-serif',
  "Arial Black": '"Arial Black", "DejaVu Sans", "Liberation Sans", "Noto Sans", sans-serif',
  Georgia: 'Georgia, "Liberation Serif", "DejaVu Serif", "Noto Serif", serif',
  "JetBrains Mono": '"JetBrains Mono", "DejaVu Sans Mono", "Liberation Mono", "Consolas", monospace',
};

const bgCache = new Map();
let canvasLib = undefined;
let warnedMissingCanvas = false;

function getCanvasLib() {
  if (canvasLib !== undefined) return canvasLib;
  try {
    canvasLib = require("@napi-rs/canvas");
  } catch (err) {
    canvasLib = null;
    if (!warnedMissingCanvas) {
      warnedMissingCanvas = true;
      log.warn("@napi-rs/canvas no está disponible; se omite renderizado PNG de tarjetas", {
        err: err?.message ?? String(err),
      });
    }
  }
  return canvasLib;
}

function hexToRgba(hex, alpha) {
  const clean = String(hex || "#000000").replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(clean)) return `rgba(0,0,0,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

async function fetchSafeImageBuffer(url, useCache = false) {
  const cleanUrl = String(url || "").trim();
  if (!/^https?:\/\//i.test(cleanUrl)) return null;

  if (useCache) {
    const cached = bgCache.get(cleanUrl);
    if (cached && cached.expiresAt > Date.now()) {
      bgCache.delete(cleanUrl);
      bgCache.set(cleanUrl, cached);
      return cached.buffer;
    }
    bgCache.delete(cleanUrl);
  }

  try {
    const res = await fetchPublic(cleanUrl, {}, IMAGE_FETCH_TIMEOUT_MS);
    if (!res?.ok) return null;
    const ctype = (res.headers?.get?.("content-type") || "").split(";")[0].trim().toLowerCase();
    if (ctype && !VALID_IMAGE_TYPES.some((t) => ctype.startsWith(t)) && !ctype.startsWith("image/")) {
      await res.body?.cancel?.().catch(() => {});
      return null;
    }
    const body = await readBodyLimited(res, MAX_CARD_IMAGE_BYTES);
    if (body.tooLarge || !body.buffer?.length) return null;

    if (useCache) {
      if (bgCache.size >= MAX_BG_CACHE) {
        const oldest = bgCache.keys().next().value;
        if (oldest !== undefined) bgCache.delete(oldest);
      }
      bgCache.set(cleanUrl, { buffer: body.buffer, expiresAt: Date.now() + BG_CACHE_TTL_MS });
    }
    return body.buffer;
  } catch {
    return null;
  }
}

async function loadSafeCanvasImage(lib, url, useCache = false) {
  const buf = await fetchSafeImageBuffer(url, useCache);
  if (!buf) return null;
  try {
    return await lib.loadImage(buf);
  } catch {
    return null;
  }
}

function resolveFontStack(rawFont) {
  const clean = String(rawFont || "").trim();
  if (FONT_STACKS[clean]) return FONT_STACKS[clean];
  return FONT_STACKS["Plus Jakarta Sans"];
}

function fitFontSize(ctx, text, maxWidth, weight, maxSize, minSize, fontStack) {
  let size = maxSize;
  const label = String(text || "");
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${fontStack}`;
    if (ctx.measureText(label).width <= maxWidth) return size;
    size -= 2;
  }
  ctx.font = `${weight} ${minSize}px ${fontStack}`;
  return minSize;
}

function drawClippedText(ctx, text, x, y, maxWidth, weight, maxSize, minSize, fontStack, color) {
  fitFontSize(ctx, text, maxWidth, weight, maxSize, minSize, fontStack);
  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2;
  ctx.fillText(text, x, y, maxWidth);
  ctx.restore();
}

/**
 * Genera el Buffer PNG (900x400) 1:1 de la tarjeta de bienvenida/despedida.
 * @param {object} cardCfg
 * @param {{ username?: string, avatarUrl?: string, titleText?: string, subText?: string }} data
 * @returns {Promise<Buffer|null>}
 */
async function renderWelcomeCardPng(cardCfg, data = {}) {
  if (!cardCfg || typeof cardCfg !== "object") return null;
  const lib = getCanvasLib();
  if (!lib) return null;

  const { createCanvas } = lib;
  const canvas = createCanvas(CARD_WIDTH, CARD_HEIGHT);
  const ctx = canvas.getContext("2d");

  const [bgImg, avatarImg] = await Promise.all([
    cardCfg.bgImage ? loadSafeCanvasImage(lib, cardCfg.bgImage, true) : Promise.resolve(null),
    data.avatarUrl ? loadSafeCanvasImage(lib, data.avatarUrl, false) : Promise.resolve(null),
  ]);

  // 1. Fondo (imagen > color sólido distinto al default > preset degradado)
  const preset = BG_PRESETS[cardCfg.bgPreset] || BG_PRESETS.obsidian;
  if (bgImg && bgImg.width > 0 && bgImg.height > 0) {
    const scale = Math.max(CARD_WIDTH / bgImg.width, CARD_HEIGHT / bgImg.height);
    const dw = bgImg.width * scale;
    const dh = bgImg.height * scale;
    ctx.drawImage(bgImg, (CARD_WIDTH - dw) / 2, (CARD_HEIGHT - dh) / 2, dw, dh);
  } else if (/^#[0-9a-f]{6}$/i.test(cardCfg.bgColor || "") && cardCfg.bgColor.toLowerCase() !== "#1b1e25") {
    ctx.fillStyle = cardCfg.bgColor;
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  } else {
    const grad = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
    grad.addColorStop(0, preset.a);
    grad.addColorStop(1, preset.b);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

    const rad = ctx.createRadialGradient(
      CARD_WIDTH * 0.5,
      CARD_HEIGHT * 0.42,
      20,
      CARD_WIDTH * 0.5,
      CARD_HEIGHT * 0.42,
      CARD_WIDTH * 0.55
    );
    rad.addColorStop(0, preset.glow);
    rad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  }

  // 2. Overlay
  const op = Math.max(0, Math.min(90, Number(cardCfg.overlayOpacity) || 0)) / 100;
  if (op > 0) {
    ctx.fillStyle = hexToRgba(cardCfg.overlayColor || "#000000", op);
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  }

  const layout = cardCfg.layout || "classic";
  const fontStack = resolveFontStack(cardCfg.font);
  const userUpper = String(data.username || "USER").toUpperCase();
  const title = String(data.titleText || "WELCOME");
  const sub = String(data.subText || "");

  const drawAvatar = (cx, cy, size) => {
    const r = size / 2;
    const isSq = cardCfg.avatarShape === "square";
    const corner = isSq ? 22 : r;

    ctx.save();
    ctx.beginPath();
    if (isSq && typeof ctx.roundRect === "function") ctx.roundRect(cx - r, cy - r, size, size, corner);
    else if (isSq) ctx.rect(cx - r, cy - r, size, size);
    else ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    if (avatarImg && avatarImg.width > 0) {
      ctx.drawImage(avatarImg, cx - r, cy - r, size, size);
    } else {
      ctx.fillStyle = "#5865f2";
      ctx.fillRect(cx - r, cy - r, size, size);
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 ${Math.round(size * 0.42)}px ${fontStack}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(userUpper.slice(0, 2), cx, cy + 2);
    }
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    if (isSq && typeof ctx.roundRect === "function") ctx.roundRect(cx - r, cy - r, size, size, corner);
    else if (isSq) ctx.rect(cx - r, cy - r, size, size);
    else ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = cardCfg.ringColor || "#ffffff";
    ctx.stroke();
    ctx.restore();
  };

  ctx.textBaseline = "middle";

  if (layout === "classic") {
    drawAvatar(CARD_WIDTH / 2, 134, 152);
    ctx.textAlign = "center";
    drawClippedText(
      ctx,
      title.slice(0, 34),
      CARD_WIDTH / 2,
      266,
      780,
      800,
      54,
      28,
      fontStack,
      cardCfg.titleColor || "#ffffff"
    );
    drawClippedText(
      ctx,
      userUpper.slice(0, 36),
      CARD_WIDTH / 2,
      316,
      760,
      700,
      28,
      18,
      fontStack,
      cardCfg.usernameColor || "#f3f4f6"
    );
    if (sub) {
      drawClippedText(
        ctx,
        sub.slice(0, 72),
        CARD_WIDTH / 2,
        354,
        780,
        500,
        20,
        14,
        fontStack,
        cardCfg.subtitleColor || "#b5bac1"
      );
    }
  } else if (layout === "text") {
    ctx.textAlign = "center";
    const yTitle = sub ? 148 : 172;
    const yUser = sub ? 212 : 236;
    drawClippedText(
      ctx,
      title.slice(0, 32),
      CARD_WIDTH / 2,
      yTitle,
      780,
      800,
      62,
      30,
      fontStack,
      cardCfg.titleColor || "#ffffff"
    );
    drawClippedText(
      ctx,
      userUpper.slice(0, 36),
      CARD_WIDTH / 2,
      yUser,
      760,
      700,
      32,
      20,
      fontStack,
      cardCfg.usernameColor || "#f3f4f6"
    );
    if (sub) {
      drawClippedText(
        ctx,
        sub.slice(0, 72),
        CARD_WIDTH / 2,
        266,
        780,
        500,
        22,
        15,
        fontStack,
        cardCfg.subtitleColor || "#b5bac1"
      );
    }
  } else if (layout === "left") {
    drawAvatar(168, CARD_HEIGHT / 2, 168);
    ctx.textAlign = "left";
    drawClippedText(ctx, title.slice(0, 28), 290, 154, 550, 800, 50, 26, fontStack, cardCfg.titleColor || "#ffffff");
    drawClippedText(
      ctx,
      userUpper.slice(0, 32),
      290,
      210,
      550,
      700,
      30,
      18,
      fontStack,
      cardCfg.usernameColor || "#f3f4f6"
    );
    if (sub) {
      drawClippedText(ctx, sub.slice(0, 64), 290, 256, 550, 500, 20, 14, fontStack, cardCfg.subtitleColor || "#b5bac1");
    }
  } else if (layout === "right") {
    drawAvatar(CARD_WIDTH - 168, CARD_HEIGHT / 2, 168);
    ctx.textAlign = "right";
    drawClippedText(
      ctx,
      title.slice(0, 28),
      CARD_WIDTH - 290,
      154,
      550,
      800,
      50,
      26,
      fontStack,
      cardCfg.titleColor || "#ffffff"
    );
    drawClippedText(
      ctx,
      userUpper.slice(0, 32),
      CARD_WIDTH - 290,
      210,
      550,
      700,
      30,
      18,
      fontStack,
      cardCfg.usernameColor || "#f3f4f6"
    );
    if (sub) {
      drawClippedText(
        ctx,
        sub.slice(0, 64),
        CARD_WIDTH - 290,
        256,
        550,
        500,
        20,
        14,
        fontStack,
        cardCfg.subtitleColor || "#b5bac1"
      );
    }
  }

  return canvas.toBuffer("image/png");
}

module.exports = {
  BG_PRESETS,
  CARD_WIDTH,
  CARD_HEIGHT,
  renderWelcomeCardPng,
};
