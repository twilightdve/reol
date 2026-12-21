/**
 * /posts/(関連ポストの一覧)の 1 件を作る(gatsby-node の createPostsIndexNode から使う。plan/86)。
 *
 * X の 1 件は今までと同じ中身に、媒体(platform)と行の UUID(rowUuid)を足しただけ。
 * Instagram の 1 件は、決まりで確かめた URL・投稿者・日付・表示の形だけを持ち、html は空にする
 * (X の軽量表示に Instagram の JSON を渡さない)。LIVE に結びつく Instagram だけ、
 * ネタバレの扱いに使う LIVE の UUID と開催日を持たせる。
 */
import { classifyPostHandle, parsePostEmbedHtml, type PostCategory } from "./postMeta";
import { classifyInstagramHandle, parseRelatedPost, type InstagramMode, type RawRelatedPost } from "./relatedPost";

export type PostsSourceType = "discography" | "live" | "liveItem";

export type PostsIndexEntry = {
  id: string;
  rowUuid: string | null;
  platform: "x" | "instagram";
  html: string;
  /** Instagram だけ。正規形の URL */
  url?: string;
  /** Instagram だけ。承認された表示の形 */
  mode?: InstagramMode;
  handle: string | null;
  displayName: string | null;
  postedAt: string | null;
  category: PostCategory;
  sourceType: PostsSourceType;
  sourceTitle: string;
  sourceSlug: string;
  /** LIVE に結びつく Instagram だけ。ネタバレの同意に使う */
  liveUuid?: string;
  /** LIVE に結びつく Instagram だけ。開催中かを決める日付 */
  tourDates?: string[];
};

export type PostsSource = {
  sourceType: PostsSourceType;
  sourceTitle: string;
  sourceSlug: string;
  /** LIVE・公演の時だけ */
  live?: { liveUuid: string; dates: string[] };
};

// 一覧では毎回 widgets.js の iframe を読み込まず、事前取得済みの <blockquote> だけを軽量表示する。
// widgets.js は「ページ内の class="twitter-tweet" を持つ blockquote 全部」を自動で iframe 化する
// 仕様のため、<script> タグを除去するだけでは不十分。class 自体を静的表示用データから外す
// (iframe 表示への切り替えは react-twitter-widgets の Tweet コンポーネントを使う)。
export const stripWidgetsScript = (html: string): string =>
  html
    .replace(/<script[^>]*widgets\.js[^>]*><\/script>/i, "")
    .replace(/(<blockquote)\s+class="twitter-tweet"/i, "$1")
    .trim();

/** 1 行を一覧の 1 件にする。決まりに合わない Instagram の行は null(外す) */
export const toPostsIndexEntry = (row: RawRelatedPost, source: PostsSource): PostsIndexEntry | null => {
  const parsed = parseRelatedPost(row);
  if (!parsed.ok) return null;
  const post = parsed.post;
  const { sourceType, sourceTitle, sourceSlug } = source;
  if (post.platform === "x") {
    const meta = parsePostEmbedHtml(post.html);
    return {
      id: post.id,
      html: stripWidgetsScript(post.html),
      handle: meta.handle,
      displayName: meta.displayName,
      postedAt: meta.postedAt,
      category: classifyPostHandle(meta.handle),
      sourceType,
      sourceTitle,
      sourceSlug,
      platform: "x",
      rowUuid: post.rowUuid,
    };
  }
  return {
    id: post.id,
    rowUuid: post.rowUuid,
    platform: "instagram",
    html: "",
    url: post.url,
    mode: post.mode,
    handle: post.handle,
    displayName: null,
    postedAt: post.postedAt,
    category: classifyInstagramHandle(post.handle),
    sourceType,
    sourceTitle,
    sourceSlug,
    ...(source.live ? { liveUuid: source.live.liveUuid, tourDates: source.live.dates } : {}),
  };
};

/** 新しい順(投稿日不明は末尾)。同じ日は ID の逆順(今までと同じ) */
export const sortPostsIndex = (posts: PostsIndexEntry[]): PostsIndexEntry[] =>
  posts.sort((a, b) => (b.postedAt || "").localeCompare(a.postedAt || "") || b.id.localeCompare(a.id));
