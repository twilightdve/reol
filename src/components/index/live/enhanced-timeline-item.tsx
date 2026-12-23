import React, { useState, useCallback, useEffect, useContext } from "react";
import { Timeline } from "flowbite-react";
import { useStaticQuery, graphql } from "gatsby";
import { LangLink, useDict, useSiteLang } from "../../../i18n/site/SiteLangContext";
import ShareButtons from "../../modules/ShareButtons";
import { shareUrlFor } from "../../../utils/share";
import { LiveInfo, MergedLiveItem } from "../../../types/live";
import { FaCalendarAlt } from "react-icons/fa";
import { GoListUnordered, GoLinkExternal } from "react-icons/go";
import { FiCopy, FiCheck } from "react-icons/fi";
import { useColorPalette } from "../../../hooks/useColorPalette";
import RelatedPosts from "../../modules/RelatedPosts";
import PlayerSlot from "../../player/PlayerSlot";
import { useCollectionOwned } from "../../../hooks/useCollectionOwned";
import { supabase } from "../../../lib/supabase";
import {
  timelineItemTheme,
  timelinePointTheme,
  timelineContentTheme,
} from "./enhanced-live";
import CheckToggle from "../../collection/CheckToggle";
import { ExpandMark } from "../../redesign";
import SetlistRows from "./SetlistRows";
import ReportLinks from "./ReportLinks";
import OfficialSiteCard from "./OfficialSiteCard";
import { splitOfficial } from "../../../utils/officialSite";
import { useTheme } from "../../../hooks/useTheme";
import { tourTitleColor, isOngoing, isUpcoming, spoilerStorageKey as toSpoilerKey } from "../../../utils/liveTour";
import { showDatesAndPlaces, tourDates } from "../../../utils/tourSetlists";
import { LiveListStateContext } from "../../../utils/liveListState";

type Props = {
  live: LiveInfo;
};

// live/live_itemの「youtube」列は動画IDとプレイリストIDを共存させている。
// YouTubeの動画IDは常に11文字、プレイリストIDはPL/UU/OLAK5uy_等の
// プレフィックス付きでそれより長いため、長さで判定する。
const isYoutubePlaylistId = (id: string | null | undefined): boolean =>
  !!id && id.length !== 11;

// セットカードコンポーネント
type SetCardProps = {
  setlist: MergedLiveItem;
  liveTitle: string;
  index: number;
  isSetExpanded: boolean;
  /** この公演の関連ポストを出すか(複数公演の LIVE だけ) */
  showPosts: boolean;
  songSlugByUuid: { byUuid: Map<string, string>; byName: Map<string, string> };
  onToggleExpand: (e: React.MouseEvent) => void;
};

