/**
 * /posts/ — 新規コンテンツ案J「関連ポスト独立セクション」
 * (plan/legit-improvement-plan.md 5章)
 *
 * discography/live/liveItem に散らばる関連ポスト(X埋め込み)を1つの
 * 時系列インデックスとして横断表示する。データは gatsby-node.ts の
 * createPostsIndexNode が事前生成する static/data/posts-index.json。
 *
 * 投稿者の分類(本人/公式/メディア/その他)はハンドル名ベースの
 * ヒューリスティックで、確認が取れたハンドルのみ「本人/公式/メディア」に
 * 分類される(gatsby-node.ts側のリストで管理)。それ以外は「その他」扱い。
 *
 * Instagram の投稿も同じ一覧に入る(plan/86)。最初は投稿者とリンクだけを出し、
 * 公式の埋め込みは押した時だけ読み込む。開催中のツアーの投稿は、ネタバレに同意するまで
 * 投稿者・リンク・埋め込みを隠す(同意は LIVE 一覧・ツアーのページと共有し、ほかのツアーには広げない)。
 */
import React, { useEffect, useMemo, useState } from "react";
import { HeadFC } from "gatsby";
import { Tweet } from "react-twitter-widgets";
import Layout from "../components/modules/layout";
import SEO from "../components/SEO";
import { Kicker } from "../components/redesign";
import { buildBreadcrumbList } from "../utils/jsonLd";
import { useTheme } from "../hooks/useTheme";
import { trackFilterChange, trackEvent } from "../utils/analytics";
import UtilityService from "../services/UtilityService";
import { LangLink as Link, pageDictFor, useDict, usePageDict } from "../i18n/site/SiteLangContext";
import { postsDict } from "../i18n/site/pages/posts";
import { DEFAULT_LANG, isSiteLang } from "../i18n/site/langs";
import { getDict } from "../i18n/site/dict";
import { localizePath } from "../utils/i18nRoutes";
import InstagramPost from "../components/modules/InstagramPost";
import { instagramFromIndexEntry, isInstagramId, type InstagramRelatedPost } from "../utils/relatedPost";
import { isOngoing, spoilerStorageKey } from "../utils/liveTour";

type PostCategory = "本人" | "公式" | "メディア" | "その他";
type SourceType = "discography" | "live" | "liveItem";

type PostEntry = {
  id: string;
  html: string;
  handle: string | null;
  displayName: string | null;
  postedAt: string | null;
  category: PostCategory;
  sourceType: SourceType;
  sourceTitle: string;
  sourceSlug: string;
  /** 媒体。古い一覧データには無い(その時は数字の ID を X とする) */
  platform?: "x" | "instagram";
  rowUuid?: string | null;
  /** Instagram だけ */
  url?: string;
  mode?: string;
  /** LIVE に結びつく Instagram だけ(ネタバレの扱いに使う) */
  liveUuid?: string;
  tourDates?: string[];
};

type Platform = "x" | "instagram";

/** 画面で使う 1 件。key は表示元と行 UUID で決める(絞り込み後の位置では決めない) */
type ViewEntry = PostEntry & { platform: Platform; key: string; instagram: InstagramRelatedPost | null };

const prepareEntries = (posts: PostEntry[]): ViewEntry[] => {
  const seen = new Map<string, number>();
  return posts.flatMap((p): ViewEntry[] => {
    const platform: Platform = p.platform ?? (isInstagramId(p.id) ? "instagram" : "x");
    let key: string;
    if (p.rowUuid) {
      key = `${p.sourceType}-${p.rowUuid}`;
    } else {
      // 行 UUID の無い古いデータは、表示元・ID と、同じ表示元の中での出てくる順で決める
      const base = `${p.sourceType}-${p.sourceSlug}-${p.id}`;
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      key = `${base}-${n}`;
    }
    if (platform === "instagram") {
      const instagram = instagramFromIndexEntry(p);
      return instagram ? [{ ...p, platform, key, instagram }] : [];
    }
    return [{ ...p, platform, key, instagram: null }];
  });
};

const BLOCKQUOTE_ALLOWED_TAGS = ["blockquote", "p", "a", "br"];

