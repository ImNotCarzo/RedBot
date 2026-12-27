const { ComponentsV2Builder, V2Text } = require("gralonium");
const { Logger } = require("./runtime");
// Todas las peticiones del downloader pasan por validacion de host publico (anti-SSRF) y redirecciones controladas
const { assertPublicUrl, fetchPublic: fetchWithTimeout, readBodyLimited, readTextLimited } = require("./security");
const { RED } = require("./config");
const { decodeHtmlEntities } = require("./shared/utils");

const log = new Logger("DOWNLOAD");
const MAX_HTML_BYTES = 1024 * 1024;
const MAX_SSR_HTML_BYTES = 5 * 1024 * 1024;

const DISCORD_BOT_UA = "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)";
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const MOBILE_SAFARI_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1";
const ANDROID_UA = "com.google.android.youtube/20.03.32 (Linux; U; Android 14) gzip";
const DOWNLOAD_CONCURRENCY = 4;

const FB_NAV_HEADERS = {
  "User-Agent": BROWSER_UA,
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "es-ES,es;q=0.9,en-US;q=0.8,en;q=0.7",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-User": "?1",
  "Upgrade-Insecure-Requests": "1",
  "Sec-Ch-Ua": '"Chromium";v="131", "Not_A Brand";v="24"',
  "Sec-Ch-Ua-Mobile": "?0",
  "Sec-Ch-Ua-Platform": '"Windows"',
};

function safeDecodeJsonString(raw) {
  if (!raw || typeof raw !== "string") return "";
  try {
    return decodeHtmlEntities(JSON.parse(`"${raw}"`));
  } catch {
    return decodeHtmlEntities(
      raw
        .replace(/\\\//g, "/")
        .replace(/\\u0026/gi, "&")
        .replace(/\\u0025/gi, "%")
        .replace(/\\u003d/gi, "=")
    );
  }
}

function normalizeMediaUrl(raw) {
  const cleaned = safeDecodeJsonString(String(raw || "").trim()).trim();
  if (!/^https?:\/\//i.test(cleaned)) return null;
  if (/\/embed\//i.test(cleaned) || /\.html?(\?|$)/i.test(cleaned)) return null;
  return cleaned;
}

function isFacebookHost(host) {
  const h = String(host || "").toLowerCase();
  return isHost(h, "facebook.com") || isHost(h, "fb.watch") || isHost(h, "fb.com");
}

function isPinterestHost(host) {
  const h = String(host || "").toLowerCase();
  return isHost(h, "pin.it") || /^(?:[a-z0-9-]+\.)?pinterest\.[a-z.]+$/i.test(h);
}

function extractFirstUrl(text) {
  if (!text || typeof text !== "string") return null;
  const match = text.match(/https?:\/\/[^\s<>"]+/i);
  return match ? match[0] : null;
}

function isHost(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}

function extractMetaTag(html, prop) {
  const escaped = prop.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const r1 = new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=(["'])((?:(?!\\1).)+)\\1`, "i");
  const r2 = new RegExp(`<meta[^>]+content=(["'])((?:(?!\\1).)+)\\1[^>]+(?:property|name)=["']${escaped}["']`, "i");
  const m = html.match(r1) || html.match(r2);
  return m ? decodeHtmlEntities(m[2]) : null;
}

function getGuildUploadLimitBytes(guild) {
  const tier = guild?.premiumTier ?? 0;
  if (tier >= 3) return 95 * 1024 * 1024;
  if (tier === 2) return 48 * 1024 * 1024;
  return 24.5 * 1024 * 1024;
}

function extractYouTubeId(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (isHost(host, "youtu.be")) {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (isHost(host, "youtube.com") || isHost(host, "youtube-nocookie.com")) {
      const v = parsed.searchParams.get("v");
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const pathMatch = parsed.pathname.match(/\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})/);
      if (pathMatch) return pathMatch[1];
    }
  } catch {}
  return null;
}

async function fetchVisitorDataFromInnertube() {
  try {
    const res = await fetchWithTimeout(
      "https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": ANDROID_UA,
          "X-YouTube-Client-Name": "3",
          "X-YouTube-Client-Version": "20.03.32",
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: "ANDROID",
              clientVersion: "20.03.32",
              androidSdkVersion: 34,
              osName: "Android",
              osVersion: "14",
              hl: "es",
              gl: "US",
            },
          },
        }),
      },
      6000
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data?.responseContext?.visitorData || null;
  } catch {
    return null;
  }
}

async function fetchVisitorDataFromEmbed(videoId) {
  try {
    const res = await fetchWithTimeout(
      `https://www.youtube.com/embed/${videoId}`,
      { headers: { "User-Agent": BROWSER_UA } },
      8000
    );
    if (!res.ok) return null;
    const html = await readTextLimited(res, MAX_HTML_BYTES);
    const match = html.match(/"VISITOR_DATA":"([^"]+)"/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

async function extractYouTube(url) {
  const videoId = extractYouTubeId(url);
  if (!videoId) return null;

  try {
    const visitorData = (await fetchVisitorDataFromInnertube()) || (await fetchVisitorDataFromEmbed(videoId));

    if (visitorData) {
      const res = await fetchWithTimeout(
        "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": ANDROID_UA,
            "X-YouTube-Client-Name": "3",
            "X-YouTube-Client-Version": "20.03.32",
            "X-Goog-Visitor-Id": visitorData,
          },
          body: JSON.stringify({
            videoId,
            contentCheckOk: true,
            racyCheckOk: true,
            context: {
              client: {
                clientName: "ANDROID",
                clientVersion: "20.03.32",
                hl: "es",
                gl: "US",
                visitorData,
                androidSdkVersion: 34,
                osName: "Android",
                osVersion: "14",
              },
            },
          }),
        },
        10_000
      );

      if (res.ok) {
        const data = await res.json();
        if (data?.playabilityStatus?.status === "OK") {
          const formats = (data?.streamingData?.formats ?? []).filter(
            (f) => f?.url && f?.mimeType?.includes("video/mp4")
          );
          if (formats.length) {
            formats.sort((a, b) => (b.height ?? 0) - (a.height ?? 0));
            const thumbs = data?.videoDetails?.thumbnail?.thumbnails;
            const thumbUrl = Array.isArray(thumbs) && thumbs.length ? thumbs[thumbs.length - 1]?.url : null;
            const rawLen = Number(data?.videoDetails?.lengthSeconds);
            return {
              platform: "YouTube",
              author: data?.videoDetails?.author || "YouTube",
              title: data?.videoDetails?.title || "Video de YouTube",
              videoUrl: formats[0].url,
              sourceUrl: url,
              thumbnail: thumbUrl || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
              durationSec: Number.isFinite(rawLen) && rawLen > 0 ? Math.round(rawLen) : null,
              userAgent: ANDROID_UA,
            };
          }
        }
      }
    }
  } catch {}

  return extractYouTubeViaNoTube(videoId, url);
}

