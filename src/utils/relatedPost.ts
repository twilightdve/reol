/**
 * 関連ポストの 1 行(正本の 3 つの投稿タブ)を、媒体ごとの表示データにする(plan/86)。
 * ブラウザと Node(gatsby-node)の両方で使う純粋関数だけを置く。
 *
 * - X の行は今までどおり(数字の ID と埋め込み HTML)。ここでは中身を変えない。
 * - Instagram の行は、ID が `ig:` + shortcode、内容の列(見出しは html のまま)に小さな JSON が入る。
 *   編集基盤との共通の決まりに合わない行は、その行だけ外す(理由を返す。生のセルは返さない)。
 * - Instagram の写真・本文・サムネイルは持たない。表示は URL と投稿者・日付だけで、
 *   公式の埋め込みは読者が押した時だけ読み込む。
 */

export type PostPlatform = "x" | "instagram";

/** 正本の 1 行。rowUuid は行の UUID(古いデータでは無いことがある) */
export type RawRelatedPost = { rowUuid?: string | null; id: string; html: string };

export type XRelatedPost = { platform: "x"; rowUuid: string | null; id: string; html: string };

export type InstagramMode = "embed" | "link";

export type InstagramRelatedPost = {
  platform: "instagram";
  rowUuid: string | null;
  /** `ig:` + shortcode */
  id: string;
  /** 正規形の URL(https://www.instagram.com/{p|reel}/{code}/) */
  url: string;
  /** 先頭の @ を外したアカウント名 */
  handle: string;
  /** 確認できた投稿日(日本時間の暦日)。不明なら null */
  postedAt: string | null;
  /** 承認された表示の形。サイトの設定で埋め込みを止めている時も、この値は変えない */
  mode: InstagramMode;
};

export type RelatedPost = XRelatedPost | InstagramRelatedPost;

export type ParseResult = { ok: true; post: RelatedPost } | { ok: false; reason: string };

/**
 * Instagram の公式埋め込みを、サイト全体で止める時は false にする(公式表示の障害時)。
 * 止めても承認データと一覧の mode は変えず、画面だけをリンク表示にする。
 */
export const INSTAGRAM_EMBED_ENABLED = true;

export const isInstagramId = (id: string): boolean => id.startsWith("ig:");

const CODE = /^[A-Za-z0-9_-]{1,64}$/;
const HANDLE = /^[a-z0-9._]{1,30}$/;
// 投稿者名の区間(投稿者の証明には使わない。文字の種類と長さだけ見る)
const HANDLE_SEGMENT = /^[A-Za-z0-9._]{1,30}$/;
const INSTAGRAM_KEYS = ["handle", "mode", "postedAt", "url", "v"];

export type InstagramUrl = { kind: "p" | "reel"; code: string; url: string };

/**
 * Instagram の投稿・リールの URL を正規形にする。受けないものは理由つきで null 相当を返す。
 * サーバーから URL を読みに行くことはしない(短縮 URL も解決しない)。
 */
