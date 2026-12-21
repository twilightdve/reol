import React, { useCallback, useMemo, useState } from "react";
import { useDict } from "../../i18n/site/SiteLangContext";
import { classifyPostHandle, parsePostEmbedHtml, relativeDate } from "../../utils/postMeta";
import { classifyInstagramHandle, validRelatedPosts, type RawRelatedPost, type RelatedPost } from "../../utils/relatedPost";
import { trackFilterChange } from "../../utils/analytics";
import { XPost } from "./tweets";
import InstagramPost from "./InstagramPost";

/**
 * 作品・曲・LIVE・ツアー・公演の「関連ポスト」(plan/86)。X と Instagram を同じ並びで出す。
 *
 * - X だけの時は、今までと同じ見た目と操作(媒体のボタンは出さない)。
 * - 両方ある時は、見出しの下に「すべて・X・Instagram」を件数つきで出す。絞ってから先頭 3 件を出し、
 *   残りは「もっと見る」。絞り込みを変えたら 3 件に戻す。並びは正本の行 UUID の順のまま。
 * - 決まりに合わない Instagram の行は出さない(X の埋め込みにも流さない)。
 * - Instagram の埋め込みは X と同じく、枠が画面に入った時に読み込む(一覧では展開した時)。
 */
interface Props {
  parentId: string;
  posts: RawRelatedPost[];
  /**
   * 日付差分ラベル(plan/27 ステップ5)の基準。公演日なら "live"、リリース日なら "release"。
   * 省略時はラベルを出さない。
   */
  reference?: { kind: "live" | "release"; date: string | null };
  /** 開催中のツアーで、ネタバレに同意する前は Instagram を出さない(X の出し方は変えない) */
  hideInstagram?: boolean;
}

type Media = "all" | "x" | "instagram";
const MEDIA_KEYS: Media[] = ["all", "x", "instagram"];

const INITIAL_SHOW_COUNT = 3;

const RelatedPosts: React.FC<Props> = ({ parentId, posts, reference, hideInstagram = false }) => {
  const dict = useDict();
  const [media, setMedia] = useState<Media>("all");
  const [showAll, setShowAll] = useState(false);

  const parsed = useMemo(() => validRelatedPosts(posts), [posts]);
  const shown = useMemo(
    () => (hideInstagram ? parsed.filter((p) => p.platform === "x") : parsed),
    [parsed, hideInstagram]
  );
  const hiddenInstagram = parsed.length - shown.length;
  const counts = {
    all: shown.length,
    x: shown.filter((p) => p.platform === "x").length,
    instagram: shown.filter((p) => p.platform === "instagram").length,
  };
  const mixed = counts.x > 0 && counts.instagram > 0;
  // 媒体が片方だけになったら(ネタバレの同意前など)、絞り込みは「すべて」に戻して扱う
  const activeMedia: Media = mixed ? media : "all";
  const filtered = activeMedia === "all" ? shown : shown.filter((p) => p.platform === activeMedia);
  const displayed = showAll ? filtered : filtered.slice(0, INITIAL_SHOW_COUNT);
  const hasMore = filtered.length > INITIAL_SHOW_COUNT;

  const timing = (postedAt: string | null): string | null => {
    if (!reference?.date) return null;
    const rel = relativeDate(postedAt, reference.date);
    return rel ? dict.common.postTiming(reference.kind, rel) : null;
  };

  // 「公演2日前 · 本人」のような説明ラベル。どちらも取れなければ出さない
  const labelFor = (post: RelatedPost): string | null => {
    const parts: string[] = [];
    if (post.platform === "x") {
      if (!reference) return null;
      const meta = parsePostEmbedHtml(post.html);
      const rel = timing(meta.postedAt);
      if (rel) parts.push(rel);
      const category = classifyPostHandle(meta.handle);
      if (category !== "その他") parts.push(dict.common.postCategory[category]);
    } else {
      const m = post.postedAt?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (m) parts.push(dict.common.instagram.postedOn(+m[1], +m[2], +m[3]));
      const rel = timing(post.postedAt);
      if (rel) parts.push(rel);
      const category = classifyInstagramHandle(post.handle);
      if (category !== "その他") parts.push(dict.common.postCategory[category]);
    }
    return parts.length > 0 ? parts.join(" · ") : null;
  };

  const changeMedia = (next: Media) => {
    setMedia(next);
    setShowAll(false);
    trackFilterChange("related_posts", "media", next);
  };

  const handleShowMore = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setShowAll(true);
  }, []);

  return (
    <>
      {mixed && (
        <div className="mb-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label={dict.common.relatedMedia.aria}>
          {MEDIA_KEYS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={activeMedia === k}
              onClick={(e) => {
                e.stopPropagation();
                changeMedia(k);
              }}
              className={`rounded-full border px-3 py-1 text-[12px] font-bold transition-colors ${
                activeMedia === k
                  ? "border-bx-yellow bg-bx-yellow text-bx-bg"
                  : "border-bx-line text-bx-ink hover:border-bx-ink3"
              }`}
            >
              {dict.common.relatedMedia[k]} <span className="tabular-nums">{counts[k]}</span>
            </button>
          ))}
        </div>
      )}
      {hiddenInstagram > 0 && (
        <p className="mb-3 text-[12px] text-bx-ink3">{dict.common.instagram.spoilerHidden(hiddenInstagram)}</p>
      )}
      {displayed.map((post, i) => {
        // 開閉の状態は行 UUID で分ける(古いデータで無い時は ID と並びの位置)
        const key = `${parentId}-${post.rowUuid ?? `${post.id}-${i}`}`;
        const label = labelFor(post);
        return post.platform === "x" ? (
          <XPost key={key} parentId={parentId} id={post.id} label={label} />
        ) : (
          <InstagramPost key={key} post={post} label={label} stateKey={key} autoOpen />
        );
      })}

      {!showAll && hasMore && (
        <div className="flex justify-center mt-4">
          <button
            onClick={handleShowMore}
            className="px-6 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition-colors font-medium"
          >
            {dict.common.showMore(filtered.length - INITIAL_SHOW_COUNT)}
          </button>
        </div>
      )}
    </>
  );
};

export default RelatedPosts;
