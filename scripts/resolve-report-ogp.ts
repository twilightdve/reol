// LIVE REPORT のリンクをカードで見せるために、記事ページの OGP(画像の URL・サイト名)を
// ビルド時に読むスクリプト(plan/81)。
//
// - 画像そのものはダウンロード・自サイトに保存しない。持つのは URL だけで、ブラウザが
//   媒体のサーバーから直接読み込む(別媒体の素材を複製して配らない方針)。
// - 表示では画像を切り取らない(写真に入ったクレジットを隠さないため)。
// - 記事ごとに画像を出さないようにする時は REPORT_IMAGE_OFF に URL かホスト名を足す。
// - 毎時の自動デプロイのたびに媒体へ読みに行かないよう、結果を .ogp-local/ に控える。
//   読めた記事は 30 日、読めなかった記事は 1 日たってから読み直す。
// - 読めなかった記事は画像なしのまま。ビルドは止めない。

import fs from "fs";
import path from "path";

/** 画像を出さない記事(URL そのもの、またはホスト名) */
export const REPORT_IMAGE_OFF: string[] = [];

/**
 * LIVE の公式サイトのカードで画像を出さないもの(URL そのもの、またはホスト名)。
 * X・Weibo はアカウントのアイコンが og:image に入っていて、その LIVE の画像ではないため。
 */
export const SITE_IMAGE_OFF: string[] = ["x.com", "twitter.com", "weibo.com"];

/** og:site_name が長い・宣伝文つきの媒体は、ここで短い名前にする */
const SITE_NAME_BY_HOST: Record<string, string> = {
  "realsound.jp": "Real Sound",
  "prtimes.jp": "PR TIMES",
  "ch.nicovideo.jp": "ニコニコチャンネル",
  "www.jvcmusic.co.jp": "Victor Entertainment",
  "www.moshimoshi-nippon.jp": "MOSHI MOSHI NIPPON",
  "www.manga-barcelona.com": "Manga Barcelona",
  "e.usen.com": "USEN",
};
const MAX_SITE_NAME = 24;

/** カードに出す媒体名。決めた名前 → og:site_name(短いものだけ)→ ホスト名 */
export const reportSiteName = (url: string, ogSiteName: string | null): string | null => {
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    return ogSiteName;
  }
  if (SITE_NAME_BY_HOST[host]) return SITE_NAME_BY_HOST[host];
  if (ogSiteName && ogSiteName.length <= MAX_SITE_NAME) return ogSiteName;
  return host.replace(/^www\./, "");
};

export type ReportOgp = {
  image: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  siteName: string | null;
};

type CacheEntry = ReportOgp & { fetchedAt: string; ok: boolean };

const CACHE_FILE = path.join(".ogp-local", "report-ogp.json");
const OK_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const FAIL_TTL_MS = 24 * 60 * 60 * 1000;
const CONCURRENCY = 3;
const TIMEOUT_MS = 10000;
const MAX_BYTES = 512 * 1024;

const decodeEntities = (s: string): string =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(?!0*3[489];|0*38;)(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&#0*38;|&amp;/g, "&")
    .replace(/&quot;|&#0*34;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

/** <meta property|name="key" content="…"> を、属性の順番によらず拾う */
const metaContent = (html: string, key: string): string | null => {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const name = tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1];
    if (name?.toLowerCase() !== key) continue;
    const content = tag.match(/\bcontent\s*=\s*"([^"]*)"|\bcontent\s*=\s*'([^']*)'/i);
    const value = content?.[1] ?? content?.[2];
    if (value && value.trim()) return decodeEntities(value.trim());
  }
  return null;
};

const toInt = (v: string | null): number | null => {
  const n = v ? parseInt(v, 10) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** 記事ページの HTML から OGP を取り出す。画像は https のものだけ使う */
export const parseReportOgp = (html: string, pageUrl: string): ReportOgp => {
  const rawImage = metaContent(html, "og:image") ?? metaContent(html, "twitter:image");
  let image: string | null = null;
  if (rawImage) {
    try {
      const u = new URL(rawImage, pageUrl);
      if (u.protocol === "https:") image = u.toString();
    } catch {
      image = null;
    }
  }
  return {
    image,
    imageWidth: image ? toInt(metaContent(html, "og:image:width")) : null,
    imageHeight: image ? toInt(metaContent(html, "og:image:height")) : null,
    siteName: metaContent(html, "og:site_name"),
  };
};

export const isImageOff = (url: string, off: string[] = REPORT_IMAGE_OFF): boolean => {
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    return false;
  }
  return off.some((o) => o === url || o === host);
};

const fetchOne = async (url: string): Promise<CacheEntry> => {
  const now = new Date().toISOString();
  const empty = { image: null, imageWidth: null, imageHeight: null, siteName: null };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; reol-fansite/1.0; +https://reol.twilightea.com/)",
        Accept: "text/html",
      },
    });
    if (!res.ok || !res.body) return { ...empty, fetchedAt: now, ok: false };
    // OGP は head にあるので、先頭だけ読む
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
    reader.cancel().catch(() => undefined);
    const buf = Buffer.concat(chunks);
    // Shift_JIS などの古いページもあるので、ヘッダーか meta の charset で読む
    const charset =
      res.headers.get("content-type")?.match(/charset=([\w-]+)/i)?.[1] ??
      buf.toString("latin1").match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ??
      "utf-8";
    let decoder: TextDecoder;
    try {
      decoder = new TextDecoder(charset.toLowerCase());
    } catch {
      decoder = new TextDecoder("utf-8");
    }
    const html = decoder.decode(buf);
    return { ...parseReportOgp(html, res.url || url), fetchedAt: now, ok: true };
  } catch {
    return { ...empty, fetchedAt: now, ok: false };
  } finally {
    clearTimeout(timer);
  }
};

const readCache = (): Record<string, CacheEntry> => {
  try {
    return JSON.parse(fs.readFileSync(CACHE_FILE, "utf-8"));
  } catch {
    return {};
  }
};

export const resolveReportOgp = async (
  urls: string[]
): Promise<{ byUrl: Map<string, ReportOgp>; fetched: number; withImage: number }> => {
  const cache = readCache();
  const now = Date.now();
  const unique = [...new Set(urls.filter(Boolean))];
  const stale = unique.filter((u) => {
    const c = cache[u];
    if (!c) return true;
    const age = now - Date.parse(c.fetchedAt);
    return !(age < (c.ok ? OK_TTL_MS : FAIL_TTL_MS));
  });
  for (let i = 0; i < stale.length; i += CONCURRENCY) {
    const chunk = stale.slice(i, i + CONCURRENCY);
    const entries = await Promise.all(chunk.map(fetchOne));
    chunk.forEach((u, j) => {
      cache[u] = entries[j];
    });
  }
  if (stale.length > 0) {
    try {
      fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
      fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));
    } catch {
      // 控えが書けなくても、次のビルドで読み直すだけ
    }
  }
  const byUrl = new Map<string, ReportOgp>();
  let withImage = 0;
  for (const u of unique) {
    const c = cache[u];
    if (!c) continue;
    const off = isImageOff(u);
    const ogp: ReportOgp = {
      image: off ? null : c.image,
      imageWidth: off ? null : c.imageWidth,
      imageHeight: off ? null : c.imageHeight,
      siteName: reportSiteName(u, c.siteName),
    };
    if (ogp.image) withImage++;
    byUrl.set(u, ogp);
  }
  return { byUrl, fetched: stale.length, withImage };
};