async function pickNoTubeServers(count = 2, exclude = new Set()) {
  const pool = [];
  for (let n = 40; n <= 76; n++) {
    const host = `https://s${n}.notube.im`;
    if (!exclude.has(host)) pool.push(host);
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const candidates = pool.slice(0, 8);
  if (!candidates.length) return ["https://s60.notube.im"];
  const ready = [];

  await new Promise((resolve) => {
    let settled = 0;
    const timer = setTimeout(resolve, 1500);
    timer.unref();
    for (const host of candidates) {
      fetchWithTimeout(
        `${host}/check-server-load.php`,
        { headers: { "User-Agent": BROWSER_UA, Origin: "https://notube.im", Referer: "https://notube.im/" } },
        1500
      )
        .then(async (res) => {
          if (!res.ok) {
            await res.body?.cancel?.().catch(() => {});
            return;
          }
          const text = (await readTextLimited(res, 64 * 1024)).trim();
          if (text === "OK" && ready.length < count) {
            ready.push(host);
            if (ready.length >= count) {
              clearTimeout(timer);
              resolve();
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          settled++;
          if (settled >= candidates.length) {
            clearTimeout(timer);
            resolve();
          }
        });
    }
  });

  for (const host of candidates) {
    if (ready.length >= count) break;
    if (!ready.includes(host)) ready.push(host);
  }
  return ready.length ? ready.slice(0, count) : ["https://s60.notube.im"];
}

const NOTUBE_POST_HEADERS = {
  "Content-Type": "application/x-www-form-urlencoded",
  "User-Agent": BROWSER_UA,
  Origin: "https://notube.im",
  Referer: "https://notube.im/",
};

async function runNoTubeHost(host, watchUrl, originalUrl, videoId = null) {
  const r1 = await fetchWithTimeout(
    `${host}/recover_weight.php`,
    {
      method: "POST",
      headers: NOTUBE_POST_HEADERS,
      body: new URLSearchParams({
        url: watchUrl,
        format: "mp4",
        lang: "es",
        subscribed: "false",
      }).toString(),
    },
    15_000
  );
  if (!r1.ok) {
    await r1.body?.cancel?.().catch(() => {});
    throw new Error(`weight HTTP ${r1.status}`);
  }
  const weightData = await r1.json();
  if (!weightData?.token || !weightData?.name_mp4) {
    throw new Error("missing token/name_mp4");
  }

  const r2 = await fetchWithTimeout(
    `${host}/recover_file.php`,
    {
      method: "POST",
      headers: NOTUBE_POST_HEADERS,
      body: new URLSearchParams({
        url: watchUrl,
        format: "mp4",
        name_mp4: weightData.name_mp4,
        lang: "es",
        token: weightData.token,
        subscribed: "false",
        playlist: "false",
        adblock: "false",
      }).toString(),
    },
    25_000
  );
  if (!r2.ok) {
    await r2.body?.cancel?.().catch(() => {});
    throw new Error(`file HTTP ${r2.status}`);
  }

  let finalToken = weightData.token;
  try {
    const rfJson = await r2.json();
    if (rfJson?.token) finalToken = rfJson.token;
  } catch {}

  const convRes = await fetchWithTimeout(
    `${host}/conversion.php`,
    {
      method: "POST",
      headers: NOTUBE_POST_HEADERS,
      body: new URLSearchParams({ token: finalToken }).toString(),
    },
    12_000
  ).catch(() => null);
  await convRes?.body?.cancel?.().catch(() => {});

  const pageRes = await fetchWithTimeout(
    `https://notube.im/es/download?token=${encodeURIComponent(finalToken)}`,
    { headers: { "User-Agent": BROWSER_UA, Referer: "https://notube.im/" } },
    8_000
  );
  if (!pageRes.ok) {
    await pageRes.body?.cancel?.().catch(() => {});
    throw new Error(`download page HTTP ${pageRes.status}`);
  }
  const pageHtml = await readTextLimited(pageRes, MAX_HTML_BYTES);
  const dlMatch = pageHtml.match(/href="(https:\/\/[^"]+download\.php\?[^"]+)"/i);
  if (!dlMatch?.[1]) throw new Error("missing download.php link");

  let decodedTitle = "Video de YouTube";
  if (weightData.titre_mp4) {
    const rawTitle = weightData.titre_mp4.replace(/\+/g, " ");
    try {
      decodedTitle = decodeURIComponent(rawTitle);
    } catch {
      decodedTitle = rawTitle;
    }
  }

  return {
    platform: "YouTube",
    author: "YouTube",
    title: decodedTitle,
    videoUrl: dlMatch[1],
    sourceUrl: originalUrl,
    thumbnail: videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null,
    userAgent: BROWSER_UA,
    headers: { Referer: "https://notube.im/" },
  };
}

async function extractYouTubeViaNoTube(videoId, url) {
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const tried = new Set();

  for (let round = 0; round < 2; round++) {
    const hosts = await pickNoTubeServers(2, tried);
    hosts.forEach((h) => tried.add(h));
    try {
      return await Promise.any(hosts.map((host) => runNoTubeHost(host, watchUrl, url, videoId)));
    } catch {}
  }

  log.error("[download:yt] todos los métodos fallaron", { videoId });
  return null;
}

async function extractTikTok(url) {
  try {
    const apiUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(url)}`;
    const res = await fetchWithTimeout(apiUrl, { headers: { "User-Agent": BROWSER_UA } }, 10_000);
    if (res.ok) {
      const json = await res.json();
      const d = json?.data;
      const videoUrl = d?.play || d?.wmplay || d?.hdplay;
      if (json?.code === 0 && videoUrl) {
        const authorName = d.author?.nickname || d.author?.unique_id || "TikTok";
        const handle = d.author?.unique_id ? `@${d.author.unique_id}` : "";
        const rawDur = Number(d.duration);
        return {
          platform: "TikTok",
          author: handle ? `${authorName} (${handle})` : authorName,
          title: d.title?.trim() || "Video de TikTok",
          videoUrl,
          hdVideoUrl: d?.hdplay && d.hdplay !== videoUrl ? d.hdplay : null,
          audioUrl: d?.music || null,
          thumbnail: d?.cover || d?.origin_cover || null,
          durationSec: Number.isFinite(rawDur) && rawDur > 0 ? Math.round(rawDur) : null,
          sourceUrl: url,
        };
      }
    }
  } catch {}

  return extractOpenGraphVideo(url.replace(/tiktok\.com/i, "tnktok.com"), "TikTok", url);
}

async function extractTwitter(url) {
  const idMatch = url.match(/(?:status|statuses)\/(\d+)/i);
  if (!idMatch) return null;
  const tweetId = idMatch[1];

  try {
    const res = await fetchWithTimeout(
      `https://api.vxtwitter.com/Twitter/status/${tweetId}`,
      { headers: { "User-Agent": BROWSER_UA, Accept: "application/json" } },
      8000
    );
    if (res.ok) {
      const data = await res.json();
      const media = (data?.media_extended ?? []).find((m) => m.type === "video" || m.type === "gif");
      if (media?.url) {
        const author = data.user_name
          ? `${data.user_name} (@${data.user_screen_name})`
          : `@${data.user_screen_name || "X"}`;
        const rawDur = Number(media.duration_millis);
        return {
          platform: "X (Twitter)",
          author,
          title: data.text?.trim() || "Video de X",
          videoUrl: media.url,
          thumbnail: media.thumbnail_url || null,
          durationSec: Number.isFinite(rawDur) && rawDur > 0 ? Math.round(rawDur / 1000) : null,
          sourceUrl: url,
        };
      }
    }
  } catch {}

  try {
    const res = await fetchWithTimeout(
      `https://api.fxtwitter.com/status/${tweetId}`,
      { headers: { "User-Agent": BROWSER_UA, Accept: "application/json" } },
      8000
    );
    if (res.ok) {
      const data = await res.json();
      const tweet = data?.tweet;
      const video = tweet?.media?.videos?.[0];
      if (video?.url) {
        const author = tweet.author?.name
          ? `${tweet.author.name} (@${tweet.author.screen_name})`
          : `@${tweet.author?.screen_name || "X"}`;
        const rawDur = Number(video.duration);
        return {
          platform: "X (Twitter)",
          author,
          title: tweet.text?.trim() || "Video de X",
          videoUrl: video.url,
          thumbnail: video.thumbnail_url || null,
          durationSec: Number.isFinite(rawDur) && rawDur > 0 ? Math.round(rawDur) : null,
          sourceUrl: url,
        };
      }
    }
  } catch {}

  return null;
}

async function extractInstagram(url) {
  let targetUrl = url;
  if (/instagram\.com\/share\//i.test(url)) {
    try {
      const redir = await fetchWithTimeout(url, { headers: { "User-Agent": DISCORD_BOT_UA } }, 6000);
      await redir?.body?.cancel?.().catch(() => {});
      if (redir?.url) targetUrl = redir.url;
    } catch {}
  }

  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return null;
  }
  for (const fixHost of ["instagramez.com", "kkinstagram.com"]) {
    const fixUrl = `https://${fixHost}${parsed.pathname}${parsed.search}`;
    const info = await extractOpenGraphVideo(fixUrl, "Instagram", url);
    if (info?.videoUrl) return info;
  }

  const codeMatch = parsed.pathname.match(/\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i);
  if (codeMatch) {
    try {
      const embedUrl = `https://www.instagram.com/p/${codeMatch[1]}/embed/captioned/`;
      const res = await fetchWithTimeout(embedUrl, { headers: { "User-Agent": BROWSER_UA } }, 8000);
      if (res.ok) {
        const html = await readTextLimited(res, MAX_HTML_BYTES);
        const vMatch = html.match(/"video_url"\s*:\s*"([^"]+)"/);
        if (vMatch?.[1]) {
          const cleanVideoUrl = JSON.parse(`"${vMatch[1]}"`);
          await assertPublicUrl(cleanVideoUrl);
          return {
            platform: "Instagram",
            author: "Instagram",
            title: "Reel / Video de Instagram",
            videoUrl: cleanVideoUrl,
            sourceUrl: url,
          };
        }
      } else {
        await res.body?.cancel?.().catch(() => {});
      }
    } catch {}
  }

  return null;
}