/** 事前取得済みのblockquoteを軽量表示するカード(既定表示、widgets.js不使用)。 */
const StaticPostPreview: React.FC<{ html: string | null | undefined }> = ({ html }) => {
  const t = usePageDict(postsDict);
  // innerHTMLへの代入は値を暗黙にString()化するため、htmlがfalsyだと
  // 文字列"undefined"がそのまま描画されてしまう。ここで明示的に弾く。
  if (!html) {
    return (
      <p className="text-xs text-bx-ink3">{t.noBody}</p>
    );
  }
  return (
    <div
      className="text-sm leading-relaxed text-bx-ink2 [&_blockquote]:m-0 [&_blockquote]:p-0 [&_blockquote]:border-0 [&_p]:mb-2 [&_a]:text-bx-blue [&_a]:underline [&_a]:underline-offset-2"
      dangerouslySetInnerHTML={{
        __html: UtilityService.sanitizeHTMLWithAllowedTags(html, BLOCKQUOTE_ALLOWED_TAGS),
      }}
    />
  );
};

type PostsIndexData = { posts: ViewEntry[] };

const fetchJson = async <T,>(url: string): Promise<T> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
};

const SOURCE_TYPE_KEYS: ("ALL" | SourceType)[] = ["ALL", "discography", "live", "liveItem"];

const CATEGORY_KEYS: ("ALL" | PostCategory)[] = ["ALL", "本人", "公式", "メディア", "その他"];

const MEDIA_KEYS: ("ALL" | Platform)[] = ["ALL", "x", "instagram"];

const PAGE_SIZE = 20;

