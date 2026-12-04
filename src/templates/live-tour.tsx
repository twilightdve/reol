/**
 * /live/tour/<slug>/ — ツアー・連続公演のページ(plan/80)
 *
 * 公演が 2 つ以上ある LIVE だけ、gatsby-node.ts の createPages で作る。
 * 1 公演だけの LIVE は、公演ページ(/live/<公演の slug>/)が詳細ページの役をする。
 *
 * 見た目は公演ページ(live-item.tsx)と同じ並び(ヒーロー→本編→回遊)。箱は使わず、行と罫線で組む(plan/71)。
 * 演奏された曲は、セットリストが登録されている公演だけから数える(全公演とは書かない)。
 */
import React, { useEffect, useState } from "react";
import { HeadFC, PageProps } from "gatsby";
import { GoLinkExternal } from "react-icons/go";
import Layout from "../components/modules/layout";
import SEO from "../components/SEO";
import LazyComponent from "../components/modules/LazyComponent";
import Tweets from "../components/modules/tweets";
import PlayerSlot from "../components/player/PlayerSlot";
import ReportLinks from "../components/index/live/ReportLinks";
import { splitOfficial } from "../utils/officialSite";
import { LiveReport } from "../types/live";
import { Kicker, LinkRows, LinkRow } from "../components/redesign";
import { trackEvent } from "../utils/analytics";
import { LangLink, useDict, useSiteLang } from "../i18n/site/SiteLangContext";
import { getDict } from "../i18n/site/dict";
import { DEFAULT_LANG, isSiteLang } from "../i18n/site/langs";
import { localizePath } from "../utils/i18nRoutes";
import { shareUrlFor } from "../utils/share";
import ShareButtons from "../components/modules/ShareButtons";
import { buildBreadcrumbList } from "../utils/jsonLd";
import { useTheme } from "../hooks/useTheme";
import { isOngoing, spoilerStorageKey, tourTitleColor } from "../utils/liveTour";

// live の「youtube」列は動画IDとプレイリストIDを共存させている(動画IDは常に11文字)
const isYoutubePlaylistId = (id: string | null | undefined): boolean => !!id && id.length !== 11;

export interface LiveTourPageContext {
  liveUuid: string;
  slug: string;
  title: string;
  date: string;
  siteUrl: string | null;
  themeColorPrimary: string | null;
  themeColorSecondary: string | null;
  youtubeVideoId: string | null;
  spotifyPlaylistId: string | null;
  items: { slug: string; date: string; liveItemName: string | null; place: string | null; songCount: number }[];
  /** セットリストが登録されている公演の数(演奏された曲の分母) */
  setlistShowCount: number;
  /** 演奏された曲。count は演奏された公演の数。多い順、同じ数なら最初に出てきた順 */
  songs: { name: string; slug: string | null; count: number }[];
  reports: LiveReport[];
  posts: { livePostUuid: string; livePostId: string; livePostHTML: string }[];
}