async function extractReddit(url) {
  let targetUrl = url;
  if (/redd\.it\//i.test(url) || /\/s\/[A-Za-z0-9]+/i.test(url)) {
    try {
      const redir = await fetchWithTimeout(url, { headers: { "User-Agent": DISCORD_BOT_UA } }, 6000);
      await redir?.body?.cancel?.().catch(() => {});
      if (redir?.url) targetUrl = redir.url;
    } catch {}
  }

  try {
    const parsed = new URL(targetUrl);
    const rxUrl = `https://rxddit.com${parsed.pathname}`;
    const info = await extractOpenGraphVideo(rxUrl, "Reddit", url);
    if (info?.videoUrl) return info;
  } catch {}

  return null;
}

function extractFacebookVideoId(rawUrl, html = "") {
  try {
    const parsed = new URL(rawUrl);
    const vParam = parsed.searchParams.get("v");
    if (vParam && /^\d+$/.test(vParam)) return vParam;
    const pMatch =
      parsed.pathname.match(/\/(?:reel|watch|shorts)\/(\d+)/i) || parsed.pathname.match(/\/videos\/(?:[^/]+\/)?(\d+)/i);
    if (pMatch?.[1]) return pMatch[1];
  } catch {}

  if (html && typeof html === "string") {
    const htmlMatch =
      html.match(/"video_id"\s*:\s*"(\d+)"/i) ||
      html.match(/"media_id"\s*:\s*"(\d+)"/i) ||
      html.match(/facebook\.com(?:\\\/|\/)reel(?:\\\/|\/)(\d+)/i);
    if (htmlMatch?.[1]) return htmlMatch[1];
  }
  return null;
}

