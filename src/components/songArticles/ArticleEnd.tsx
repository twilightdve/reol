import React, { useEffect, useState } from "react";
import { Link } from "gatsby";
import { trackEvent } from "../../utils/analytics";
import { seriesPath, tagFilterPath } from "../../utils/songArticles/series";
import ArticleCarousel from "./ArticleCarousel";
import { isReleased, useNow } from "../../utils/songArticles/schedule";
import { ArticleLikeState, fetchArticleLikes, setArticleLike } from "../../services/articleLikeService";
import ShareButtons from "../modules/ShareButtons";
import { shareUrlFor } from "../../utils/share";

/**
 * 記事ページの末尾(記事別デザインの外・下に、サイト共通の配色で置く)。
 * いいねボタンと共有(plan/82)→ その他の記事(最大3本)→ シリーズとタグ。2026-10-11
 * 見出しは「関連記事」ではなく「その他の記事」(2026-10-11 ユーザー指定: 何が関連か分かりにくく、記事数も少ないため)
 */

/** いいねボタン。数は Supabase から読む(読み込めない時は数を出さず、押せない) */
const LikeButton: React.FC<{ articleId: string }> = ({ articleId }) => {
  const [state, setState] = useState<ArticleLikeState | null>(null);
  const [busy, setBusy] = useState(false);
  // 失敗の種類(読み込めない/送れない)。送れない例: 一時的な上限(supabase-article-likes-hardening.sql)
  const [failed, setFailed] = useState<null | "load" | "send">(null);

  useEffect(() => {
    let alive = true;
    fetchArticleLikes(articleId)
      .then((s) => alive && setState(s))
      .catch(() => alive && setFailed("load"));
    return () => {
      alive = false;
    };
  }, [articleId]);

  const toggle = async () => {
    if (!state || busy) return;
    const next = !state.liked;
    // 先に画面を変え、失敗したら戻す
    const before = state;
    setState({ liked: next, count: Math.max(0, state.count + (next ? 1 : -1)) });
    setBusy(true);
    try {
      const s = await setArticleLike(articleId, next);
      if (s) setState(s);
      setFailed(null);
      trackEvent(next ? "article_like" : "article_unlike", { category: "engagement", label: articleId });
    } catch {
      setState(before);
      setFailed("send");
    } finally {
      setBusy(false);
    }
  };

  const liked = state?.liked ?? false;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={toggle}
        disabled={!state || busy}
        aria-pressed={liked}
        className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[14px] font-bold transition-colors disabled:opacity-60 ${
          liked
            ? "border-bx-yellow bg-bx-yellow text-bx-bg"
            : "border-bx-line text-bx-ink hover:border-bx-yellow hover:text-bx-yellow"
        }`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path
            d="M12 21s-7.5-4.6-9.6-9.2C1 8.6 3 5 6.6 5c2.1 0 3.6 1.2 4.4 2.6h2c.8-1.4 2.3-2.6 4.4-2.6C21 5 23 8.6 21.6 11.8 19.5 16.4 12 21 12 21z"
            fill={liked ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
        {liked ? "いいね済み" : "いいね"}
        {state && <span className="tabular-nums">{state.count}</span>}
      </button>
      {failed && (
        <p className="text-[12px] text-bx-ink3" role="status">
          {failed === "send" ? "いいねを送れませんでした。" : "いいねを読み込めませんでした。"}時間をおいてもう一度お試しください。
        </p>
      )}
    </div>
  );
};

const ArticleEnd: React.FC<{
  articleId: string;
  series: { slug: string; name: string };
  tags: string[];
  related: { slug: string; title: string; songTitle: string; publishedAt?: string | null; cover?: string | null }[];
  /** ビルド時刻。予約公開の記事は公開日時を過ぎるまで「その他の記事」に出さない(plan/43) */
  builtAt?: number;
  /**
   * 共有(plan/82)に使う、この記事の URL・題と公開の状態。
   * 予約公開で時間前・限定公開・プレビューの記事には共有ボタンを出さない(公開前の URL を広めないため)
   */
  share: { slug: string; title: string; publishedAt: string | null; unlisted?: boolean; preview?: boolean; noindex?: boolean };
}> = ({ articleId, series, tags, related: relatedAll, builtAt, share }) => {
  const now = useNow(builtAt);
  const related = relatedAll.filter((r) => isReleased(r.publishedAt, now)).slice(0, 3);
  const shareable = !share.unlisted && !share.preview && !share.noindex && isReleased(share.publishedAt, now);
  return (
  <div className="border-t border-bx-line bg-bx-bg text-bx-ink">
    <div className="container mx-auto max-w-3xl px-4 sm:px-6 py-10">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <LikeButton articleId={articleId} />
        {shareable && (
          <ShareButtons
            url={shareUrlFor(`/articles/${share.slug}/`, "ja")}
            text={`${share.title} | !Legit(非公式ファンサイト)`}
            contentType="article"
            itemId={share.slug}
          />
        )}
      </div>

      {related.length > 0 && (
        <section aria-labelledby="article-others" className="mt-10">
          <h2 id="article-others" className="text-[11px] font-extrabold tracking-[0.2em] text-bx-ink3">
            その他の記事
          </h2>
          {/* 表紙付きのカード(plan/59)。スマホは1枚ずつのカルーセル、sm 以上は3列 */}
          <ArticleCarousel
            className="mt-3"
            layout="related"
            label="その他の記事"
            items={related.map((r) => ({
              key: r.slug,
              slug: r.slug,
              title: r.title,
              songTitle: r.songTitle,
              cover: r.cover,
              onClick: () => trackEvent("article_related_click", { category: "navigation", label: `${articleId}->${r.slug}` }),
            }))}
          />
        </section>
      )}

      <nav aria-label="この記事の分類" className="mt-10 text-[13px]">
        <p>
          <span className="mr-2 text-[11px] font-extrabold tracking-[0.16em] text-bx-ink3">シリーズ</span>
          <Link
            to={seriesPath(series.slug)}
            onClick={() => trackEvent("article_series_click", { category: "navigation", label: articleId })}
            className="font-bold underline underline-offset-4 hover:text-bx-blue"
          >
            {series.name}
          </Link>
        </p>
        {tags.length > 0 && (
          <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-[11px] font-extrabold tracking-[0.16em] text-bx-ink3">タグ</span>
            <ul className="flex flex-wrap gap-x-3 gap-y-1">
              {tags.map((t) => (
                <li key={t}>
                  <Link
                    to={tagFilterPath(t)}
                    onClick={() => trackEvent("article_tag_click", { category: "navigation", label: t })}
                    className="text-bx-ink2 underline underline-offset-4 hover:text-bx-blue"
                  >
                    #{t}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </nav>
    </div>
  </div>
  );
};

export default ArticleEnd;
