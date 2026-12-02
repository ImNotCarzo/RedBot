const crypto = require("crypto");
const { BROWSER_UA, extractFirstUrl, resolveVideoMetadata } = require("../downloader");
const { assertPublicUrl, fetchPublic } = require("../security");
const {
  DOWNLOAD_RATE_MAX,
  DOWNLOAD_RATE_WINDOW_MS,
  DOWNLOAD_TOKEN_TTL_MS,
  MAX_DOWNLOAD_RATE_ENTRIES,
  MAX_DOWNLOAD_TOKENS,
  downloadRateStore,
  downloadTokens,
  state,
} = require("./context");
const { json, readJsonBody } = require("./http");

const MAX_WEB_DOWNLOAD_BYTES = 100 * 1024 * 1024;
const MAX_CONCURRENT_STREAMS = 3;
const STREAM_TIMEOUT_MS = 90_000;

let activeStreams = 0;

function checkDownloadRate(ip) {
  const key = ip || "unknown";
  const now = Date.now();
  let entry = downloadRateStore.get(key);
  if (!entry || now - entry.start > DOWNLOAD_RATE_WINDOW_MS) {
    if (downloadRateStore.size >= MAX_DOWNLOAD_RATE_ENTRIES && !downloadRateStore.has(key)) {
      const oldest = downloadRateStore.keys().next().value;
      if (oldest !== undefined) downloadRateStore.delete(oldest);
    }
    entry = { start: now, hits: 0 };
  }
  downloadRateStore.delete(key);
  downloadRateStore.set(key, entry);
  entry.hits += 1;
  return {
    remaining: Math.max(0, DOWNLOAD_RATE_MAX - entry.hits),
    exceeded: entry.hits > DOWNLOAD_RATE_MAX,
  };
}

function sanitizeFilename(title, platform, ext = "mp4") {
  const cleanPart = (val, maxLen) =>
    String(val || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, maxLen);

  const titleSlug = cleanPart(title, 56);
  const platformSlug = cleanPart(platform, 18).toLowerCase() || "video";
  const base = titleSlug && titleSlug.length >= 3 ? titleSlug : `redbot-${platformSlug}`;
  const safeExt = ext === "mp3" ? "mp3" : "mp4";
  return `${base}.${safeExt}`;
}

function issueDownloadToken(entry) {
  const now = Date.now();
  if (downloadTokens.size >= MAX_DOWNLOAD_TOKENS) {
    for (const [key, item] of downloadTokens) {
      if (!item || !item.exp || item.exp <= now) downloadTokens.delete(key);
    }
    while (downloadTokens.size >= MAX_DOWNLOAD_TOKENS) {
      const oldest = downloadTokens.keys().next().value;
      if (oldest !== undefined) downloadTokens.delete(oldest);
      else break;
    }
  }
  const token = crypto.randomBytes(24).toString("hex");
  downloadTokens.set(token, {
    ...entry,
    exp: now + DOWNLOAD_TOKEN_TTL_MS,
  });
  return token;
}

