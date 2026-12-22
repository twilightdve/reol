import React, { createContext, useCallback, useEffect, useRef, useState } from "react";
import { useDict } from "../../i18n/site/SiteLangContext";

/**
 * 関連ポストを横に並べ、1 件ずつ送って見る帯(2026-12-22 運営者の指示。plan/86)。
 *
 * - 指で横に送るか、左右のボタンで送る。埋め込みの上では横のスワイプが埋め込みに取られることがあるので、ボタンも置く。
 *   記事のカルーセル(ArticleCarousel)と違い、自動では送らない。
 * - 投稿が 100 件を超える LIVE もあるので、見ている位置の少し先までだけを描く。
 *   埋め込みは各投稿の LazyComponent が、画面に入った時に読む。
 */

/** 見ている位置から、何件先まで描いておくか */
const AHEAD = 4;

/** 1 件目の高さ(px)。2 件目以降の、読み込み中の枠の高さに使う。1 件目と、帯の外では null */
export const PostHeightContext = createContext<number | null>(null);

type Props = { labelledBy?: string; label: string; slides: { key: string; node: React.ReactNode }[] };

const PostStrip: React.FC<Props> = ({ labelledBy, label, slides }) => {
  const t = useDict().common.postStrip;
  const trackRef = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const [reached, setReached] = useState(0);
  const [firstHeight, setFirstHeight] = useState<number | null>(null);
  const total = slides.length;

  // 1 件目の埋め込みは後から伸びるので、高さを見続ける
  useEffect(() => {
    const first = trackRef.current?.children[0] as HTMLElement | undefined;
    if (!first || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setFirstHeight(first.offsetHeight || null));
    observer.observe(first);
    return () => observer.disconnect();
  }, [total]);
  const rendered = slides.slice(0, reached + 1 + AHEAD);

  const lefts = (track: HTMLUListElement) => (Array.from(track.children) as HTMLElement[]).map((s) => s.offsetLeft - track.offsetLeft);

  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const pos = lefts(track);
    let nearest = 0;
    pos.forEach((left, i) => {
      if (Math.abs(left - track.scrollLeft) < Math.abs(pos[nearest] - track.scrollLeft)) nearest = i;
    });
    // 右端では、1 画面に何枚か見えていても最後の投稿とする
    if (track.scrollLeft > 0 && track.scrollLeft >= track.scrollWidth - track.clientWidth - 2) nearest = pos.length - 1;
    setIndex(nearest);
    setReached((r) => Math.max(r, nearest));
  }, []);

  const go = (step: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    const left = lefts(track)[index + step];
    if (left === undefined) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({ left, behavior: reduce ? "auto" : "smooth" });
  };

  if (total === 1) return <div className="max-w-[34rem]">{slides[0].node}</div>;

  const arrow =
    "flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-bx-line text-bx-ink2 transition-colors hover:border-bx-yellow hover:text-bx-yellow disabled:opacity-30 disabled:hover:border-bx-line disabled:hover:text-bx-ink2";
  return (
    <div>
      <div className="mb-3 flex items-center justify-end gap-3">
        <span className="text-[12px] tabular-nums text-bx-ink3">
          {index + 1} / {total}
        </span>
        <button type="button" className={arrow} onClick={() => go(-1)} disabled={index === 0} aria-label={t.prev}>
          <span aria-hidden="true">←</span>
        </button>
        <button type="button" className={arrow} onClick={() => go(1)} disabled={index >= total - 1} aria-label={t.next}>
          <span aria-hidden="true">→</span>
        </button>
      </div>
      <ul
        ref={trackRef}
        onScroll={measure}
        tabIndex={0}
        aria-labelledby={labelledBy}
        aria-label={labelledBy ? undefined : label}
        className="flex snap-x snap-mandatory items-start gap-3 overflow-x-auto overscroll-x-contain [scrollbar-width:none] focus:outline-none focus-visible:ring-2 focus-visible:ring-bx-yellow [&::-webkit-scrollbar]:hidden"
      >
        {rendered.map(({ key, node }, i) => (
          <li
            key={key}
            className="min-w-0 flex-shrink-0 snap-start"
            // 次の投稿の端を少し見せる。Instagram の埋め込みは 326px より狭いと出せないので、それを下限にする
            style={{ width: "min(100%, 26rem, max(326px, 90%))" }}
            aria-label={`${i + 1} / ${total}`}
          >
            <PostHeightContext.Provider value={i === 0 ? null : firstHeight}>{node}</PostHeightContext.Provider>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default PostStrip;