export const normalizeInstagramUrl = (input: string): { ok: true; value: InstagramUrl } | { ok: false; reason: string } => {
  if (typeof input !== "string" || input.length > 2048) return { ok: false, reason: "url-invalid" };
  // 制御文字・バックスラッシュは URL パーサーに渡す前に拒否する
  if (/[\u0000-\u001f\u007f\\]/.test(input)) return { ok: false, reason: "url-invalid" };
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return { ok: false, reason: "url-invalid" };
  }
  if (u.protocol !== "https:") return { ok: false, reason: "url-not-https" };
  if (u.username || u.password) return { ok: false, reason: "url-credentials" };
  if (u.port) return { ok: false, reason: "url-port" };
  if (u.hostname !== "instagram.com" && u.hostname !== "www.instagram.com") return { ok: false, reason: "url-host" };
  const rawPath = u.pathname;
  // 符号化した区切り・ドットセグメントを拒否する(URL パーサーは . と .. を先に畳むので、元の文字列も見る)
  if (/%2f|%5c|%2e/i.test(rawPath) || /(^|\/)\.\.?(\/|$)/.test(input.replace(/[?#].*$/, "").replace(/^https:\/\/[^/]+/i, ""))) {
    return { ok: false, reason: "url-path" };
  }
  const segs = rawPath.split("/").filter((s, i, a) => !(s === "" && (i === 0 || i === a.length - 1)));
  if (segs.some((s) => s === "")) return { ok: false, reason: "url-path" };
  let rest = segs;
  if (rest.length === 3 && HANDLE_SEGMENT.test(rest[0]) && (rest[1] === "p" || rest[1] === "reel")) rest = rest.slice(1);
  if (rest.length !== 2 || (rest[0] !== "p" && rest[0] !== "reel")) return { ok: false, reason: "url-not-post" };
  const code = rest[1];
  if (!CODE.test(code)) return { ok: false, reason: "url-code" };
  const kind = rest[0] as "p" | "reel";
  return { ok: true, value: { kind, code, url: `https://www.instagram.com/${kind}/${code}/` } };
};

const isRealDate = (s: string): boolean => {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
};

/** 正本の Instagram 行の内容(JSON)を検査する。合わない時は理由を返す */
export const parseInstagramRow = (row: RawRelatedPost): ParseResult => {
  const code = row.id.slice(3);
  if (!CODE.test(code)) return { ok: false, reason: "id-invalid" };
  let data: unknown;
  try {
    data = JSON.parse(row.html);
  } catch {
    return { ok: false, reason: "json-invalid" };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, reason: "json-invalid" };
  const obj = data as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  if (keys.length !== INSTAGRAM_KEYS.length || keys.some((k, i) => k !== INSTAGRAM_KEYS[i])) {
    return { ok: false, reason: "json-keys" };
  }
  if (obj.v !== 1) return { ok: false, reason: "version" };
  if (typeof obj.url !== "string") return { ok: false, reason: "url-invalid" };
  const url = normalizeInstagramUrl(obj.url);
  if (!url.ok) return { ok: false, reason: url.reason };
  // 正規形のまま入っていること、ID のコードと一致すること
  if (url.value.url !== obj.url) return { ok: false, reason: "url-not-canonical" };
  if (url.value.code !== code) return { ok: false, reason: "url-id-mismatch" };
  if (typeof obj.handle !== "string" || !HANDLE.test(obj.handle)) return { ok: false, reason: "handle-invalid" };
  if (obj.postedAt !== null && (typeof obj.postedAt !== "string" || !isRealDate(obj.postedAt))) {
    return { ok: false, reason: "date-invalid" };
  }
  if (obj.mode !== "embed" && obj.mode !== "link") return { ok: false, reason: "mode-invalid" };
  return {
    ok: true,
    post: {
      platform: "instagram",
      rowUuid: row.rowUuid || null,
      id: row.id,
      url: url.value.url,
      handle: obj.handle,
      postedAt: (obj.postedAt as string | null) ?? null,
      mode: obj.mode,
    },
  };
};

/**
 * 正本の 1 行を表示データにする。`ig:` で始まる ID だけを Instagram として調べ、
 * それ以外は今までどおり X として扱う(X の行の中身はここでは変えない)。
 */
export const parseRelatedPost = (row: RawRelatedPost): ParseResult => {
  const id = row.id ?? "";
  if (isInstagramId(id)) return parseInstagramRow({ ...row, id, html: row.html ?? "" });
  if (/^ig:/i.test(id)) return { ok: false, reason: "id-invalid" };
  return { ok: true, post: { platform: "x", rowUuid: row.rowUuid || null, id, html: row.html ?? "" } };
};

/** 有効な行だけを返す(外した行は数えるだけ) */
export const validRelatedPosts = (rows: RawRelatedPost[]): RelatedPost[] =>
  rows.flatMap((r) => {
    const res = parseRelatedPost(r);
    return res.ok ? [res.post] : [];
  });

/**
 * 画面で埋め込みを出すか。mode が link の行も出す(2026-12-22)。link は「埋め込みの可否が未確認」の行にも付き、
 * 最初に登録された 14 件はすべて link だったが、実際には全件埋め込めた。埋め込めない投稿は、画面で案内とリンクに替わる。
 */
export const instagramEmbeddable = (_post: InstagramRelatedPost): boolean => INSTAGRAM_EMBED_ENABLED;

// Instagram の投稿者の分類。確認できたアカウントだけ(X の表とは別。名前が同じでも流用しない)
const INSTAGRAM_HERSELF = new Set(["rrreol999"]);
const INSTAGRAM_OFFICIAL = new Set(["rrreol_official"]);

export const classifyInstagramHandle = (handle: string | null): "本人" | "公式" | "その他" => {
  if (!handle) return "その他";
  const h = handle.toLowerCase();
  if (INSTAGRAM_HERSELF.has(h)) return "本人";
  if (INSTAGRAM_OFFICIAL.has(h)) return "公式";
  return "その他";
};

/**
 * 公演ページの関連ポスト: 公演の行に、公演が 1 つだけの LIVE に結んだ Instagram を足す(plan/86)。
 * 同じ Instagram が両方にあれば LIVE 側を残して 1 件にする。並びは行 UUID の順。
 * LIVE 側がなければ、公演の行をそのまま返す(X だけの公演の並びは変えない)。
 */
export const mergeSingleLivePosts = (child: RawRelatedPost[], parentInstagram: RawRelatedPost[]): RawRelatedPost[] => {
  const parent = parentInstagram.filter((p) => isInstagramId(p.id));
  if (parent.length === 0) return child;
  const parentIds = new Set(parent.map((p) => p.id));
  return [...child.filter((p) => !(isInstagramId(p.id) && parentIds.has(p.id))), ...parent].sort((a, b) =>
    (a.rowUuid ?? "").localeCompare(b.rowUuid ?? "")
  );
};

/**
 * 関連ポストの一覧データ(posts-index.json)の Instagram の 1 件を、表示の前にもう一度検査する。
 * 正本の行と同じ決まり(URL と ID の一致、投稿者、日付、表示の形)に合わなければ null。
 */
export const instagramFromIndexEntry = (entry: {
  id: string;
  rowUuid?: string | null;
  url?: string | null;
  handle?: string | null;
  postedAt?: string | null;
  mode?: string | null;
}): InstagramRelatedPost | null => {
  const html = JSON.stringify({
    handle: entry.handle ?? undefined,
    mode: entry.mode ?? undefined,
    postedAt: entry.postedAt ?? null,
    url: entry.url ?? undefined,
    v: 1,
  });
  const res = parseRelatedPost({ rowUuid: entry.rowUuid ?? null, id: entry.id, html });
  return res.ok && res.post.platform === "instagram" ? res.post : null;
};