const FB_HD_REGEXES = ["browser_native_hd_url", "playable_url_quality_hd", "hd_src_no_ratelimit", "hd_src"].flatMap(
  (key) => [
    new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)+)"`, "g"),
    new RegExp(`&quot;${key}&quot;\\s*:\\s*&quot;((?:(?!&quot;).)+)&quot;`, "g"),
  ]
);
const FB_SD_REGEXES = ["browser_native_sd_url", "playable_url", "sd_src_no_ratelimit", "sd_src"].flatMap((key) => [
  new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)+)"`, "g"),
  new RegExp(`&quot;${key}&quot;\\s*:\\s*&quot;((?:(?!&quot;).)+)&quot;`, "g"),
]);

function parseFacebookHtml(html, originalUrl) {
  if (!html || typeof html !== "string") return null;

  const hdCandidates = [];
  const sdCandidates = [];

  const pushMatches = (regex, targetList, groupIdx = 1) => {
    regex.lastIndex = 0;
    for (const m of html.matchAll(regex)) {
      const normalized = normalizeMediaUrl(m[groupIdx]);
      if (normalized && !targetList.includes(normalized)) {
        targetList.push(normalized);
      }
    }
  };

  for (const re of FB_HD_REGEXES) pushMatches(re, hdCandidates);
  for (const m of html.matchAll(
    /"progressive_url"\s*:\s*"((?:[^"\\]|\\.)+)"[^}]{0,220}?"metadata"\s*:\s*\{[^}]*?"quality"\s*:\s*"([^"]+)"/g
  )) {
    const normalized = normalizeMediaUrl(m[1]);
    if (!normalized) continue;
    if (/hd/i.test(m[2])) {
      if (!hdCandidates.includes(normalized)) hdCandidates.push(normalized);
    } else if (!sdCandidates.includes(normalized)) {
      sdCandidates.push(normalized);
    }
  }

  for (const re of FB_SD_REGEXES) pushMatches(re, sdCandidates);
  pushMatches(/"progressive_url"\s*:\s*"((?:[^"\\]|\\.)+)"/g, sdCandidates);
  pushMatches(
    /data-store=["'][^"']*?(?:"src"|&quot;src&quot;)\s*(?::|&quot;:&quot;)\s*["']?([^"'&]*fbcdn\.net[^"'&]+)/gi,
    sdCandidates
  );

  const ogVideo = extractMetaTag(html, "og:video:secure_url") || extractMetaTag(html, "og:video");
  if (ogVideo) {
    const normOg = normalizeMediaUrl(ogVideo);
    if (normOg && (/fbcdn\.net/i.test(normOg) || /\.(mp4|mov|webm)(\?|$)/i.test(normOg))) {
      if (!sdCandidates.includes(normOg)) sdCandidates.push(normOg);
    }
  }

  const hdUrl = hdCandidates[0] || null;
  const sdUrl = sdCandidates[0] || null;
  const videoUrl = sdUrl || hdUrl;
  if (!videoUrl) return null;

  const titleMatch =
    html.match(/"title"\s*:\s*\{\s*"text"\s*:\s*"((?:[^"\\]|\\.)+)"/) ||
    html.match(/"message"\s*:\s*\{\s*"text"\s*:\s*"((?:[^"\\]|\\.)+)"/);
  const rawTitle =
    extractMetaTag(html, "og:title") ||
    extractMetaTag(html, "og:description") ||
    (titleMatch ? safeDecodeJsonString(titleMatch[1]) : "") ||
    "Video / Reel de Facebook";
  const cleanTitle = rawTitle.replace(/\s*[|-]\s*Facebook\s*$/i, "").trim() || "Video / Reel de Facebook";

  const ownerMatch =
    html.match(/"owning_profile"\s*:\s*\{[^}]*?"name"\s*:\s*"((?:[^"\\]|\\.)+)"/) ||
    html.match(/"owner"\s*:\s*\{[^}]*?"name"\s*:\s*"((?:[^"\\]|\\.)+)"/);
  const author = ownerMatch ? safeDecodeJsonString(ownerMatch[1]) : "Facebook";

  const thumbMatch = html.match(
    /"preferred_thumbnail"\s*:\s*\{[^}]*?"image"\s*:\s*\{[^}]*?"uri"\s*:\s*"((?:[^"\\]|\\.)+)"/
  );
  const thumbnail =
    (thumbMatch ? normalizeMediaUrl(thumbMatch[1]) : null) ||
    normalizeMediaUrl(extractMetaTag(html, "og:image")) ||
    null;

  const durMsMatch = html.match(/"playable_duration_in_ms"\s*:\s*(\d+)/);
  const durSecMatch = html.match(/"length_in_second"\s*:\s*(\d+)/);
  const durationSec = durMsMatch
    ? Math.max(1, Math.round(Number(durMsMatch[1]) / 1000))
    : durSecMatch
      ? Math.max(1, Math.round(Number(durSecMatch[1])))
      : null;

  return {
    platform: "Facebook",
    author,
    title: cleanTitle.slice(0, 300),
    videoUrl,
    hdVideoUrl: hdUrl && hdUrl !== videoUrl ? hdUrl : null,
    thumbnail,
    durationSec: Number.isFinite(durationSec) && durationSec > 0 ? durationSec : null,
    sourceUrl: originalUrl,
    userAgent: BROWSER_UA,
    headers: { Referer: "https://www.facebook.com/" },
  };
}

async function fetchFacebookCandidate(targetUrl, headers, originalUrl) {
  try {
    const res = await fetchWithTimeout(targetUrl, { headers }, 10_000);
    if (!res.ok) {
      await res.body?.cancel?.().catch(() => {});
      return { meta: null, finalUrl: res?.url || targetUrl, html: "" };
    }
    const finalUrl = res.url || targetUrl;
    const html = await readTextLimited(res, MAX_SSR_HTML_BYTES);
    const meta = parseFacebookHtml(html, originalUrl);
    return { meta, finalUrl, html };
  } catch {
    return { meta: null, finalUrl: targetUrl, html: "" };
  }
}

