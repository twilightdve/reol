import React, { useMemo } from "react";
import { useDict } from "../../i18n/site/SiteLangContext";
import { classifyPostHandle, parsePostEmbedHtml, relativeDate } from "../../utils/postMeta";
import { classifyInstagramHandle, validRelatedPosts, type RawRelatedPost, type RelatedPost } from "../../utils/relatedPost";
import { XPost } from "./tweets";
import InstagramPost from "./InstagramPost";
import PostStrip from "./PostStrip";

/**
 * 作品・曲・LIVE・ツアー・公演の「関連ポスト」(plan/86)。X と Instagram を同じ並びで出す。
 *
 * - X と Instagram は別の欄に分ける(2026-12-22 運営者の指示)。欄ごとに横に並べ、1 件ずつ送って見る(PostStrip)。
 *   並びは正本の行 UUID の順のまま。X だけの時は、今までと同じ見た目(小見出しを出さない)。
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

type Platform = RelatedPost["platform"];

const RelatedPosts: React.FC<Props> = ({ parentId, posts, reference, hideInstagram = false }) => {
  const dict = useDict();

  const parsed = useMemo(() => validRelatedPosts(posts), [posts]);
  const xPosts = parsed.filter((p) => p.platform === "x");
  const allInstagram = parsed.filter((p) => p.platform === "instagram");
  const instagramPosts = hideInstagram ? [] : allInstagram;
  const hiddenInstagram = allInstagram.length - instagramPosts.length;
  // X だけの時は小見出しを出さない(今までと同じ見た目)
  const withHeadings = allInstagram.length > 0;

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

  const section = (platform: Platform, items: RelatedPost[], note: React.ReactNode = null) => {
    if (items.length === 0 && !note) return null;
    const headingId = `${parentId}-${platform}-posts`;
    return (
      <section
        aria-labelledby={withHeadings ? headingId : undefined}
        className={withHeadings ? "mb-6 last:mb-0" : ""}
        // 一覧では行全体を押すと開閉するので、送るボタンなどの操作は行に伝えない
        onClick={(e) => e.stopPropagation()}
      >
        {withHeadings && (
          <p id={headingId} className="mb-3 text-[11px] font-extrabold tracking-[0.2em] text-bx-ink3">
            {dict.common.relatedMedia[platform]} <span className="tabular-nums">{items.length}</span>
          </p>
        )}
        {note}
        {items.length > 0 && (
          <PostStrip
            labelledBy={withHeadings ? headingId : undefined}
            label={dict.common.relatedMedia[platform]}
            slides={items.map((post, i) => {
              // 開閉の状態は行 UUID で分ける(古いデータで無い時は ID と並びの位置)
              const key = `${parentId}-${post.rowUuid ?? `${post.id}-${i}`}`;
              const label = labelFor(post);
              return {
                key,
                node:
                  post.platform === "x" ? (
                    <XPost parentId={parentId} id={post.id} label={label} />
                  ) : (
                    <InstagramPost post={post} label={label} stateKey={key} bare autoOpen />
                  ),
              };
            })}
          />
        )}
      </section>
    );
  };

  return (
    <>
      {section("x", xPosts)}
      {section(
        "instagram",
        instagramPosts,
        hiddenInstagram > 0 ? (
          <p className="mb-3 text-[12px] text-bx-ink3">{dict.common.instagram.spoilerHidden(hiddenInstagram)}</p>
        ) : null
      )}
    </>
  );
};

export default RelatedPosts;