const SetCard: React.FC<SetCardProps> = ({ setlist, liveTitle, index, isSetExpanded, showPosts, songSlugByUuid, onToggleExpand }) => {
  const t = useDict().live;
  const tShow = useDict().show;
  const lang = useSiteLang();
  // コレクション台帳(参戦済み記録、localStorage完結)。DISCOGRAPHYの
  // 所有/視聴済みとは別の記録(namespace="attended")なので混ざらない。
  const { owned: attended, mounted, toggle } = useCollectionOwned("attended");
  const isAttended = mounted && attended.has(setlist.liveItemUuid);
  // この公演の関連ポスト。複数公演の LIVE だけ(1 公演だけの LIVE は、投稿を LIVE の側にまとめて出している)
  const posts = showPosts ? setlist.posts ?? [] : [];
  const hasSetlist = !!setlist.setList && setlist.setList.length > 0;

  // 先の公演は「参戦予定」と出す。今日の日付で変わるので、静的 HTML と揃うようマウント後に決める
  const isPlanned = mounted && isUpcoming(setlist.date);

  // 「N人が参戦済み」の集計表示。この公演を展開した時だけ取得する。個人の特定はできない集計値のみ。
  const [attendedCount, setAttendedCount] = useState<number | null>(null);
  useEffect(() => {
    if (!isSetExpanded || attendedCount !== null || !supabase) return;
    supabase
      .rpc("get_collection_count", { p_namespace: "attended", p_item_uuid: setlist.liveItemUuid })
      .then(({ data, error }: { data: number | null; error: unknown }) => {
        if (!error && typeof data === "number") setAttendedCount(data);
      });
  }, [isSetExpanded, attendedCount, setlist.liveItemUuid]);

  // セットリストのクリップボードコピー
  const [setlistCopied, setSetlistCopied] = useState(false);
  const handleCopySetlist = (e: React.MouseEvent) => {
    e.stopPropagation();
    const lines = (setlist.setList ?? []).map((song, i) => {
      const name = (song.liveItemSongName ?? "")
        .replace(/<br\s*\/?>/gi, " / ")
        .trim();
      return `${i + 1}. ${name}`;
    });
    const title = setlist.liveItemName
      ? `${liveTitle} ${setlist.liveItemName}`
      : liveTitle;
    const text = [
      t.setlistCopyTitle(title),
      ...lines,
      "",
      `https://reol.twilightea.com/live/${setlist.slug}/`,
    ].join("\n");
    navigator.clipboard.writeText(text).then(() => {
      setSetlistCopied(true);
      setTimeout(() => setSetlistCopied(false), 2000);
    });
  };

  return (
    <li
      id={`live-item-${setlist.slug}`}
      data-live-anchor
      // ライヴ同士の仕切り(実線)と見分けるため、ライヴの中の区切りは点線にする。最後の公演の下はライヴの仕切りに任せる
      className="scroll-mt-24 border-b border-dashed border-bx-line last:border-b-0"
      onClick={(e) => e.stopPropagation()}
    >
      {/* セットリストヘッダー */}
      <div
        className="group/set flex items-start justify-between gap-3 py-3 text-sm cursor-pointer"
        onClick={onToggleExpand}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-bold text-bx-ink flex-shrink-0">
              {setlist.date
                ? setlist.date
                    .split("-")
                    .slice(1)
                    .map((n, i) => (i === 0 ? String(parseInt(n, 10)) : n))
                    .join("/")
                : `Set ${index + 1}`}
            </span>
            <span className="truncate text-sm font-semibold text-bx-ink transition-colors group-hover/set:text-bx-blueLight">
              {setlist.liveItemName || setlist.place || `Set ${index + 1}`}
            </span>
          </div>
          <CheckToggle
            checked={isAttended}
            onToggle={() => toggle(setlist.liveItemUuid)}
            label={isPlanned ? t.markPlanned : t.markAttended}
            checkedLabel={isPlanned ? t.planned : t.attended}
            uncheckTitle={isPlanned ? t.unmarkPlanned : t.unmarkAttended}
            className="mt-1.5"
          />
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {(hasSetlist || posts.length > 0) && (
            <span className="flex items-center gap-1.5 text-xs font-medium text-bx-ink3 transition-colors group-hover/set:text-bx-ink">
              {!isSetExpanded && hasSetlist && <span>{t.songCount(setlist.setList.length)}</span>}
              <ExpandMark open={isSetExpanded} />
            </span>
          )}
          <LangLink
            to={`/live/${setlist.slug}/`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 text-xs font-extrabold flex-shrink-0 rounded-full px-2.5 py-1 border border-bx-yellow text-bx-yellow hover:bg-bx-yellow hover:text-bx-bg transition-colors"
            title={t.detailTitle}
          >
            {t.detail}
          </LangLink>
        </div>
      </div>

      {/* Set 内容（展開時） */}
      {isSetExpanded && (
        <div
          className="pb-5 pt-1 sm:pl-9"
          onClick={(e) => e.stopPropagation()}
        >
          {setlist.youtubeVideoId && (
            <PlayerSlot
              {...(isYoutubePlaylistId(setlist.youtubeVideoId)
                ? { list: setlist.youtubeVideoId }
                : { videoId: setlist.youtubeVideoId })}
              title={setlist.liveItemName ? `${liveTitle} ${setlist.liveItemName}` : liveTitle}
              className="mb-3 rounded-lg border border-bx-line"
            />
          )}
          {attendedCount !== null && attendedCount > 0 && (
            <p className="text-xs text-bx-ink3 mb-2">{isPlanned ? t.plannedCount(attendedCount) : t.attendedCount(attendedCount)}</p>
          )}
          {/* Setlist */}
          <div className="mb-3">
            <div className="flex items-center justify-between pb-3">
              <h5 className="text-sm font-bold text-bx-ink">
                {t.setlist}
              </h5>
              {setlist.setList && setlist.setList.length > 0 && (
                <button
                  type="button"
                  onClick={handleCopySetlist}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-bx-ink2 hover:text-bx-blue transition-colors flex-shrink-0"
                >
                  {setlistCopied ? (
                    <>
                      <FiCheck className="w-3.5 h-3.5" />
                      {t.copied}
                    </>
                  ) : (
                    <>
                      <FiCopy className="w-3.5 h-3.5" />
                      {t.copy}
                    </>
                  )}
                </button>
              )}
            </div>
            {setlist.setList && setlist.setList.length > 0 ? (
              <SetlistRows
                dashed
                showTitle={setlist.liveItemName ? `${liveTitle} ${setlist.liveItemName}` : liveTitle}
                rows={setlist.setList.map((song, songIndex) => {
                  const slug =
                    (song.songUuid
                      ? songSlugByUuid.byUuid.get(song.songUuid)
                      : undefined) ??
                    (song.liveItemSongName
                      ? songSlugByUuid.byName.get(song.liveItemSongName)
                      : undefined);
                  const linkable =
                    song.songUuid !== undefined && song.songUuid !== null;
                  return {
                    key: song.liveItemSongUuid ?? String(songIndex),
                    name: song.liveItemSongName ?? "",
                    isSegment: song.type === "segment",
                    href: linkable
                      ? slug
                        ? `/songs/${slug}/`
                        : `/songs/stats/?songUuid=${song.songUuid}#song-${song.songUuid}`
                      : undefined,
                    hrefIsStats: linkable && !slug,
                    videoId: song.youtubeVideoId,
                  };
                })}
              />
            ) : (
              <p className="text-xs text-bx-ink2">
                {t.noSetlist}
              </p>
            )}
            {posts.length > 0 && (
              <div className="mt-5">
                <h5 className="pb-3 text-sm font-bold text-bx-ink">{t.relatedPosts}</h5>
                <RelatedPosts
                  parentId={setlist.liveItemUuid}
                  reference={{ kind: "live", date: setlist.date }}
                  posts={posts.map((post) => ({
                    rowUuid: post.liveItemPostUuid,
                    id: post.liveItemPostId,
                    html: post.liveItemPostHTML,
                  }))}
                />
              </div>
            )}
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
              <LangLink
                to={`/live/${setlist.slug}/`}
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full bg-bx-yellow text-bx-bg transition-opacity hover:opacity-90"
              >
                {t.toShowPage}
                <GoLinkExternal className="text-[10px]" />
              </LangLink>
              {/* 共有(plan/82)。一覧の # ではなく公演ページの URL を共有する(X のカードに公演ごとの画像が出る) */}
              <ShareButtons
                url={shareUrlFor(`/live/${setlist.slug}/`, lang)}
                text={tShow.shareText(setlist.liveItemName ? `${liveTitle} ${setlist.liveItemName}` : liveTitle)}
                contentType="live_item"
                itemId={setlist.slug}
                fromList
              />
            </div>
          </div>
        </div>
      )}
    </li>
  );
};

SetCard.displayName = 'SetCard';

const EnhancedLiveTimelineItem: React.FC<Props> = React.memo(({ live }) => {
  const t = useDict().live;
  const tTour = useDict().tour;
  const tShare = useDict().share;
  const tCommon = useDict().common;
  // 公式サイト(reol.jp)の記事は「公式情報」、それ以外は LIVE REPORT に分ける
  const { official: officialReports, others: mediaReports } = splitOfficial(live.reports ?? [], (r) => r.liveReportUrl);
  const lang = useSiteLang();
  const { theme } = useTheme();
  // ワンマンは題名を公演の色にして見分ける(種類はシートの type 列のまま)。
  // 文字の印や線は付けない(2026-11-19 ユーザー判断)。読み上げにだけ「ワンマン」を伝える
  const isOneman = live.type === "oneman";
  // 色が無い・地色に溶ける公演は公式の青にする
  const onemanColor = isOneman ? tourTitleColor(live.themeColorPrimary, live.themeColorSecondary, theme) : null;
  const titleColorClass = isOneman ? (onemanColor ? "" : "text-bx-blue") : "text-bx-ink";
  const titleStyle = onemanColor ? { color: onemanColor } : undefined;
  const onemanBadge = isOneman && <span className="sr-only">{t.onemanBadge}</span>;
  const [isExpand, setIsExpand] = useState(false);
  // 公演が 2 つ以上ある LIVE は、展開前にも各公演の日付と会場を出す(2026-12-23 ユーザー指定)
  const collapsedShows = React.useMemo(
    () => ((live.items?.length ?? 0) >= 2 ? showDatesAndPlaces(live.items) : []),
    [live.items]
  );
  const [expandedSets, setExpandedSets] = useState<Set<number>>(new Set());

  // 1公演だけのライヴは、展開前のカードにも参戦済みのチェックを出す(2026-10-21 ユーザー指定)。
  // 公演の中のチェック(SetCard)と同じ記録なので、どちらで押しても同じ。
  const onlyItemUuid = live.items?.length === 1 ? live.items[0].liveItemUuid : null;
  const { owned: attended, mounted: attendedMounted, toggle: toggleAttended } = useCollectionOwned("attended");
  const isOnlyItemAttended = !!onlyItemUuid && attendedMounted && attended.has(onlyItemUuid);
  const isOnlyItemPlanned = !!onlyItemUuid && attendedMounted && isUpcoming(live.items?.[0]?.date);

  // セットリスト曲から楽曲詳細ページ(/songs/<slug>/)へリンクするための songUuid → slug 解決マップ。
  // ページは songStats(代表曲のみ)にしか存在しないため、discographyの全曲(重複あり)
  // ではなく songStats から解決する。songUuid が代表曲と一致しない重複データの場合に
  // 備えて曲名でのフォールバックも用意する(gatsby-node.tsのページ生成側と同じ方針)。
  const songSlugData = useStaticQuery(graphql`
    query LiveItemSongSlugMap {
      songStats {
        songStats {
          songUuid
          slug
          songName
        }
      }
    }
  `);
  const songSlugByUuid = React.useMemo(() => {
    const map = new Map<string, string>();
    const byName = new Map<string, string>();
    const stats = songSlugData?.songStats?.songStats ?? [];
    for (const song of stats) {
      if (song?.songUuid && song?.slug) {
        map.set(song.songUuid, song.slug);
      }
      if (song?.songName && song?.slug) {
        byName.set(song.songName, song.slug);
      }
    }
    return { byUuid: map, byName };
  }, [songSlugData]);

  // カラーパレットフック。行に色は付けなくなった(plan/71)ので、読み込み中かどうかだけ使う
  const { isLoading } = useColorPalette({
    title: live.title,
    autoApply: true,
    prefix: `live-${live.liveUuid}`,
    themeColorPrimary: live.themeColorPrimary,
    themeColorSecondary: live.themeColorSecondary,
  });

  // 動的なテーマ（メモ化）
  const dynamicTimelineItemTheme = React.useMemo(
    () => ({
      root: {
        horizontal: "relative mb-1 sm:mb-0",
        vertical: "mb-1 ml-6",
      },
      content: {
        root: timelineContentTheme.root,
        body: timelineContentTheme.body,
        time: timelineContentTheme.time,
        title: timelineContentTheme.title,
      },
      point: timelinePointTheme,
    }),
    []
  );

  const handleTitleClick = useCallback(() => {
    setIsExpand((prev) => !prev);
  }, []);
  // LIVE を初めて開いた時は、日付がいちばん早い公演のセトリを開いておく(1 公演だけの LIVE はその公演)。
  // 読み込み時に全 LIVE 分を開くと参戦数の問い合わせが LIVE の数だけ走るので、開いた時に決める。
  // 公演へのリンク(#live-item-…)で開いた時は、その公演だけを開く
  const firstItemIndex = React.useMemo(() => {
    const items = live.items ?? [];
    if (items.length === 0) return -1;
    return items.reduce((best, it, i) => (it.date.localeCompare(items[best].date) < 0 ? i : best), 0);
  }, [live.items]);
  const openedOnce = React.useRef(false);
  useEffect(() => {
    if (!isExpand || openedOnce.current) return;
    openedOnce.current = true;
    if (firstItemIndex < 0) return;
    setExpandedSets((prev) => (prev.size > 0 ? prev : new Set([firstItemIndex])));
  }, [isExpand, firstItemIndex]);
  // 詳細ページから戻った時は、開いていた LIVE と公演を開き直す(一覧の状態: utils/liveListState)。
  // 静的 HTML と最初の描画を揃えるため、マウント後に開く
  const listState = useContext(LiveListStateContext);
  useEffect(() => {
    const sets = listState?.restored?.open[live.slug];
    if (!sets) return;
    openedOnce.current = true;
    setIsExpand(true);
    setExpandedSets(new Set(sets));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const reportedOnce = React.useRef(false);
  useEffect(() => {
    // マウント直後(閉じた初期値)は知らせない。戻す前の状態を消さないため
    if (!reportedOnce.current) {
      reportedOnce.current = true;
      return;
    }
    listState?.report(live.slug, isExpand ? Array.from(expandedSets) : null);
  }, [isExpand, expandedSets, listState, live.slug]);
  // 印のボタン。親の行にも onClick があるので、伝えずにここで1回だけ切り替える
  const handleToggleButton = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setIsExpand((prev) => !prev);
  }, []);

  // ツアー全体のサムネイル/埋め込みはliveのyoutubeVideoId(専用列)を使う。
  // 各公演(SetCard)側は個別にlive_itemのyoutubeVideoIdを参照する(別値)。
  const youtubeVideoId = live.youtubeVideoId ?? null;
  // YouTube が無い時だけ、公式サイトの OGP 画像をサムネイルにする(読めなければ出さない)
  const [ogThumbFailed, setOgThumbFailed] = useState(false);
  const ogThumb = !youtubeVideoId && !ogThumbFailed ? live.siteOgImage ?? null : null;

  // 開催中ツアー判定: 既に開始済み（過去/当日に公演あり）かつ未完了（今日以降にも公演あり）の場合のみ
  // ネタバレ警告対象とする。すべての公演が未来日のみのツアーはネタバレ要素が無いので対象外。
  const isOngoingTour = React.useMemo(
    () => isOngoing(tourDates(live)),
    [live.date, live.items]
  );

  const spoilerStorageKey = toSpoilerKey(live.liveUuid);
  const [spoilerAck, setSpoilerAck] = useState(false);
  // 初期マウント時に sessionStorage から同意状態を復元
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if (window.sessionStorage.getItem(spoilerStorageKey) === "1") {
        setSpoilerAck(true);
      }
    } catch {
      // ignore
    }
  }, [spoilerStorageKey]);

  const acceptSpoiler = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      setSpoilerAck(true);
      try {
        window.sessionStorage.setItem(spoilerStorageKey, "1");
      } catch {
        // ignore
      }
    },
    [spoilerStorageKey]
  );

  // ディープリンク: location.hash が このライブ/セットを指していれば自動展開
  const applyDeepLink = useCallback(
    (raw: string) => {
      if (!raw) return;
      // live-{slug}
      if (raw === `live-${live.slug}`) {
        setIsExpand(true);
        return;
      }
      // live-item-{liveItem.slug}
      const m = raw.match(/^live-item-([a-z0-9-]+)$/);
      if (m) {
        const slug = m[1];
        const idx = (live.items ?? []).findIndex((it) => it.slug === slug);
        if (idx >= 0) {
          setIsExpand(true);
          setExpandedSets((prev) => {
            const ns = new Set(prev);
            ns.add(idx);
            return ns;
          });
        }
      }
    },
    [live.slug, live.items]
  );

  // 初回マウント時(他ページからの遷移・直リンク)は location.hash から判定
  useEffect(() => {
    if (typeof window === "undefined") return;
    applyDeepLink(window.location.hash.replace("#", ""));
  }, [applyDeepLink]);

  // 同一ページ内でのハッシュリンク(例: /live/ 上部の「直近の開催予定」バナー)は
  // client-side router がこのコンポーネントを再マウントしないため、上のuseEffectが
  // 発火しない。そのケースは "live-deep-link" カスタムイベントで直接通知してもらう。
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail) applyDeepLink(detail);
    };
    window.addEventListener("live-deep-link", handler);
    return () => window.removeEventListener("live-deep-link", handler);
  }, [applyDeepLink]);

  if (isLoading) {
    return (
      <Timeline.Item theme={dynamicTimelineItemTheme}>
        <Timeline.Point theme={timelinePointTheme} />
        <Timeline.Content>
          <div className="p-4 text-bx-ink3">Loading...</div>
        </Timeline.Content>
      </Timeline.Item>
    );
  }

  return (
    <div id={`live-${live.slug}`} data-live-anchor className="scroll-mt-24 border-b border-bx-line">
      <div
        className="group relative w-full cursor-pointer py-4 sm:py-5"
          onClick={handleTitleClick}
        >
          <div className="w-full">
            {!isExpand ? (
              // 折りたたみ時：コンパクトなレイアウト
              <div className="flex items-start gap-3">
                {youtubeVideoId && !isYoutubePlaylistId(youtubeVideoId) ? (
                  <img
                    src={`https://i.ytimg.com/vi/${youtubeVideoId}/mqdefault.jpg`}
                    alt=""
                    loading="lazy"
                    className="w-12 h-12 flex-shrink-0 object-cover rounded bg-bx-surface/5"
                  />
                ) : youtubeVideoId ? (
                  <div
                    className="w-12 h-12 flex-shrink-0 rounded bg-bx-surface/5 flex items-center justify-center text-bx-ink3"
                    title={t.youtubePlaylist}
                  >
                    <GoListUnordered className="text-lg" aria-hidden="true" />
                  </div>
                ) : ogThumb ? (
                  <img
                    src={ogThumb}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setOgThumbFailed(true)}
                    className="w-12 h-12 flex-shrink-0 object-cover rounded bg-bx-surface/5"
                  />
                ) : null}
                <div className={`flex-1 min-w-0 flex justify-between gap-3 ${collapsedShows.length > 0 ? "items-start" : "items-center"}`}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="text-xs font-medium text-bx-ink2">
                        {live.date?.replaceAll("-", "/")}
                      </span>
                      {onemanBadge}
                      {isOngoingTour && (
                        <span
                          className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: "#FEF3C7",
                            color: "#92400E",
                            border: "1px solid #F59E0B",
                          }}
                          title={t.spoilerBadgeTitle}
                        >
                          {t.spoilerBadge}
                        </span>
                      )}
                    </div>

                    <h3 className={`text-sm sm:text-base font-bold leading-tight transition-colors ${titleColorClass} ${isOneman ? "group-hover:opacity-80" : "group-hover:text-bx-blueLight"}`} style={titleStyle}>
                      {live.title}
                    </h3>
                    {collapsedShows.length > 0 && (
                      <ul className="mt-2 grid gap-x-6 gap-y-1 text-xs leading-snug text-bx-ink2 sm:grid-cols-2">
                        {collapsedShows.map(({ date, place }) => (
                          <li key={`${date}|${place}`} className="flex min-w-0 gap-2">
                            <span className="flex-shrink-0 tabular-nums text-bx-ink3">{date.replaceAll("-", "/")}</span>
                            <span className="min-w-0 break-words">{place}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {/* 参戦済みの記録(1公演だけの時。2026-10-21 ユーザー指定) */}
                    {onlyItemUuid && (
                      <CheckToggle
                        checked={isOnlyItemAttended}
                        onToggle={() => toggleAttended(onlyItemUuid)}
                        label={isOnlyItemPlanned ? t.markPlanned : t.markAttended}
                        checkedLabel={isOnlyItemPlanned ? t.planned : t.attended}
                        uncheckTitle={isOnlyItemPlanned ? t.unmarkPlanned : t.unmarkAttended}
                        className="mt-2"
                      />
                    )}
                  </div>

                  {/* 右端は、開く操作だけ。公演の数を添えて、「＋」で何が開くか分かるようにする(1公演の時も出す) */}
                  {/* 行のどこを押しても開く(親の onClick)。ボタンは読み上げとキーボードのため */}
                  <button
                    type="button"
                    onClick={handleToggleButton}
                    className="flex flex-shrink-0 items-center gap-1.5 py-1.5 pl-1.5 text-xs font-medium text-bx-ink3 transition-colors group-hover:text-bx-ink"
                    aria-expanded={false}
                    aria-label={t.expand}
                  >
                    {(live.items?.length ?? 0) > 0 && <span>{t.showCount(live.items?.length ?? 0)}</span>}
                    <ExpandMark open={false} />
                  </button>
                </div>
              </div>
            ) : (
              // 展開時：従来のレイアウト。右上に、閉じられることを示す「−」
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                <Timeline.Time
                  theme={{
                    time: "mb-2 text-xs sm:text-sm font-medium leading-none tracking-wider text-bx-ink2",
                  }}
                >
                  {live.date?.replaceAll("-", "/")}
                  {onemanBadge}
                </Timeline.Time>

                <Timeline.Title
                  theme={{
                    title: `flex flex-col font-semibold`,
                  }}
                >
                  <div className="flex items-center gap-1 mb-0">
                    <FaCalendarAlt className="w-4 h-4 flex-shrink-0 text-bx-ink2" />
                    <h3 className={`text-base sm:text-lg font-bold leading-tight ${titleColorClass}`} style={titleStyle}>
                      {live.title}
                    </h3>
                  </div>
                </Timeline.Title>
                </div>
                <button
                  type="button"
                  onClick={handleToggleButton}
                  className="flex flex-shrink-0 items-center py-1.5 pl-1.5 text-bx-ink3 transition-colors group-hover:text-bx-ink"
                  aria-expanded={true}
                  aria-label={t.expand}
                >
                  <ExpandMark open={true} />
                </button>
              </div>
            )}
          </div>

          {/* 展開コンテンツ。公式サイトは先頭に置く */}
          {isExpand && live.siteUrl && (
            <OfficialSiteCard
              url={live.siteUrl}
              label={live.title}
              image={live.siteOgImage}
              imageWidth={live.siteOgImageWidth}
              imageHeight={live.siteOgImageHeight}
              className="mt-4"
            />
          )}
          {isExpand && youtubeVideoId && (
            <PlayerSlot
              {...(isYoutubePlaylistId(youtubeVideoId) ? { list: youtubeVideoId } : { videoId: youtubeVideoId })}
              title={live.title}
              className="mt-4 rounded-lg border border-bx-line"
            />
          )}
          {/* 公演の一覧は、折りたたみ中も HTML に出しておく(hidden で畳むだけ)。
              個別の公演ページ(/live/<slug>/)へのリンクが、開く操作をしなくても HTML にあるようにするため(plan/68)。
              セットリストの中身は、各公演を開いた時にだけ描く(SetCard)。 */}
          {live.items && live.items.length > 0 && (
            <div
              className="mt-4 transition-all duration-300 w-full"
              hidden={!isExpand}
              onClick={(e) => e.stopPropagation()}
            >
              {/* 公演が 2 つ以上ある LIVE は、ツアーのページへ(plan/80)。折りたたみ中も HTML に置く。
                  共有(plan/82)は一覧の # ではなく、ツアーページの URL(X のカードにツアーごとの画像が出る)。
                  1 公演の LIVE は、開いた公演の中の共有(公演ページの URL)だけにする */}
              {live.items.length >= 2 && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                  <ShareButtons
                    url={shareUrlFor(`/live/tour/${live.slug}/`, lang)}
                    text={tShare.tourText(live.title)}
                    contentType="tour"
                    itemId={live.slug}
                    fromList
                  />
                  <LangLink
                    to={`/live/tour/${live.slug}/`}
                    // 共有のボタンが折り返しても、「まとめ」は右端に置く
                    className="ml-auto inline-flex items-center gap-1 rounded-full border border-bx-yellow px-2.5 py-1 text-xs font-extrabold text-bx-yellow transition-colors hover:bg-bx-yellow hover:text-bx-bg"
                    title={tTour.toTourTitle}
                  >
                    {tTour.toTour}
                  </LangLink>
                </div>
              )}
              {isOngoingTour && !spoilerAck && (
                <div
                  className="rounded-lg p-4 text-center"
                  style={{
                    backgroundColor: "rgba(254, 243, 199, 0.95)",
                    border: "1px solid #F59E0B",
                    color: "#7C2D12",
                  }}
                >
                  <p className="text-sm font-bold mb-1">{t.spoilerNoticeTitle}</p>
                  <p className="text-xs leading-relaxed mb-3">
                    {t.spoilerNotice1}<br />
                    {t.spoilerNotice2}<br />
                    {t.spoilerNotice3}
                  </p>
                  <button
                    type="button"
                    onClick={acceptSpoiler}
                    className="px-4 py-2 text-xs font-bold rounded-md transition-colors"
                    style={{
                      backgroundColor: "#92400E",
                      color: "#FFFBEB",
                    }}
                  >
                    {t.showSpoiler}
                  </button>
                </div>
              )}
              <ul className="border-t border-dashed border-bx-line" hidden={isOngoingTour && !spoilerAck}>
                {live.items
                  .map((setlist, originalIndex) => ({ setlist, originalIndex }))
                  .sort((a, b) => a.setlist.date.localeCompare(b.setlist.date))
                  .map(({ setlist, originalIndex }, sortedIndex) => {
                    const isSetExpanded = expandedSets.has(originalIndex);
                    return (
                      <SetCard
                        key={originalIndex}
                        setlist={setlist}
                        liveTitle={live.title}
                        index={sortedIndex}
                        isSetExpanded={isSetExpanded}
                        showPosts={live.items.length >= 2}
                        songSlugByUuid={songSlugByUuid}
                        onToggleExpand={(e) => {
                          e.stopPropagation();
                          setExpandedSets((prev) => {
                            const newSet = new Set(prev);
                            if (newSet.has(originalIndex)) {
                              newSet.delete(originalIndex);
                            } else {
                              newSet.add(originalIndex);
                            }
                            return newSet;
                          });
                        }}
                      />
                    );
                  })}
              </ul>
            </div>
          )}
          {isExpand && (
            <>
            {/* 公式情報(reol.jp)と LIVE レポート(媒体)。公式サイトの開催案内をレポートと呼ばないよう分ける */}
            {officialReports.length > 0 && (
              <div className="mt-4 transition-all duration-300">
                <h4 className="text-sm font-bold pb-3 text-bx-ink">{tCommon.officialInfo}</h4>
                <ReportLinks reports={officialReports} />
              </div>
            )}
            {mediaReports.length > 0 && (
              <div className="mt-4 transition-all duration-300">
                <h4 className="text-sm font-bold pb-3 text-bx-ink">
                  LIVE REPORT
                </h4>
                <ReportLinks reports={mediaReports} />
              </div>
            )}

            {/* 関連ポスト */}
            {live.posts && live.posts.length > 0 && (
              <div className="mt-4 transition-all duration-300">
                <h4 className="text-sm font-bold pb-3 text-bx-ink">
                  {t.relatedPosts}
                </h4>
                <RelatedPosts
                  parentId={`${live.liveUuid}`}
                  reference={{ kind: "live", date: live.date }}
                  hideInstagram={isOngoingTour && !spoilerAck}
                  posts={live.posts.map((post) => ({
                    rowUuid: post.livePostUuid,
                    id: post.livePostId,
                    html: post.livePostHTML,
                  }))}
                />
              </div>
            )}
            </>
          )}
      </div>
    </div>
  );
});

export default EnhancedLiveTimelineItem;