async function extractFacebookViaFallbackApi(canonicalUrl, originalUrl) {
  try {
    const res = await fetchWithTimeout(
      "https://v3.fdownloader.net/api/ajaxSearch",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": BROWSER_UA,
          Origin: "https://fdownloader.net",
          Referer: "https://fdownloader.net/",
        },
        body: new URLSearchParams({ q: canonicalUrl, lang: "es" }).toString(),
      },
      10_000
    );
    if (!res.ok) {
      await res.body?.cancel?.().catch(() => {});
      return null;
    }
    const payload = await res.json().catch(() => null);
    const bodyHtml = typeof payload?.data === "string" ? payload.data : "";
    if (!bodyHtml) return null;

    let hdUrl = null;
    let sdUrl = null;
    const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    for (const row of bodyHtml.matchAll(rowRegex)) {
      const rowHtml = row[1];
      const hrefMatch = rowHtml.match(/href="(https:\/\/[^"]+)"/i);
      if (!hrefMatch?.[1]) continue;
      const href = normalizeMediaUrl(hrefMatch[1]);
      if (!href) continue;
      if (/720p|1080p|\bHD\b/i.test(rowHtml) && !hdUrl) {
        hdUrl = href;
      } else if (/360p|480p|\bSD\b|fbcdn\.net|\.mp4/i.test(rowHtml) && !sdUrl) {
        sdUrl = href;
      }
    }

    if (!hdUrl && !sdUrl) {
      for (const m of bodyHtml.matchAll(/href="(https:\/\/[^"]+)"/gi)) {
        const href = normalizeMediaUrl(m[1]);
        if (href && (/fbcdn\.net/i.test(href) || /\.mp4/i.test(href) || /dl\.php|download/i.test(href))) {
          sdUrl = href;
          break;
        }
      }
    }

    const videoUrl = sdUrl || hdUrl;
    if (!videoUrl) return null;
    await assertPublicUrl(videoUrl);
    if (hdUrl && hdUrl !== videoUrl) {
      await assertPublicUrl(hdUrl).catch(() => {
        hdUrl = null;
      });
    }

    const thumbMatch = bodyHtml.match(/<img[^>]+src="(https:\/\/[^"]+)"/i);
    return {
      platform: "Facebook",
      author: "Facebook",
      title: "Video / Reel de Facebook",
      videoUrl,
      hdVideoUrl: hdUrl && hdUrl !== videoUrl ? hdUrl : null,
      thumbnail: thumbMatch?.[1] ? normalizeMediaUrl(thumbMatch[1]) : null,
      sourceUrl: originalUrl,
      userAgent: BROWSER_UA,
      headers: { Referer: "https://www.facebook.com/" },
    };
  } catch {
    return null;
  }
}

async function extractFacebook(url) {
  let primaryUrl = url;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (/^(?:m|mbasic|web|touch)\.facebook\.com$/i.test(host)) {
      parsed.hostname = "www.facebook.com";
      primaryUrl = parsed.toString();
    }
  } catch {}

  const tried = new Set();
  const attempt = async (targetUrl, headers = FB_NAV_HEADERS) => {
    if (!targetUrl || tried.has(targetUrl)) return { meta: null, finalUrl: targetUrl, html: "" };
    tried.add(targetUrl);
    const out = await fetchFacebookCandidate(targetUrl, headers, url);
    if (out.meta?.videoUrl) {
      try {
        await assertPublicUrl(out.meta.videoUrl);
        if (out.meta.hdVideoUrl) {
          await assertPublicUrl(out.meta.hdVideoUrl).catch(() => {
            out.meta.hdVideoUrl = null;
          });
        }
        return out;
      } catch {
        out.meta = null;
      }
    }
    return out;
  };

  // Nivel 1: URL normalizada con cabeceras de navegación Chrome desktop
  const t1 = await attempt(primaryUrl, FB_NAV_HEADERS);
  if (t1.meta) return t1.meta;

  const finalUrl = t1.finalUrl || primaryUrl;
  const videoId = extractFacebookVideoId(finalUrl, t1.html) || extractFacebookVideoId(url);
  const canonicalHref = videoId ? `https://www.facebook.com/reel/${videoId}` : finalUrl;

  // Nivel 2: Variantes canónicas /reel/ID y /watch/?v=ID
  if (videoId) {
    for (const variant of [
      `https://www.facebook.com/reel/${videoId}`,
      `https://www.facebook.com/watch/?v=${videoId}`,
    ]) {
      const r = await attempt(variant, FB_NAV_HEADERS);
      if (r.meta) return r.meta;
    }
  }

  // Nivel 3: Embed público /plugins/video.php
  const embedUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(canonicalHref)}&show_text=0`;
  const t3 = await attempt(embedUrl, { ...FB_NAV_HEADERS, Referer: "https://www.facebook.com/" });
  if (t3.meta) return t3.meta;

  // Nivel 4: Versión móvil m.facebook.com con UA de Safari iOS
  let mobileUrl = null;
  if (videoId) {
    mobileUrl = `https://m.facebook.com/reel/${videoId}`;
  } else {
    try {
      const mp = new URL(canonicalHref);
      if (isHost(mp.hostname.toLowerCase(), "facebook.com")) {
        mp.hostname = "m.facebook.com";
        mobileUrl = mp.toString();
      }
    } catch {}
  }
  if (mobileUrl) {
    const t4 = await attempt(mobileUrl, {
      "User-Agent": MOBILE_SAFARI_UA,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
    });
    if (t4.meta) return t4.meta;
  }

  // Nivel 5: API pública de respaldo para sorteos de login wall en IP de datacenter
  const apiRes = await extractFacebookViaFallbackApi(canonicalHref, url);
  if (apiRes?.videoUrl) return apiRes;

  // Nivel 6: OpenGraph clásico con Bot UA
  return extractOpenGraphVideo(canonicalHref, "Facebook", url);
}

const PIN_QUALITY_PRIORITY = ["V_1080P", "V_720P", "V_EXP7", "V_EXP6", "V_EXP5", "V_480P", "V_360P"];