async function handleDownloadResolve(req, res, ip) {
  const rate = checkDownloadRate(ip);
  if (rate.exceeded) {
    res.setHeader("Retry-After", "60");
    return json(
      res,
      429,
      { error: "Has realizado demasiadas búsquedas seguidas. Espera unos minutos.", retryAfter: 60 },
      { noStore: true }
    );
  }

  let body;
  try {
    body = await readJsonBody(req, 8 * 1024);
  } catch (err) {
    const status = err?.statusCode === 413 ? 413 : 400;
    return json(res, status, { error: "Solicitud inválida." }, { noStore: true });
  }

  const rawInput = String(body?.url ?? "").trim();
  const rawUrl = extractFirstUrl(rawInput);
  if (!rawUrl) {
    return json(res, 400, { error: "Pega un enlace válido (http:// o https://)." }, { noStore: true });
  }

  try {
    await assertPublicUrl(rawUrl);
  } catch {
    return json(res, 400, { error: "Ese enlace no es válido o no está permitido." }, { noStore: true });
  }

  let meta;
  try {
    meta = await resolveVideoMetadata(rawUrl);
  } catch (err) {
    state.log?.warn("Error resolviendo descarga web", { err: err?.message ?? String(err) });
    return json(
      res,
      502,
      { error: "No se pudo consultar la plataforma en este momento. Intenta de nuevo." },
      { noStore: true }
    );
  }

  if (!meta?.videoUrl) {
    return json(
      res,
      404,
      { error: "No encontramos un video público en ese enlace. Verifica que el perfil no sea privado." },
      { noStore: true }
    );
  }

  try {
    await assertPublicUrl(meta.videoUrl);
  } catch {
    return json(res, 400, { error: "El destino del video no está permitido." }, { noStore: true });
  }

  const baseHeaders = meta.headers && typeof meta.headers === "object" ? meta.headers : {};
  const baseUa = meta.userAgent || BROWSER_UA;
  const downloads = [];

  const mainToken = issueDownloadToken({
    videoUrl: meta.videoUrl,
    filename: sanitizeFilename(meta.title, meta.platform, "mp4"),
    variant: "mp4",
    userAgent: baseUa,
    headers: baseHeaders,
  });
  downloads.push({
    id: "mp4",
    label: "Descargar video (MP4)",
    labelEn: "Download video (MP4)",
    ext: "mp4",
    url: `/api/download/file?token=${mainToken}`,
  });

  if (meta.hdVideoUrl && meta.hdVideoUrl !== meta.videoUrl) {
    try {
      await assertPublicUrl(meta.hdVideoUrl);
      const hdToken = issueDownloadToken({
        videoUrl: meta.hdVideoUrl,
        filename: sanitizeFilename(`${meta.title || meta.platform}-hd`, meta.platform, "mp4"),
        variant: "hd",
        userAgent: baseUa,
        headers: baseHeaders,
      });
      downloads.push({
        id: "hd",
        label: "Descargar en HD",
        labelEn: "Download HD",
        ext: "mp4",
        url: `/api/download/file?token=${hdToken}`,
      });
    } catch {}
  }

  if (meta.audioUrl) {
    try {
      await assertPublicUrl(meta.audioUrl);
      const audioToken = issueDownloadToken({
        videoUrl: meta.audioUrl,
        filename: sanitizeFilename(meta.title, meta.platform, "mp3"),
        variant: "mp3",
        userAgent: baseUa,
        headers: baseHeaders,
      });
      downloads.push({
        id: "mp3",
        label: "Solo audio (MP3)",
        labelEn: "Audio only (MP3)",
        ext: "mp3",
        url: `/api/download/file?token=${audioToken}`,
      });
    } catch {}
  }

  const rawThumb = typeof meta.thumbnail === "string" && /^https?:\/\//i.test(meta.thumbnail) ? meta.thumbnail : null;
  const durationSec = Number.isFinite(Number(meta.durationSec)) && Number(meta.durationSec) > 0
    ? Math.round(Number(meta.durationSec))
    : null;

  return json(
    res,
    200,
    {
      platform: meta.platform || "Video",
      author: meta.author || null,
      title: meta.title || "Video",
      thumbnail: rawThumb,
      durationSec,
      sourceUrl: meta.sourceUrl || rawUrl,
      expiresIn: Math.floor(DOWNLOAD_TOKEN_TTL_MS / 1000),
      downloads,
    },
    { noStore: true }
  );
}