const PostsPage: React.FC = () => {
  const t = usePageDict(postsDict);
  const { common } = useDict();
  const { theme } = useTheme();
  const [data, setData] = useState<PostsIndexData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sourceType, setSourceType] = useState<"ALL" | SourceType>("ALL");
  const [category, setCategory] = useState<"ALL" | PostCategory>("ALL");
  const [media, setMedia] = useState<"ALL" | Platform>("ALL");
  const [year, setYear] = useState<string>("ALL");
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // 横断検索からの ?q= を検索欄に反映する(マウント後に読むので静的HTMLとは食い違わない)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) setQuery(q);
  }, []);

  useEffect(() => {
    fetchJson<{ posts: PostEntry[] }>("/static/data/posts-index.json")
      .then((d) => setData({ posts: prepareEntries(d.posts) }))
      .catch((e) => setError(String(e)));
  }, []);

  const years = useMemo(() => {
    if (!data) return [];
    const set = new Set<string>();
    for (const p of data.posts) {
      if (p.postedAt) set.add(p.postedAt.slice(0, 4));
    }
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [data]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.posts.filter((p) => {
      if (media !== "ALL" && p.platform !== media) return false;
      if (sourceType !== "ALL" && p.sourceType !== sourceType) return false;
      if (category !== "ALL" && p.category !== category) return false;
      if (year !== "ALL" && p.postedAt?.slice(0, 4) !== year) return false;
      if (q && !p.sourceTitle.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data, media, sourceType, category, year, query]);

  // ネタバレの同意(LIVE ごと)。LIVE 一覧・ツアーのページと同じ sessionStorage のキーを読む
  const [ackedTours, setAckedTours] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!data) return;
    const acked = new Set<string>();
    for (const p of data.posts) {
      if (!p.liveUuid || acked.has(p.liveUuid)) continue;
      try {
        if (window.sessionStorage.getItem(spoilerStorageKey(p.liveUuid)) === "1") acked.add(p.liveUuid);
      } catch {
        // 読めない時は同意していない扱い
      }
    }
    setAckedTours(acked);
  }, [data]);
  const acceptTour = (liveUuid: string) => {
    setAckedTours((prev) => new Set(prev).add(liveUuid));
    try {
      window.sessionStorage.setItem(spoilerStorageKey(liveUuid), "1");
    } catch {
      // 覚えられなくても、この一覧では表示する
    }
  };
  /** Instagram の LIVE の投稿を、今ここで見せてよいか */
  const spoilerState = (p: ViewEntry): "open" | "hidden" | "nodata" => {
    if (p.platform !== "instagram" || p.sourceType === "discography") return "open";
    if (!p.liveUuid || !p.tourDates) return "nodata";
    if (!isOngoing(p.tourDates)) return "open";
    return ackedTours.has(p.liveUuid) ? "open" : "hidden";
  };

  const visiblePosts = filtered.slice(0, visibleCount);

  const resetPaging = () => setVisibleCount(PAGE_SIZE);

  // 既定では事前取得済みのblockquoteを軽量表示し、widgets.jsのiframeは
  // ユーザーが個別に切り替えた投稿だけ読み込む(1000件超えるため全件iframe化は重い)。
  // キーは "sourceType-id-index" にして、同一ツイートが複数箇所に埋め込まれて
  // idが重複するケース(実データに存在)でも他の投稿と状態が混線しないようにする。
  const [iframeKeys, setIframeKeys] = useState<Set<string>>(new Set());
  const [loadedIframeKeys, setLoadedIframeKeys] = useState<Set<string>>(new Set());
  const toggleIframe = (key: string) => {
    setIframeKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
        setLoadedIframeKeys((loaded) => {
          const l = new Set(loaded);
          l.delete(key);
          return l;
        });
      } else {
        next.add(key);
        trackEvent("posts_iframe_toggle", { category: "engagement", label: key });
      }
      return next;
    });
  };
  const markIframeLoaded = (key: string) => {
    setLoadedIframeKeys((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  return (
    <Layout title={t.title}>
      <main className="container mx-auto px-3 sm:px-4 py-4 max-w-2xl text-bx-ink">
        <header className="mb-4">
          <Kicker color="text-bx-blue">POSTS</Kicker>
          <h1 className="text-2xl sm:text-3xl font-bold mb-1 tracking-tight text-bx-ink">
            {t.title}
          </h1>
          <p className="text-xs text-bx-ink3 leading-relaxed">
            {t.lead}
          </p>
        </header>

        {error && (
          <p className="text-sm text-red-400 mb-4">{common.loadError(error)}</p>
        )}

        {!data && !error && (
          <p className="text-xs text-bx-ink3 mb-4">{common.loading}</p>
        )}

        {data && (
          <>
            {/* フィルタ */}
            <div className="sticky top-0 z-20 -mx-3 sm:-mx-4 px-3 sm:px-4 py-2 bg-bx-bg/90 backdrop-blur border-b border-bx-line space-y-2 mb-4">
              <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t.mediaAria}>
                {MEDIA_KEYS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={media === k}
                    onClick={() => {
                      setMedia(k);
                      resetPaging();
                      trackFilterChange("posts", "media", k);
                    }}
                    className={`px-3 py-1.5 text-xs rounded-full border transition-colors ${
                      media === k
                        ? "bg-bx-yellow text-bx-bg border-bx-yellow"
                        : "bg-bx-surface/5 text-bx-ink border-bx-line hover:border-bx-blue"
                    }`}
                  >
                    {k === "ALL" ? common.relatedMedia.all : common.relatedMedia[k]}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t.sourceAria}>
                {SOURCE_TYPE_KEYS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={sourceType === k}
                    onClick={() => {
                      setSourceType(k);
                      resetPaging();
                      trackFilterChange("posts", "source_type", k);
                    }}
                    className={`px-3 py-1.5 text-xs rounded-full border transition-colors ${
                      sourceType === k
                        ? "bg-bx-blue text-bx-bg border-bx-blue"
                        : "bg-bx-surface/5 text-bx-ink border-bx-line hover:border-bx-blue"
                    }`}
                  >
                    {t.sources[k]}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t.categoryAria}>
                {CATEGORY_KEYS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={category === k}
                    onClick={() => {
                      setCategory(k);
                      resetPaging();
                      trackFilterChange("posts", "category", k);
                    }}
                    className={`px-3 py-1.5 text-xs rounded-full border transition-colors ${
                      category === k
                        ? "bg-bx-yellow text-bx-bg border-bx-yellow"
                        : "bg-bx-surface/5 text-bx-ink border-bx-line hover:border-bx-blue"
                    }`}
                  >
                    {t.categories[k]}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={year}
                  onChange={(e) => {
                    setYear(e.target.value);
                    resetPaging();
                  }}
                  className="px-2 py-1.5 text-xs rounded-md border border-bx-line bg-bx-surface/5 text-bx-ink"
                >
                  <option value="ALL">{t.allYears}</option>
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {t.year(y)}
                    </option>
                  ))}
                </select>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    resetPaging();
                  }}
                  placeholder={t.searchPlaceholder}
                  className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-md border border-bx-line bg-bx-surface/5 text-bx-ink"
                />
              </div>
              <p className="text-[11px] text-bx-ink3">{t.count(filtered.length)}</p>
            </div>

            {/* 一覧 */}
            {filtered.length === 0 ? (
              <p className="text-sm text-bx-ink3 py-8 text-center">
                {t.empty}
              </p>
            ) : (
              <ul className="space-y-4">
                {visiblePosts.map((p) => {
                  const key = p.key;
                  const showIframe = iframeKeys.has(key);
                  const iframeLoaded = loadedIframeKeys.has(key);
                  return (
                    <li
                      key={key}
                      className="rounded-lg border border-bx-line bg-bx-surface/5 p-3"
                    >
                      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                        <Link
                          to={p.sourceSlug}
                          className="text-xs font-bold text-bx-blue hover:underline truncate"
                        >
                          {p.sourceTitle}
                        </Link>
                        <span className="flex-shrink-0 flex items-center gap-1.5">
                          {p.postedAt && (
                            <span className="text-[10px] text-bx-ink3 tabular-nums">
                              {p.postedAt}
                            </span>
                          )}
                          {/* ネタバレを隠している間は、分類(本人など)も投稿者の手がかりになるので出さない */}
                          {spoilerState(p) === "open" && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              p.category === "本人"
                                ? "bg-bx-yellow text-bx-bg"
                                : p.category === "公式" || p.category === "メディア"
                                ? "bg-bx-blue text-bx-bg"
                                : "border border-bx-line text-bx-ink3"
                            }`}
                          >
                            {t.categories[p.category]}
                          </span>
                          )}
                        </span>
                      </div>

                      {p.platform === "instagram" && p.instagram ? (
                        (() => {
                          const state = spoilerState(p);
                          if (state === "nodata") {
                            return <p className="text-xs text-bx-ink3">{t.spoilerNoData}</p>;
                          }
                          if (state === "hidden") {
                            return (
                              <div className="text-xs text-bx-ink2">
                                <p>{t.spoilerHidden}</p>
                                <button
                                  type="button"
                                  onClick={() => acceptTour(p.liveUuid!)}
                                  className="mt-2 rounded-full border border-bx-line px-3 py-1 text-[11px] font-bold text-bx-ink hover:border-bx-ink3"
                                >
                                  {t.spoilerShow}
                                </button>
                              </div>
                            );
                          }
                          return <InstagramPost post={p.instagram} label={null} stateKey={key} bare />;
                        })()
                      ) : (
                        <>
                        {showIframe ? (
                          <>
                            {/* 読み込み完了までは通常フローでスケルトンを表示し、
                                下の投稿と重ならないようにする(絶対配置にしない)。
                                tweets.tsx と同じ方式。 */}
                            <div
                              className={
                                iframeLoaded
                                  ? "hidden"
                                  : "animate-pulse space-y-2 p-3 border border-bx-line rounded-lg bg-bx-surface/5"
                              }
                            >
                              <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-full bg-bx-surface/10" />
                                <div className="flex-1 space-y-1.5">
                                  <div className="h-2.5 bg-bx-surface/10 rounded w-1/3" />
                                  <div className="h-2.5 bg-bx-surface/10 rounded w-1/4" />
                                </div>
                              </div>
                              <div className="h-2.5 bg-bx-surface/10 rounded" />
                              <div className="h-2.5 bg-bx-surface/10 rounded w-5/6" />
                            </div>
                            <div className={iframeLoaded ? "" : "invisible h-0 overflow-hidden"}>
                              <Tweet
                                tweetId={p.id}
                                options={{ theme }}
                                onLoad={() => markIframeLoaded(key)}
                              />
                            </div>
                          </>
                        ) : (
                          <StaticPostPreview html={p.html} />
                        )}

                        <button
                          type="button"
                          onClick={() => toggleIframe(key)}
                          className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-full bg-bx-blue text-bx-bg hover:opacity-90 transition-opacity"
                        >
                          {showIframe ? t.showLight : t.showEmbed}
                        </button>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {visibleCount < filtered.length && (
              <div className="flex justify-center mt-6">
                <button
                  type="button"
                  onClick={() => setVisibleCount((v) => v + PAGE_SIZE)}
                  className="px-6 py-2 text-sm font-bold rounded-lg border border-bx-line hover:border-bx-blue transition-colors"
                >
                  {common.showMore(filtered.length - visibleCount)}
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </Layout>
  );
};

export default PostsPage;

export const Head: HeadFC<object, { lang?: string }> = ({ pageContext }) => {
  const lang = isSiteLang(pageContext?.lang) ? pageContext.lang : DEFAULT_LANG;
  const t = pageDictFor(postsDict, lang);
  return (
    <SEO
      title={t.title}
      description={t.metaDescription}
      path="/posts/"
      lang={lang}
      jsonLd={buildBreadcrumbList([
        { name: getDict(lang).site.breadcrumbHome, path: localizePath("/", lang) },
        { name: t.title, path: localizePath("/posts/", lang) },
      ])}
    />
  );
};