function collectPinterestData(node, ctx, depth = 0) {
  if (!node || typeof node !== "object" || depth > 24) return;
  if (Array.isArray(node)) {
    for (const item of node) collectPinterestData(item, ctx, depth + 1);
    return;
  }

  if (node.video_list && typeof node.video_list === "object") {
    for (const [key, entry] of Object.entries(node.video_list)) {
      if (!entry || typeof entry !== "object") continue;
      const mediaUrl = normalizeMediaUrl(entry.url);
      if (!mediaUrl) continue;
      if (/\.mp4(\?|$)/i.test(mediaUrl)) {
        const prioIdx = PIN_QUALITY_PRIORITY.indexOf(key.toUpperCase());
        const score =
          (prioIdx >= 0 ? (PIN_QUALITY_PRIORITY.length - prioIdx) * 10_000 : 0) +
          (Number(entry.height) || 0) * 10 +
          (Number(entry.width) || 0);
        ctx.mp4Candidates.push({
          url: mediaUrl,
          score,
          thumbnail: normalizeMediaUrl(entry.thumbnail),
          duration: Number(entry.duration) || null,
        });
      } else if (/\.m3u8(\?|$)/i.test(mediaUrl)) {
        if (!ctx.hlsUrls.includes(mediaUrl)) ctx.hlsUrls.push(mediaUrl);
      }
    }
  }

  if (typeof node.contentUrl === "string" && /\.mp4(\?|$)/i.test(node.contentUrl)) {
    const mediaUrl = normalizeMediaUrl(node.contentUrl);
    if (mediaUrl) {
      ctx.mp4Candidates.push({ url: mediaUrl, score: 5000, thumbnail: null, duration: null });
    }
  }

  if (
    !ctx.title &&
    (typeof node.grid_title === "string" || typeof node.title === "string" || typeof node.name === "string")
  ) {
    const cand = String(node.grid_title || node.title || node.name || "").trim();
    if (cand && cand.length >= 2) ctx.title = cand;
  }
  if (!ctx.author && node.pinner && typeof node.pinner === "object") {
    ctx.author = node.pinner.full_name || (node.pinner.username ? `@${node.pinner.username}` : null);
  }
  if (!ctx.author && node.author && typeof node.author === "object" && typeof node.author.name === "string") {
    ctx.author = node.author.name;
  }
  if (!ctx.thumbnail && node.images?.orig?.url) {
    ctx.thumbnail = normalizeMediaUrl(node.images.orig.url);
  }

  for (const val of Object.values(node)) {
    if (val && typeof val === "object") collectPinterestData(val, ctx, depth + 1);
  }
}