const LiveTourPage: React.FC<PageProps<object, LiveTourPageContext>> = ({ pageContext }) => {
  const dict = useDict();
  const t = dict.tour;
  const tShow = dict.show;
  const tLive = dict.live;
  const lang = useSiteLang();
  const { theme } = useTheme();
  const {
    liveUuid,
    slug,
    title,
    date,
    siteUrl,
    themeColorPrimary,
    themeColorSecondary,
    youtubeVideoId,
    spotifyPlaylistId,
    items,
    setlistShowCount,
    songs,
    reports,
    posts,
  } = pageContext;

  const tCommon = dict.common;
  // 公式サイト(reol.jp)の記事は「公式情報」、それ以外は LIVE REPORT に分ける
  const { official: officialReports, others: mediaReports } = splitOfficial(reports, (r) => r.liveReportUrl);

  const titleColor = tourTitleColor(themeColorPrimary, themeColorSecondary, theme);
  const total = items.length;
  const everyShow = songs.filter((s) => s.count === setlistShowCount);
  const someShows = songs.filter((s) => s.count < setlistShowCount);
  const onlySetlistItem = setlistShowCount === 1 ? items.find((it) => it.songCount > 0) : undefined;

  // 開催中のツアーは、LIVE 一覧と同じく、演奏された曲を同意してから出す(同意は一覧と共有)
  const dates = [date, ...items.map((it) => it.date)];
  const [ongoing, setOngoing] = useState(() => isOngoing(dates));
  const [spoilerAck, setSpoilerAck] = useState(false);
  useEffect(() => {
    setOngoing(isOngoing(dates));
    try {
      if (window.sessionStorage.getItem(spoilerStorageKey(liveUuid)) === "1") setSpoilerAck(true);
    } catch {
      // 読めない時は同意していない扱い
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveUuid]);
  const acceptSpoiler = () => {
    setSpoilerAck(true);
    try {
      window.sessionStorage.setItem(spoilerStorageKey(liveUuid), "1");
    } catch {
      // 覚えられなくても、このページでは出す
    }
  };
  const hideSongs = ongoing && !spoilerAck;

  // 公演ページのセトリ(SetlistRows)・DISCOGRAPHY の収録曲と同じ行。番号の位置に演奏した公演数を置く
  const songRow = (s: { name: string; slug: string | null; count: number }) => (
    <li key={`${s.slug ?? s.name}`} className="border-b border-bx-line">
      <div className="flex min-h-[46px] items-center gap-3 py-2.5 text-sm">
        <span className="min-w-[2.75rem] text-xs font-bold tabular-nums text-bx-ink3">
          <span aria-hidden="true">
            {s.count}/{setlistShowCount}
          </span>
          <span className="sr-only">{t.playedIn(s.count, setlistShowCount)}</span>
        </span>
        <span className="flex-1 font-medium text-bx-ink">{s.name}</span>
        {s.slug && (
          <LangLink
            to={`/songs/${s.slug}/`}
            className="inline-flex flex-shrink-0 items-center gap-1 rounded-full border border-bx-yellow px-2.5 py-1 text-xs font-extrabold text-bx-yellow transition-colors hover:bg-bx-yellow hover:text-bx-bg"
            title={tLive.songPageTitle}
          >
            {tLive.detail}
          </LangLink>
        )}
      </div>
    </li>
  );

  return (
    <Layout title={title}>
      <main className="container mx-auto max-w-3xl px-4 py-8 text-bx-ink sm:px-6">
        {/* パンくず(/live/tour/ の一覧ページは無いので LIVE まで) */}
        <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-bx-ink3">
          <LangLink to="/" className="transition-colors hover:text-bx-blue">
            HOME
          </LangLink>
          <span aria-hidden>/</span>
          <LangLink to="/live/" className="transition-colors hover:text-bx-blue">
            LIVE
          </LangLink>
          <span aria-hidden>/</span>
          <span className="text-bx-ink">{title}</span>
        </p>

        {/* ①ヒーロー。題名は公演の色(LIVE 一覧のワンマンと同じ決まり。読めない色は無彩色のまま) */}
        <header className="mb-8 mt-4">
          <Kicker color="text-bx-blue">{t.kicker}</Kicker>
          <h1
            className={`mt-3 text-2xl font-extrabold leading-tight sm:text-4xl ${titleColor ? "" : "text-bx-ink"}`}
            style={titleColor ? { color: titleColor } : undefined}
          >
            {title}
          </h1>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-bx-ink3">
            <span>{date?.replaceAll("-", "/")}</span>
            <span>{t.showsCount(total)}</span>
            {siteUrl && (
              <a
                href={siteUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent("live_tour_official_click", { category: "outbound", label: title })}
                className="inline-flex items-center gap-1 text-bx-ink2 underline underline-offset-2 transition-colors hover:text-bx-blue"
              >
                {t.official}
                <GoLinkExternal className="h-3 w-3" aria-hidden />
              </a>
            )}
          </div>
          {/* 共有(plan/82) */}
          <ShareButtons
            url={shareUrlFor(`/live/tour/${slug}/`, lang)}
            text={dict.share.tourText(title)}
            contentType="tour"
            itemId={slug}
            className="mt-5"
          />
        </header>

        {/* ②映像 */}
        {youtubeVideoId && (
          <section className="mb-10">
            <PlayerSlot
              {...(isYoutubePlaylistId(youtubeVideoId) ? { list: youtubeVideoId } : { videoId: youtubeVideoId })}
              title={title}
              className="rounded-xl border border-bx-line"
            />
          </section>
        )}

        {/* ③公演一覧 */}
        <section className="mb-10">
          <Kicker className="mb-4">{t.datesKicker}</Kicker>
          <LinkRows twoColumns={false}>
            {items.map((it) => (
              <LinkRow
                key={it.slug}
                to={`/live/${it.slug}/`}
                kicker={it.date?.replaceAll("-", "/")}
                title={it.place ?? tShow.venueTbd}
                desc={[it.liveItemName, it.songCount > 0 ? t.songCount(it.songCount) : null].filter(Boolean).join(" · ") || undefined}
              />
            ))}
          </LinkRows>
        </section>

        {/* ④演奏された曲 */}
        <section className="mb-10">
          <Kicker className="mb-4">{t.songsKicker}</Kicker>
          {setlistShowCount === 0 ? (
            <p className="text-sm text-bx-ink3">{t.noSetlist}</p>
          ) : hideSongs ? (
            <div className="border-y border-bx-line py-5">
              <p className="text-sm font-bold text-bx-ink">{tLive.spoilerNoticeTitle}</p>
              <p className="mt-2 text-xs leading-relaxed text-bx-ink2">
                {tLive.spoilerNotice1}
                <br />
                {tLive.spoilerNotice2}
                <br />
                {tLive.spoilerNotice3}
              </p>
              <button
                type="button"
                onClick={acceptSpoiler}
                className="mt-4 rounded-full border border-bx-yellow px-4 py-2 text-xs font-bold text-bx-yellow transition-colors hover:bg-bx-yellow hover:text-bx-bg"
              >
                {tLive.showSpoiler}
              </button>
            </div>
          ) : onlySetlistItem ? (
            <>
              <p className="mb-3 text-sm text-bx-ink2">{t.oneSetlist}</p>
              <LinkRows twoColumns={false}>
                <LinkRow
                  to={`/live/${onlySetlistItem.slug}/`}
                  kicker={onlySetlistItem.date?.replaceAll("-", "/")}
                  title={onlySetlistItem.place ?? tShow.venueTbd}
                  desc={t.songCount(onlySetlistItem.songCount)}
                />
              </LinkRows>
            </>
          ) : (
            <>
              <p className="mb-6 text-xs text-bx-ink3">{t.songsLead(setlistShowCount, total)}</p>
              {everyShow.length > 0 && (
                <div className="mb-8">
                  <h2 className="mb-2 text-sm font-bold text-bx-ink">
                    {t.everyShow(setlistShowCount, total)}
                    <span className="ml-2 text-xs font-normal text-bx-ink3">{t.songCount(everyShow.length)}</span>
                  </h2>
                  <ul className="border-t border-bx-line">{everyShow.map((s) => songRow(s))}</ul>
                </div>
              )}
              {someShows.length > 0 && (
                <div>
                  <h2 className="mb-2 text-sm font-bold text-bx-ink">
                    {t.someShows}
                    <span className="ml-2 text-xs font-normal text-bx-ink3">{t.songCount(someShows.length)}</span>
                  </h2>
                  <ul className="border-t border-bx-line">{someShows.map((s) => songRow(s))}</ul>
                </div>
              )}
            </>
          )}
        </section>

        {/* ⑤Spotify */}
        {spotifyPlaylistId && (
          <section className="mb-10">
            <LazyComponent>
              <div className="overflow-hidden rounded-xl border border-bx-line">
                <iframe
                  className="block w-full"
                  src={`https://open.spotify.com/embed/playlist/${spotifyPlaylistId}`}
                  width="100%"
                  height="400"
                  allowFullScreen
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                  title={`Spotify - ${title}`}
                />
              </div>
            </LazyComponent>
          </section>
        )}

        {/* 公式情報(reol.jp)。公式サイトの開催案内は、媒体のレポートと分けて先に出す */}
        {officialReports.length > 0 && (
          <section className="mb-10">
            <Kicker className="mb-4">{tCommon.officialInfo}</Kicker>
            <ReportLinks reports={officialReports} />
          </section>
        )}

        {/* ⑥LIVE REPORT */}
        {mediaReports.length > 0 && (
          <section className="mb-10">
            <Kicker className="mb-4">LIVE REPORT</Kicker>
            <ReportLinks reports={mediaReports} />
          </section>
        )}

        {/* ⑦関連ポスト */}
        {posts.length > 0 && (
          <section className="mb-10">
            <Kicker className="mb-4">{tShow.relatedPosts}</Kicker>
            <Tweets
              parentId={`live-tour-${slug}`}
              reference={{ kind: "live", date }}
              posts={posts.map((post) => ({ id: post.livePostId, html: post.livePostHTML }))}
            />
          </section>
        )}

        {/* ⑧回遊 */}
        <section className="mb-4">
          <LinkRows>
            <LinkRow as="h2" to="/live/" kicker="ARCHIVE" title={tShow.toArchiveTitle} desc={tShow.toArchiveDesc} />
            <LinkRow as="h2" to="/search/" kicker="SEARCH" title={tShow.toSearchTitle} desc={tShow.toSearchDesc} />
          </LinkRows>
        </section>
      </main>
    </Layout>
  );
};

export default LiveTourPage;

export const Head: HeadFC<object, LiveTourPageContext> = ({ pageContext }) => {
  const { title, slug, items, setlistShowCount, songs } = pageContext;
  const langCtx = (pageContext as { lang?: unknown }).lang;
  const lang = isSiteLang(langCtx) ? langCtx : DEFAULT_LANG;
  const t = getDict(lang).tour;
  const hasSetlist = setlistShowCount > 0;
  const description = [t.metaLead(title, items.length), hasSetlist ? t.metaSongs(setlistShowCount, songs.length) : ""].join("");
  return (
    <SEO
      title={t.metaTitle(title, hasSetlist)}
      description={description}
      path={`/live/tour/${slug}/`}
      lang={lang}
      image={`https://reol.twilightea.com/og/live-tour/${slug}.jpg`}
      jsonLd={[
        buildBreadcrumbList([
          { name: getDict(lang).site.breadcrumbHome, path: localizePath("/", lang) },
          { name: "LIVE", path: localizePath("/live/", lang) },
          { name: title },
        ]),
      ]}
    />
  );
};