async function handleDownloadFile(req, res, urlObj) {
  const token = String(urlObj.searchParams.get("token") || "").trim();
  if (!/^[a-f0-9]{48}$/.test(token)) {
    return json(
      res,
      410,
      { error: "El enlace de descarga expiró. Vuelve a pegar el link." },
      { noStore: true }
    );
  }

  const entry = downloadTokens.get(token);
  if (!entry || !entry.exp || entry.exp <= Date.now()) {
    if (entry) downloadTokens.delete(token);
    return json(
      res,
      410,
      { error: "El enlace de descarga expiró. Vuelve a pegar el link." },
      { noStore: true }
    );
  }

  if (activeStreams >= MAX_CONCURRENT_STREAMS) {
    return json(
      res,
      503,
      { error: "Hay varias descargas en curso. Intenta de nuevo en unos segundos." },
      { noStore: true }
    );
  }

  activeStreams += 1;
  const abortController = new AbortController();
  const onClose = () => abortController.abort();
  req.on("close", onClose);
  res.on("close", onClose);

  const timeoutSignal = AbortSignal.timeout(STREAM_TIMEOUT_MS);
  const combinedSignal =
    typeof AbortSignal.any === "function"
      ? AbortSignal.any([abortController.signal, timeoutSignal])
      : abortController.signal;

  let reader = null;
  try {
    const upstream = await fetchPublic(
      entry.videoUrl,
      {
        headers: {
          "User-Agent": entry.userAgent || BROWSER_UA,
          Accept: "*/*",
          ...(entry.headers || {}),
        },
        signal: combinedSignal,
      },
      STREAM_TIMEOUT_MS
    );

    if (!upstream.ok) {
      await upstream.body?.cancel?.().catch(() => {});
      return json(
        res,
        502,
        { error: "La plataforma rechazó la descarga. Intenta nuevamente." },
        { noStore: true }
      );
    }

    const upstreamType = (upstream.headers.get("content-type") || "").toLowerCase();
    if (upstreamType.includes("text/html")) {
      await upstream.body?.cancel?.().catch(() => {});
      return json(
        res,
        502,
        { error: "La plataforma devolvió una página en lugar del archivo." },
        { noStore: true }
      );
    }

    const declaredLen = Number(upstream.headers.get("content-length") ?? 0);
    if (Number.isFinite(declaredLen) && declaredLen > MAX_WEB_DOWNLOAD_BYTES) {
      await upstream.body?.cancel?.().catch(() => {});
      return json(
        res,
        413,
        { error: "El archivo supera el límite máximo de 100 MB." },
        { noStore: true }
      );
    }

    const fallbackType = entry.variant === "mp3" ? "audio/mpeg" : "video/mp4";
    const resolvedType =
      upstreamType.startsWith("video/") ||
      upstreamType.startsWith("audio/") ||
      upstreamType.startsWith("application/octet-stream")
        ? upstreamType.split(";")[0]
        : fallbackType;

    const responseHeaders = {
      "Content-Type": resolvedType,
      "Content-Disposition": `attachment; filename="${entry.filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    };
    if (Number.isInteger(declaredLen) && declaredLen > 0 && declaredLen <= MAX_WEB_DOWNLOAD_BYTES) {
      responseHeaders["Content-Length"] = String(declaredLen);
    }

    if (!upstream.body?.getReader) {
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length > MAX_WEB_DOWNLOAD_BYTES) {
        return json(res, 413, { error: "El archivo supera el límite máximo de 100 MB." }, { noStore: true });
      }
      responseHeaders["Content-Length"] = String(buf.length);
      res.writeHead(200, responseHeaders);
      return res.end(buf);
    }

    res.writeHead(200, responseHeaders);
    reader = upstream.body.getReader();
    let bytesWritten = 0;

    while (true) {
      if (res.destroyed || req.destroyed || abortController.signal.aborted) {
        await reader.cancel().catch(() => {});
        break;
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || !value.length) continue;

      bytesWritten += value.length;
      if (bytesWritten > MAX_WEB_DOWNLOAD_BYTES) {
        await reader.cancel().catch(() => {});
        res.destroy();
        return;
      }

      const ok = res.write(Buffer.from(value));
      if (!ok) {
        await new Promise((resolve) => {
          const onReady = () => {
            res.off("drain", onReady);
            res.off("close", onReady);
            resolve();
          };
          res.once("drain", onReady);
          res.once("close", onReady);
        });
      }
    }

    if (!res.writableEnded && !res.destroyed) {
      res.end();
    }
  } catch (err) {
    if (reader) {
      await reader.cancel().catch(() => {});
    }
    if (!abortController.signal.aborted) {
      state.log?.warn("Error transmitiendo descarga web", { err: err?.message ?? String(err) });
    }
    if (!res.headersSent) {
      return json(
        res,
        502,
        { error: "No se pudo completar la descarga. Intenta de nuevo." },
        { noStore: true }
      );
    }
    if (!res.destroyed) res.destroy();
  } finally {
    req.off("close", onClose);
    res.off("close", onClose);
    activeStreams = Math.max(0, activeStreams - 1);
  }
}

module.exports = {
  handleDownloadResolve,
  handleDownloadFile,
};