function parsePinterestHtml(html, originalUrl) {
  if (!html || typeof html !== "string") return { meta: null, hlsUrls: [] };

  const ctx = {
    mp4Candidates: [],
    hlsUrls: [],
    title: null,
    author: null,
    thumbnail: null,
    durationSec: null,
  };

  const scriptPatterns = [
    /<script[^>]+id=["'](?:__PWS_DATA__|__PWS_INITIAL_PROPS__)["'][^>]*>([\s\S]*?)<\/script>/gi,
    /<script[^>]+data-relay-response=["']true["'][^>]*>([\s\S]*?)<\/script>/gi,
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  ];

  for (const pat of scriptPatterns) {
    for (const match of html.matchAll(pat)) {
      const rawJson = (match[1] || "").trim();
      if (!rawJson) continue;
      try {
        collectPinterestData(JSON.parse(rawJson), ctx, 0);
      } catch {}
    }
  }

  // Fallback regex directo sobre v*.pinimg.com/*.mp4 dentro del HTML SSR
  for (const m of html.matchAll(
    /https?:(?:\\\/\\\/|\/\/)[a-z0-9-]+\.pinimg\.com(?:\\\/|\/)videos[^\s"'<>]+?\.mp4(?:\?[^\s"'<>]*)?/gi
  )) {
    const mediaUrl = normalizeMediaUrl(m[0]);
    if (!mediaUrl) continue;
    let score = 2000;
    if (/\/1080p\//i.test(mediaUrl)) score = 75_000;
    else if (/\/720p\//i.test(mediaUrl)) score = 65_000;
    else if (/\/exp[0-9]*\//i.test(mediaUrl) || /mc\/exp/i.test(mediaUrl)) score = 45_000;
    else if (/\/480p\//i.test(mediaUrl)) score = 25_000;
    else if (/\/360p\//i.test(mediaUrl)) score = 15_000;
    ctx.mp4Candidates.push({ url: mediaUrl, score, thumbnail: null, duration: null });
  }

  for (const m of html.matchAll(
    /https?:(?:\\\/\\\/|\/\/)[a-z0-9-]+\.pinimg\.com(?:\\\/|\/)videos[^\s"'<>]+?\.m3u8(?:\?[^\s"'<>]*)?/gi
  )) {
    const hlsUrl = normalizeMediaUrl(m[0]);
    if (hlsUrl && !ctx.hlsUrls.includes(hlsUrl)) ctx.hlsUrls.push(hlsUrl);
  }

  const dedupMap = new Map();
  for (const cand of ctx.mp4Candidates) {
    const prev = dedupMap.get(cand.url);
    if (!prev || cand.score > prev.score) dedupMap.set(cand.url, cand);
  }
  const ranked = [...dedupMap.values()].sort((a, b) => b.score - a.score);

  const rawTitle =
    ctx.title ||
    extractMetaTag(html, "og:title") ||
    extractMetaTag(html, "twitter:title") ||
    extractMetaTag(html, "og:description") ||
    "Video de Pinterest";
  const cleanTitle = rawTitle.replace(/\s*[|-]\s*Pinterest\s*$/i, "").trim() || "Video de Pinterest";

  const bestThumb =
    ctx.thumbnail ||
    ranked.find((x) => x.thumbnail)?.thumbnail ||
    normalizeMediaUrl(extractMetaTag(html, "og:image")) ||
    null;

  const rawDur = ranked.find((x) => Number.isFinite(x.duration) && x.duration > 0)?.duration;
  const durationSec = rawDur ? Math.max(1, Math.round(rawDur > 1000 ? rawDur / 1000 : rawDur)) : null;

  if (!ranked.length) {
    return {
      meta: null,
      hlsUrls: ctx.hlsUrls,
      fallbackInfo: {
        author: ctx.author || "Pinterest",
        title: cleanTitle.slice(0, 300),
        thumbnail: bestThumb,
        durationSec,
      },
    };
  }

  const primary = ranked[0].url;
  const second = ranked.length > 1 && ranked[1].url !== primary ? ranked[1].url : null;

  return {
    meta: {
      platform: "Pinterest",
      author: ctx.author || "Pinterest",
      title: cleanTitle.slice(0, 300),
      videoUrl: second || primary,
      hdVideoUrl: second ? primary : null,
      thumbnail: bestThumb,
      durationSec,
      sourceUrl: originalUrl,
      userAgent: BROWSER_UA,
      headers: { Referer: "https://www.pinterest.com/" },
    },
    hlsUrls: ctx.hlsUrls,
  };
}

async function resolvePinterestHlsToMp4(hlsUrls) {
  const mp4Candidates = [];
  for (const hlsUrl of hlsUrls) {
    if (!hlsUrl) continue;
    const c1 = hlsUrl.replace(/\/hls\//i, "/720p/").replace(/\.m3u8(\?.*)?$/i, ".mp4");
    const c2 = hlsUrl.replace(/\/iht\/hls\//i, "/mc/720p/").replace(/\.m3u8(\?.*)?$/i, ".mp4");
    for (const c of [c1, c2]) {
      if (c !== hlsUrl && /^https?:\/\//i.test(c) && !mp4Candidates.includes(c)) {
        mp4Candidates.push(c);
      }
    }
  }

  for (const candidateUrl of mp4Candidates) {
    try {
      await assertPublicUrl(candidateUrl);
      const headRes = await fetchWithTimeout(
        candidateUrl,
        {
          method: "HEAD",
          headers: { "User-Agent": BROWSER_UA, Referer: "https://www.pinterest.com/" },
        },
        4000
      );
      await headRes.body?.cancel?.().catch(() => {});
      const ctype = (headRes.headers.get("content-type") || "").toLowerCase();
      if (headRes.ok && (ctype.startsWith("video/") || ctype.includes("octet-stream"))) {
        return candidateUrl;
      }
    } catch {}
  }
  return null;
}

async function extractPinterest(url) {
  const pinHeaders = {
    "User-Agent": BROWSER_UA,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "es-ES,es;q=0.9,en-US;q=0.8,en;q=0.7",
  };

  let finalUrl = url;
  let parsedOut = { meta: null, hlsUrls: [], fallbackInfo: null };

  const loadPinPage = async (targetUrl) => {
    try {
      const res = await fetchWithTimeout(targetUrl, { headers: pinHeaders }, 10_000);
      if (!res.ok) {
        await res.body?.cancel?.().catch(() => {});
        return null;
      }
      finalUrl = res.url || targetUrl;
      const html = await readTextLimited(res, MAX_SSR_HTML_BYTES);
      return parsePinterestHtml(html, url);
    } catch {
      return null;
    }
  };

  const first = await loadPinPage(url);
  if (first) parsedOut = first;

  if (parsedOut.meta?.videoUrl) {
    try {
      await assertPublicUrl(parsedOut.meta.videoUrl);
      if (parsedOut.meta.hdVideoUrl) {
        await assertPublicUrl(parsedOut.meta.hdVideoUrl).catch(() => {
          parsedOut.meta.hdVideoUrl = null;
        });
      }
      return parsedOut.meta;
    } catch {
      parsedOut.meta = null;
    }
  }

  // Reintentar sobre www.pinterest.com/pin/<id>/ si vino de subdominio localizado (ej. es.pinterest.com)
  try {
    const fp = new URL(finalUrl);
    const pinIdMatch = fp.pathname.match(/\/pin\/(\d+)/i);
    if (pinIdMatch?.[1] && fp.hostname.toLowerCase() !== "www.pinterest.com") {
      const canonical = `https://www.pinterest.com/pin/${pinIdMatch[1]}/`;
      const second = await loadPinPage(canonical);
      if (second) {
        if (second.meta?.videoUrl) {
          await assertPublicUrl(second.meta.videoUrl);
          if (second.meta.hdVideoUrl) {
            await assertPublicUrl(second.meta.hdVideoUrl).catch(() => {
              second.meta.hdVideoUrl = null;
            });
          }
          return second.meta;
        }
        if (second.hlsUrls?.length) parsedOut.hlsUrls.push(...second.hlsUrls);
        if (!parsedOut.fallbackInfo && second.fallbackInfo) parsedOut.fallbackInfo = second.fallbackInfo;
      }
    }
  } catch {}

  if (parsedOut.hlsUrls?.length) {
    const hlsMp4 = await resolvePinterestHlsToMp4(parsedOut.hlsUrls);
    if (hlsMp4) {
      return {
        platform: "Pinterest",
        author: parsedOut.fallbackInfo?.author || "Pinterest",
        title: parsedOut.fallbackInfo?.title || "Video de Pinterest",
        videoUrl: hlsMp4,
        thumbnail: parsedOut.fallbackInfo?.thumbnail || null,
        durationSec: parsedOut.fallbackInfo?.durationSec || null,
        sourceUrl: url,
        userAgent: BROWSER_UA,
        headers: { Referer: "https://www.pinterest.com/" },
      };
    }
  }

  return extractOpenGraphVideo(finalUrl, "Pinterest", url);
}

async function extractOpenGraphVideo(fetchUrl, platformLabel = "Web", originalUrl = fetchUrl) {
  try {
    const res = await fetchWithTimeout(
      fetchUrl,
      { headers: { "User-Agent": DISCORD_BOT_UA, Accept: "text/html,application/xhtml+xml" } },
      8000
    );
    if (!res.ok) {
      await res.body?.cancel?.().catch(() => {});
      return null;
    }

    const ctype = (res.headers.get("content-type") || "").toLowerCase();
    if (ctype.startsWith("video/")) {
      const finalVideoUrl = res.url || fetchUrl;
      await res.body?.cancel?.().catch(() => {});
      return {
        platform: platformLabel,
        author: null,
        title: "Video",
        videoUrl: finalVideoUrl,
        sourceUrl: originalUrl,
      };
    }

    const html = await readTextLimited(res, MAX_HTML_BYTES);
    const videoType = extractMetaTag(html, "og:video:type");
    if (videoType && /text\/html|application\/x-shockwave-flash/i.test(videoType)) {
      return null;
    }

    const videoUrl =
      extractMetaTag(html, "og:video:secure_url") ||
      extractMetaTag(html, "og:video") ||
      extractMetaTag(html, "og:video:url") ||
      extractMetaTag(html, "twitter:player:stream");

    if (!videoUrl || !/^https?:\/\//i.test(videoUrl)) return null;
    if (/\/embed\//i.test(videoUrl) || /\.html?(\?|$)/i.test(videoUrl)) return null;

    const title =
      extractMetaTag(html, "og:description") ||
      extractMetaTag(html, "og:title") ||
      extractMetaTag(html, "twitter:title") ||
      `Video de ${platformLabel}`;
    const author = extractMetaTag(html, "og:site_name") || null;
    const thumbnail = extractMetaTag(html, "og:image") || extractMetaTag(html, "twitter:image") || null;

    return {
      platform: platformLabel,
      author,
      title: title.slice(0, 300),
      videoUrl,
      thumbnail,
      sourceUrl: originalUrl,
    };
  } catch {
    return null;
  }
}

async function resolveVideoMetadata(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (!["http:", "https:"].includes(parsed.protocol)) return null;
  const host = parsed.hostname.toLowerCase();

  if (/\.(mp4|mov|webm)(\?.*)?$/i.test(parsed.pathname)) {
    return {
      platform: "Video",
      author: host,
      title: parsed.pathname.split("/").pop() || "Video",
      videoUrl: rawUrl,
      sourceUrl: rawUrl,
    };
  }

  if (isHost(host, "youtube.com") || isHost(host, "youtube-nocookie.com") || isHost(host, "youtu.be")) {
    return extractYouTube(rawUrl);
  }

  if (isHost(host, "tiktok.com")) {
    return extractTikTok(rawUrl);
  }

  if (
    isHost(host, "twitter.com") ||
    isHost(host, "x.com") ||
    isHost(host, "vxtwitter.com") ||
    isHost(host, "fxtwitter.com")
  ) {
    return extractTwitter(rawUrl);
  }

  if (isHost(host, "instagram.com") || isHost(host, "instagramez.com") || isHost(host, "kkinstagram.com")) {
    return extractInstagram(rawUrl);
  }

  if (isHost(host, "reddit.com") || isHost(host, "redd.it") || isHost(host, "rxddit.com")) {
    return extractReddit(rawUrl);
  }

  if (isFacebookHost(host)) {
    return extractFacebook(rawUrl);
  }

  if (isPinterestHost(host)) {
    return extractPinterest(rawUrl);
  }

  return extractOpenGraphVideo(rawUrl, host.replace(/^www\./, ""), rawUrl);
}

async function downloadVideoBuffer(videoUrl, maxBytes, userAgent = BROWSER_UA, extraHeaders = {}) {
  const ua = userAgent || BROWSER_UA;
  let videoHost = "";
  try {
    videoHost = new URL(videoUrl).hostname.toLowerCase();
  } catch {}

  if (isHost(videoHost, "googlevideo.com")) {
    const probe = await fetchWithTimeout(
      videoUrl,
      {
        headers: { "User-Agent": ua, Range: "bytes=0-0", ...extraHeaders },
      },
      10_000
    );
    if (!probe.ok && probe.status !== 206) {
      await probe.body?.cancel?.().catch(() => {});
      throw new Error(`HTTP ${probe.status}`);
    }

    const contentRange = probe.headers.get("content-range");
    const totalSize = contentRange
      ? Number(contentRange.split("/")[1])
      : Number(probe.headers.get("content-length") ?? 0);
    await probe.body?.cancel?.().catch(() => {});

    if (Number.isFinite(totalSize) && totalSize > maxBytes) {
      return { tooLarge: true, size: totalSize };
    }

    if (probe.status === 206 && Number.isFinite(totalSize) && totalSize > 0) {
      const chunkSize = 2 * 1024 * 1024;
      const ranges = [];
      for (let start = 0; start < totalSize; start += chunkSize) {
        ranges.push([start, Math.min(start + chunkSize - 1, totalSize - 1)]);
      }

      const buffers = new Array(ranges.length);
      let cursor = 0;
      let failed = false;
      const worker = async () => {
        while (!failed && cursor < ranges.length) {
          const index = cursor++;
          const [start, end] = ranges[index];
          try {
            const r = await fetchWithTimeout(
              videoUrl,
              {
                headers: { "User-Agent": ua, Range: `bytes=${start}-${end}`, ...extraHeaders },
              },
              45_000
            );
            if (!r.ok && r.status !== 206) {
              await r.body?.cancel?.().catch(() => {});
              throw new Error(`HTTP ${r.status}`);
            }
            const chunkBody = await readBodyLimited(r, chunkSize + 4096);
            if (chunkBody.tooLarge || !chunkBody.buffer) throw new Error("Chunk de video excede el tamaño esperado");
            buffers[index] = chunkBody.buffer;
          } catch (err) {
            failed = true;
            throw err;
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(DOWNLOAD_CONCURRENCY, ranges.length) }, worker));

      const full = Buffer.concat(buffers);
      return {
        tooLarge: full.length > maxBytes,
        buffer: full.length > maxBytes ? null : full,
        size: full.length,
      };
    }
  }

  const res = await fetchWithTimeout(
    videoUrl,
    {
      headers: {
        "User-Agent": ua,
        Accept: "*/*",
        ...extraHeaders,
      },
    },
    35_000
  );

  if (!res.ok) {
    await res.body?.cancel?.().catch(() => {});
    throw new Error(`HTTP ${res.status}`);
  }

  const ctype = (res.headers.get("content-type") || "").toLowerCase();
  if (ctype.includes("text/html")) {
    await res.body?.cancel?.().catch(() => {});
    throw new Error("URL resolved to HTML instead of a video stream");
  }

  const body = await readBodyLimited(res, maxBytes);
  if (body.tooLarge) {
    return { tooLarge: true, size: body.size };
  }

  return {
    tooLarge: false,
    buffer: body.buffer,
    size: body.size,
  };
}

async function downloadMeta(meta, maxBytes) {
  return downloadVideoBuffer(meta.videoUrl, maxBytes, meta.userAgent, meta.headers);
}

function buildDownloadV2Payload(meta, downloadResult) {
  const builder = new ComponentsV2Builder({ color: RED }).addText(V2Text.subtext(meta.platform)).addSpacer("small");

  if (!downloadResult.tooLarge && downloadResult.buffer) {
    const fileName = "redbot_video.mp4";
    builder.addAttachment(downloadResult.buffer, { name: fileName }).addGallery(`attachment://${fileName}`);
  } else {
    const sizeMb = downloadResult.size
      ? `${(downloadResult.size / (1024 * 1024)).toFixed(1)} MB`
      : "más del límite permitido";
    builder.addText(`El video pesa **${sizeMb}** y supera el límite de subida directa de este servidor.`);
  }

  builder.addSpacer("small").addButton({ label: "Original", style: "link", url: meta.sourceUrl });

  return builder.toPayload({ allowedMentions: { repliedUser: false } });
}

module.exports = {
  BROWSER_UA,
  extractFirstUrl,
  getGuildUploadLimitBytes,
  isFacebookHost,
  isPinterestHost,
  extractFacebookVideoId,
  parseFacebookHtml,
  parsePinterestHtml,
  resolveVideoMetadata,
  downloadMeta,
  buildDownloadV2Payload,
};
