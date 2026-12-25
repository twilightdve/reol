import type { GatsbyNode, SourceNodesArgs } from "gatsby";
import { promises as fs, existsSync } from "fs";
import path from "path";
import { SheetService } from "./src/services/SpreadsheetService";
import { DiscographyWithSongs, Discography, DiscographyPost } from "./src/types/discography";
import {
  Live,
  LiveItem,
  LiveInfo,
  LiveItemSong,
  LiveReport,
  LiveItemPost,
  LivePost,
} from "./src/types/live";
import { Recommend } from "./src/types/recommend";
import { Place, PlaceItem } from "./src/types/places";
import {
  buildSongIndex,
  buildCanonicalUuidMap,
  COVER_FORMAT,
  markCoverSongs,
  resolveTrustedSongUuid,
} from "./src/utils/songMatcher";
import { isOngoing } from "./src/utils/liveTour";
import type { Credit, Person } from "./src/types/credits";
import { parseCredits, parsePeople } from "./src/utils/credits/parse";
import { assembleCredits, buildPeopleIndex, type AssembledCredits, type CreditCatalog } from "./src/utils/credits/assemble";
import { ongoingDates, ongoingItemIds, tourDates } from "./src/utils/tourSetlists";
import { shiftMonthDay } from "./src/utils/monthDay";
import { isLocalizedRoute, localizePath } from "./src/utils/i18nRoutes";
import { ENABLED_LANGS } from "./src/i18n/site/langs";
import { generateReliveData } from "./src/features/relive/data-transform";
import { generateReolTypeOgImages } from "./scripts/generate-reol-type-og";
import { generateSiteOgImage } from "./scripts/generate-site-og";
import { generateSongOgImages } from "./scripts/generate-song-og";
import { generatePageOgImages, type PageOgInput } from "./scripts/generate-page-og";
import { isArticlesPreview, loadRecordArticles, loadSongArticles } from "./src/utils/songArticles/load";
import { buildRecordMedia, recordCoverPaths, resetRecordMediaDir } from "./src/utils/songArticles/recordMedia";
import { formatEventDate } from "./src/utils/songArticles/format";

/** 楽曲記事の OGP 画像(static/articles-og/<slug>.jpg)のパス。無ければ null(サイト既定の画像になる)。
 *  SNS のキャッシュ対策のビルド時刻(?t=)は SEO 部品が付ける */
const articleOgImagePath = (slug: string): string | null =>
  existsSync(path.join(process.cwd(), "static/articles-og", `${slug}.jpg`)) ? `/articles-og/${slug}.jpg` : null;
/** 読みもの一覧のカードに載せる表紙の画像(static/articles-cover/<slug>.jpg。npm run articles:og が書き出す)。無ければ null */
const articleCoverPath = (slug: string): string | null =>
  existsSync(path.join(process.cwd(), "static/articles-cover", `${slug}.jpg`)) ? `/articles-cover/${slug}.jpg` : null;
import { firstParagraphText, youtubeVideoId } from "./src/utils/songArticles/markdown";
import { designProblems } from "./src/utils/songArticles/designCheck";
import { DESIGN_MANIFEST } from "./src/utils/songArticles/designManifest";
import { isReleased } from "./src/utils/songArticles/schedule";
import { ARTICLES_FEED_PATH, buildArticlesFeed } from "./src/utils/songArticles/feed";
import { articlePageViews, type PageViewsFile } from "./src/utils/songArticles/pageviews";
import { GUIDE_ARTICLES } from "./src/utils/songArticles/guides";
import { ARTICLE_SERIES, type ArticleSeries, HOME_ARTICLE_COUNT, SONG_ARTICLE_SERIES, RelatedCandidate, pickRelatedArticles, seriesBySlug, songArticleTags, groupingRelease } from "./src/utils/songArticles/series";
import { sortPostsIndex, toPostsIndexEntry, type PostsIndexEntry, type PostsSource } from "./src/utils/postsIndex";
import { isInstagramId } from "./src/utils/relatedPost";

// 楽曲記事の予約公開(plan/43)の判定に使うビルド時刻。公開日時が未来の記事は、静的HTMLの一覧等に出さず、
// ページ側が JS で今の時刻と比べて、過ぎていれば出す(builtAt をページ情報で渡す)
const BUILT_AT = Date.now();
import { resolveAlbumArtworkUrls, resolveSongArtworkUrls } from "./scripts/resolve-song-artwork-urls";
import { resolveReportOgp, isImageOff, SITE_IMAGE_OFF } from "./scripts/resolve-report-ogp";
import {
  MusicBrainzService,
  Record as MbRecord,
} from "./src/services/MusicBrainzService";
import { SITE_UPDATE_NOTES } from "./src/data/siteUpdateNotes";
import type { UpdateDay } from "./src/utils/siteUpdates";

const fileExists = async (filepath: string) => {
  try {
    return !!(await fs.lstat(filepath));
  } catch {
    return false;
  }
};

const writeDataJson = async (
  fileName: string,
  value: unknown,
  options: { mirrorToStatic?: boolean } = {}
) => {
  const json = JSON.stringify(value, null, 2);
  const targets = [`./public/static/data/${fileName}`];
  if (options.mirrorToStatic) {
    targets.push(`./static/data/${fileName}`);
  }

  await Promise.all(
    targets.map(async (target) => {
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, json);
    })
  );
};

const createVideoNodes = async (
  sheet: SheetService,
  { actions, createNodeId, createContentDigest }: SourceNodesArgs
) => {
  const { createNode } = actions;

  const list = await sheet.getMusicVideos();
  createNode({
    id: createNodeId("MusicVideos"),
    list,
    internal: {
      type: "MusicVideos",
      content: JSON.stringify(list),
      contentDigest: createContentDigest(list),
    },
  });
  await writeDataJson("mv.json", list);
};

const createDiscographyNodes = async (
  sheet: SheetService,
  { actions, createNodeId, createContentDigest }: SourceNodesArgs
) => {
  const { createNode } = actions;

  const discography = await sheet.getDiscography();
  const reports = await sheet.getDiscographyRepos();
  const posts = await sheet.getDiscographyPosts();
  const feature = await sheet.getSongFeature();
  const songs = (await sheet.getSongs()).map((item) => {
    return {
      ...item,
      feature: item.spotifyTrackId
        ? feature.find(
            (featureItem) => featureItem.spotifyTrackId === item.spotifyTrackId
          )
        : null,
    };
  });
  const discographyWithSongs: DiscographyWithSongs[] = discography
    .map((item) => {
      return {
        ...item,
        // シート上の日付は "2012-6-20" のようにゼロ埋めされていないことがあり、
        // 文字列比較のソートが壊れる(6月 > 12月 扱い)ため正規化する
        releaseDate: normalizeIsoDate(item.releaseDate),
        reports: reports
          .filter((song) => item.discographyUuid === song.discographyUuid)
          .sort((a, b) =>
            a.discographyRepoUuid.localeCompare(b.discographyRepoUuid)
          ),
        posts: posts
          .filter((song) => item.discographyUuid === song.discographyUuid)
          .sort((a, b) =>
            a.discographyPostUuid.localeCompare(b.discographyPostUuid)
          ),
        songs: songs
          .filter((song) => item.discographyUuid === song.discographyUuid)
          .sort((a, b) => a.songNo - b.songNo),
      };
    })
    // リリース日の新しい順（降順）。日付が同じ場合は UUID で安定化
    .sort(
      (a, b) =>
        (b.releaseDate || "").localeCompare(a.releaseDate || "") ||
        b.discographyUuid.localeCompare(a.discographyUuid)
    );

  // グリッドの画像に使う Spotify の作品のジャケット(plan/85)。読めない作品は null で、YouTube の画像に替わる
  const albumArtwork = await resolveAlbumArtworkUrls(
    discographyWithSongs.map((d) => d.spotifyAlbumId ?? "")
  );
  for (const d of discographyWithSongs) {
    d.spotifyArtworkUrl = d.spotifyAlbumId ? albumArtwork.urlByAlbumId.get(d.spotifyAlbumId) ?? null : null;
  }
  console.log(
    `[album-artwork] withId=${discographyWithSongs.filter((d) => d.spotifyAlbumId).length}, resolved=${albumArtwork.resolved}, failed=${albumArtwork.failed}`
  );

  createNode({
    id: createNodeId("Discography"),
    discographyWithSongs,
    internal: {
      type: "Discography",
      content: JSON.stringify(discographyWithSongs),
      contentDigest: createContentDigest(discographyWithSongs),
    },
  });
  await writeDataJson("discography.json", discographyWithSongs, {
    mirrorToStatic: true,
  });
};

// "2012-6-20" のようなゼロ埋めなし日付を "2012-06-20" に正規化する。
// YYYY-M-D 形式以外(範囲表記・空文字など)はそのまま返す
const normalizeIsoDate = <T extends string | null | undefined>(value: T): T => {
  if (!value) return value;
  const m = value.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return value;
  return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` as T;
};

// ライブ開催日のソート用キー。"2026-03-14〜2026-07-18" のような範囲は開始日を使う
const liveStartDate = (date: string | null | undefined): string =>
  (date || "").split("〜")[0].trim();

const createLiveNodes = async (
  sheet: SheetService,
  { actions, createNodeId, createContentDigest }: SourceNodesArgs
) => {
  const { createNode } = actions;

  const live: Live[] = await sheet.getLives();
  const liveItems: LiveItem[] = await sheet.getLiveItems();
  const livePosts: LivePost[] = await sheet.getLivePosts();
  const liveItemSongsRaw: LiveItemSong[] = await sheet.getLiveItemSongs();
  const liveItemPosts: LiveItemPost[] = await sheet.getLiveItemPosts();
  const liveReportsRaw: LiveReport[] = await sheet.getLiveReports();
  // LIVE REPORT のカード用に記事の OGP(画像の URL・サイト名)を読む。画像は保存しない(plan/81)
  const reportOgp = await resolveReportOgp(liveReportsRaw.map((r) => r.liveReportUrl));
  console.log(
    `[report-ogp] reports=${liveReportsRaw.length}, fetched=${reportOgp.fetched}, withImage=${reportOgp.withImage}`
  );
  // LIVE の公式サイトのカードにも、OGP 画像があれば出す(無ければ文字だけ)。読み方・控えは LIVE REPORT と同じ
  const siteOgp = await resolveReportOgp(live.map((l) => l.siteUrl ?? ""));
  console.log(`[site-ogp] sites=${siteOgp.byUrl.size}, fetched=${siteOgp.fetched}, withImage=${siteOgp.withImage}`);
  const siteOgpOf = (url: string | null) => {
    const ogp = url && !isImageOff(url, SITE_IMAGE_OFF) ? siteOgp.byUrl.get(url) : undefined;
    return {
      siteOgImage: ogp?.image ?? null,
      siteOgImageWidth: ogp?.imageWidth ?? null,
      siteOgImageHeight: ogp?.imageHeight ?? null,
    };
  };
  const liveReports: LiveReport[] = liveReportsRaw.map((r) => {
    const ogp = reportOgp.byUrl.get(r.liveReportUrl);
    return {
      ...r,
      ogImage: ogp?.image ?? null,
      ogImageWidth: ogp?.imageWidth ?? null,
      ogImageHeight: ogp?.imageHeight ?? null,
      ogSiteName: ogp?.siteName ?? null,
    };
  });

  // セトリの曲名を Discography の songUuid に解決して埋め込む
  // シート側 (live_item_song.songUuid) が埋まっていればそれを優先、無ければ matcher で fallback
  const songsForIndex = markCoverSongs(await sheet.getSongs(), await sheet.getDiscography());
  const liveSongIndex = buildSongIndex(songsForIndex);
  // 同名楽曲(副題違い含む)は複数リリース(シングル/再録/コンピ収録等)にまたがって
  // songUuidが別々に存在するが、楽曲詳細ページ(/songs/<slug>/)は代表songUuid
  // (副題を落とした名前でグルーピングした最古リリース)にしか生成されない。
  // シート側songUuidが非代表の重複を指していると詳細ページへのリンクが404に
  // なるため、常に代表uuidへ正規化する。
  const uuidToRepresentative = buildCanonicalUuidMap(songsForIndex);
  const songNameByUuid = new Map(songsForIndex.map((s) => [s.songUuid, s.songName]));
  const liveItemSongs: LiveItemSong[] = liveItemSongsRaw.map((s) => {
    const trusted = resolveTrustedSongUuid(
      s.songUuid,
      s.liveItemSongName,
      songNameByUuid,
      liveSongIndex
    );
    if (!trusted.songUuid) {
      return { ...s, songUuid: null, matchSource: trusted.source };
    }
    const representative = uuidToRepresentative.get(trusted.songUuid) ?? trusted.songUuid;
    const matchSource =
      trusted.source === "sheet" && representative !== trusted.songUuid
        ? "sheet-normalized"
        : trusted.source;
    return { ...s, songUuid: representative, matchSource };
  });
  const liveInfos: LiveInfo[] = live
    .map((item) => {
      return {
        ...item,
        ...siteOgpOf(item.siteUrl),
        posts: livePosts
          .filter((post) => item.liveUuid === post.liveUuid)
          .sort((a, b) => a.livePostUuid.localeCompare(b.livePostUuid)),
        items: liveItems
          .filter((liveItem) => item.liveUuid === liveItem.liveUuid)
          .map((liveItem) => {
            return {
              ...liveItem,
              setList: liveItemSongs
                .filter((song) => liveItem.liveItemUuid === song.liveItemUuid)
                .sort((a, b) =>
                  a.liveItemSongUuid.localeCompare(b.liveItemSongUuid)
                ),
              posts: liveItemPosts
                .filter((post) => liveItem.liveItemUuid === post.liveItemUuid)
                .sort((a, b) =>
                  a.liveItemPostUuid.localeCompare(b.liveItemPostUuid)
                ),
            };
          })
          .sort((a, b) => a.liveItemUuid.localeCompare(b.liveItemUuid)),
        reports: liveReports.filter(
          (report) => item.liveUuid === report.liveUuid
        ),
      };
    })
    // 開催日（範囲の場合は開始日）の新しい順（降順）。日付が同じ場合は UUID で安定化
    .sort(
      (a, b) =>
        liveStartDate(b.date).localeCompare(liveStartDate(a.date)) ||
        b.liveUuid.localeCompare(a.liveUuid)
    );
  createNode({
    id: createNodeId("Live"),
    liveInfos,
    internal: {
      type: "Live",
      content: JSON.stringify(liveInfos),
      contentDigest: createContentDigest(liveInfos),
    },
  });
  await writeDataJson("live.json", liveInfos, {
    mirrorToStatic: true,
  });
};

// 新規コンテンツ案J「/posts/ 関連ポスト独立セクション」用の集約データ。
// discography/live/liveItem に散らばる関連ポスト(X埋め込み)を1つの
// 時系列インデックスにまとめる(Instagram も同じ一覧に入る。plan/86)。X は埋め込みHTML(Tweet標準の"copy embed code"形式)
// から投稿者ハンドル・表示名・投稿日をパースする(表示にはtweetIdのみ使うため
// HTML自体は保存しない)。
//
// X の軽量表示の作り方・投稿者の分類・Instagram の行の検査は src/utils/postsIndex.ts と
// src/utils/relatedPost.ts(各ページの関連ポスト表示と共用。plan/86)。

const createPostsIndexNode = async (
  sheet: SheetService,
  { actions, createNodeId, createContentDigest }: SourceNodesArgs
) => {
  const { createNode } = actions;

  const [discography, discographyPosts, lives, livePosts, liveItems, liveItemPosts] =
    await Promise.all([
      sheet.getDiscography(),
      sheet.getDiscographyPosts(),
      sheet.getLives(),
      sheet.getLivePosts(),
      sheet.getLiveItems(),
      sheet.getLiveItemPosts(),
    ]);

  const discByUuid = new Map<string, Discography>(
    discography.map((d) => [d.discographyUuid, d])
  );
  const liveByUuid = new Map<string, Live>(lives.map((l) => [l.liveUuid, l]));
  const itemByUuid = new Map<string, LiveItem>(
    liveItems.map((it) => [it.liveItemUuid, it])
  );

  // ネタバレの扱いに使う、LIVE ごとの開催日(公演に日付があれば公演の日付だけ。LIVE 一覧と同じ決め方)
  const datesByLive = new Map<string, string[]>(
    lives.map((l) => [
      l.liveUuid,
      ongoingDates(
        l.date,
        liveItems.filter((it) => it.liveUuid === l.liveUuid).map((it) => it.date)
      ).filter((d): d is string => !!d && !!d.trim()),
    ])
  );

  const posts: PostsIndexEntry[] = [];
  const push = (row: { rowUuid: string; id: string; html: string }, source: PostsSource) => {
    const entry = toPostsIndexEntry(row, source);
    if (entry) posts.push(entry);
  };

  for (const p of discographyPosts as DiscographyPost[]) {
    const disc = discByUuid.get(p.discographyUuid);
    if (!disc) continue;
    push(
      { rowUuid: p.discographyPostUuid, id: p.discographyPostId, html: p.discographyPostHTML },
      { sourceType: "discography", sourceTitle: disc.title, sourceSlug: `/discography/#disc-${disc.slug}` }
    );
  }

  for (const p of livePosts as LivePost[]) {
    const live = liveByUuid.get(p.liveUuid);
    if (!live) continue;
    push(
      { rowUuid: p.livePostUuid, id: p.livePostId, html: p.livePostHTML },
      {
        sourceType: "live",
        sourceTitle: live.title,
        sourceSlug: `/live/#live-${live.slug}`,
        live: { liveUuid: live.liveUuid, dates: datesByLive.get(live.liveUuid) ?? [] },
      }
    );
  }

  for (const p of liveItemPosts as LiveItemPost[]) {
    const item = itemByUuid.get(p.liveItemUuid);
    if (!item) continue;
    const parentLive = liveByUuid.get(item.liveUuid);
    const label = [parentLive?.title, item.liveItemName || item.place]
      .filter(Boolean)
      .join(" - ");
    push(
      { rowUuid: p.liveItemPostUuid, id: p.liveItemPostId, html: p.liveItemPostHTML },
      {
        sourceType: "liveItem",
        sourceTitle: label || parentLive?.title || "LIVE",
        sourceSlug: `/live/${item.slug}/`,
        live: { liveUuid: item.liveUuid, dates: datesByLive.get(item.liveUuid) ?? [] },
      }
    );
  }

  sortPostsIndex(posts);

  createNode({
    id: createNodeId("PostsIndex"),
    posts,
    internal: {
      type: "PostsIndex",
      content: JSON.stringify(posts),
      contentDigest: createContentDigest(posts),
    },
  });
  await writeDataJson("posts-index.json", { posts });
  console.log(
    `[posts-index] total=${posts.length}, instagram=${posts.filter((p) => p.platform === "instagram").length}`
  );
};

const createRecommendNodes = async (
  sheet: SheetService,
  { actions, createNodeId, createContentDigest }: SourceNodesArgs
) => {
  const { createNode } = actions;
  const recommend: Recommend[] = await sheet.getRecommends();
  createNode({
    id: createNodeId("Recommend"),
    recommend,
    internal: {
      type: "Recommend",
      content: JSON.stringify(recommend),
      contentDigest: createContentDigest(recommend),
    },
  });
  await writeDataJson("recommend.json", recommend);
};

const createPlaceNodes = async (
  sheet: SheetService,
  { actions, createNodeId, createContentDigest }: SourceNodesArgs
) => {
  const { createNode } = actions;
  const placeItems: PlaceItem[] = await sheet.getPlaceItems();
  const places: Place[] = (await sheet.getPlaces())
    .map((place) => ({
      ...place,
      items: placeItems.filter((item) => item.placeUuid === place.placeUuid),
    }))
    .sort((a, b) => b.placeUuid.localeCompare(a.placeUuid));

  createNode({
    id: createNodeId("Place"),
    places,
    internal: {
      type: "Place",
      content: JSON.stringify(places),
      contentDigest: createContentDigest(places),
    },
  });
  await fs.mkdir("./public/static/data/", { recursive: true });
  await fs.writeFile(
    `./public/static/data/places.json`,
    JSON.stringify(places, null, 2)
  );
};

/**
 * 楽曲 × ライブ の相互参照インデックスを生成する。
 * songStats.json: songId をキーに、演奏回数・履歴・初出/最終演奏日を持つ。
 * unmatchedSetlist.json: songId に紐付かなかったセトリ表記の一覧（運用調整用）。
 */
const createSongStatsNodes = async (
  sheet: SheetService,
  { actions, createNodeId, createContentDigest }: SourceNodesArgs
) => {
  const { createNode } = actions;
  const [rawSongs, lives, liveItems, allLiveItemSongs, discographies] =
    await Promise.all([
      sheet.getSongs(),
      sheet.getLives(),
      sheet.getLiveItems(),
      sheet.getLiveItemSongs(),
      sheet.getDiscography(),
    ]);
  const songs = markCoverSongs(rawSongs, discographies);
  const ongoing = ongoingItemIds(lives, liveItems, new Date(BUILT_AT));
  const liveItemSongs = allLiveItemSongs.filter((row) => !ongoing.has(row.liveItemUuid));
  const liveByUuid = new Map(lives.map((l) => [l.liveUuid, l]));
  // discographyUuid → slug (ディスコグラフィのディープリンク用)
  const discSlugByUuid = new Map(
    discographies.map((d) => [d.discographyUuid, d.slug])
  );
  const itemMap = new Map(liveItems.map((it) => [it.liveItemUuid, it]));
  // liveItemUuid → liveUuid の逆引き
  const liveUuidByItemUuid = new Map(
    liveItems.map((it) => [it.liveItemUuid, it.liveUuid])
  );

  const songIndex = buildSongIndex(songs);
  const songNameByUuid = new Map(songs.map((s) => [s.songUuid, s.songName]));

  type Play = {
    liveUuid: string;
    liveSlug: string;
    liveItemUuid: string;
    liveItemSlug: string;
    liveItemSongUuid: string;
    date: string;
    place: string | null;
    liveItemName: string | null;
    liveTitle: string;
    rawName: string;
    type: LiveItemSong["type"];
    matchSource: string;
    youtubeVideoId: string | null;
  };
  const playsBySong = new Map<string, Play[]>();
  // 副題違いの楽曲マスタ重複("煽げや尊し(Agitate)" / "煽げや尊し" 等)を
  // 同一楽曲として集計するため、演奏記録は代表uuidのバケットへ振り分ける。
  const canonicalUuidMap = buildCanonicalUuidMap(songs);
  const unmatched: {
    name: string;
    count: number;
    type: LiveItemSong["type"];
    samples: { date: string; liveTitle: string; liveItemName: string | null }[];
  }[] = [];
  const unmatchedAgg = new Map<
    string,
    {
      count: number;
      type: LiveItemSong["type"];
      samples: { date: string; liveTitle: string; liveItemName: string | null }[];
    }
  >();

  for (const s of liveItemSongs) {
    const item = itemMap.get(s.liveItemUuid);
    if (!item) continue;
    const live = liveByUuid.get(item.liveUuid);
    if (!live) continue;

    // segment 系は曲ではないのでスキップ
    if (s.type === "segment") continue;

    // シート由来の songUuid があれば曲名との整合性を検証したうえで優先、
    // 整合しない/無ければ matcher にフォールバック(resolveTrustedSongUuid)
    const trusted = resolveTrustedSongUuid(
      s.songUuid,
      s.liveItemSongName,
      songNameByUuid,
      songIndex
    );
    const matchedUuid = trusted.songUuid;
    const matchSource = trusted.source;
    // 副題違いの重複楽曲を代表uuidへ正規化してから集計する
    const resolvedUuid = matchedUuid
      ? canonicalUuidMap.get(matchedUuid) ?? matchedUuid
      : null;

    if (resolvedUuid) {
      const list = playsBySong.get(resolvedUuid) ?? [];
      list.push({
        liveUuid: item.liveUuid,
        liveSlug: live.slug,
        liveItemUuid: s.liveItemUuid,
        liveItemSlug: item.slug,
        liveItemSongUuid: s.liveItemSongUuid,
        date: item.date,
        place: item.place,
        liveItemName: item.liveItemName,
        liveTitle: live.title,
        rawName: s.liveItemSongName,
        type: s.type ?? null,
        matchSource,
        youtubeVideoId: s.youtubeVideoId ?? null,
      });
      playsBySong.set(resolvedUuid, list);
    } else {
      const cur = unmatchedAgg.get(s.liveItemSongName) ?? {
        count: 0,
        type: s.type ?? null,
        samples: [],
      };
      cur.count += 1;
      if (cur.samples.length < 3) {
        cur.samples.push({
          date: item.date,
          liveTitle: live.title,
          liveItemName: item.liveItemName,
        });
      }
      unmatchedAgg.set(s.liveItemSongName, cur);
    }
  }

  // 代表 songUuid: 副題を落として名寄せした際に自分自身が代表となる楽曲のみ
  // stats に出力する(例: "煽げや尊し(Agitate)" と "煽げや尊し" は同一グループとして
  // まとめ、最古リリースのみを掲載する)。
  const representativeUuidOf = (song: typeof songs[number]): string =>
    canonicalUuidMap.get(song.songUuid) ?? song.songUuid;
  const songStats = songs
    .filter(
      (song) =>
        !!song.songName && representativeUuidOf(song) === song.songUuid
    )
    .filter((song) => !/instrumental/i.test(song.songName ?? ""))
    // 歌ってみたの曲は、セトリの行と結び付いたものだけを統計と曲ページに出す(ほかは DISCOGRAPHY の作品で見られる)
    .filter((song) => !song.isCover || playsBySong.has(song.songUuid))
    .map((song) => {
      const plays = playsBySong.get(song.songUuid) ?? [];
      const sorted = [...plays].sort((a, b) => a.date.localeCompare(b.date));
      return {
        songUuid: song.songUuid,
        slug: song.slug,
        songName: song.songName ?? "",
        discographyUuid: song.discographyUuid ?? null,
        discographySlug: song.discographyUuid
          ? discSlugByUuid.get(song.discographyUuid) ?? null
          : null,
        spotifyTrackId: song.spotifyTrackId ?? null,
        totalPlays: plays.length,
        firstPlayedDate: sorted[0]?.date ?? null,
        lastPlayedDate: sorted[sorted.length - 1]?.date ?? null,
        // 公式送客用リンク(統計ページの行展開から公式MV/配信へ誘導する)
        musicVideoUrl: song.musicVideoUrl ?? null,
        downloadUrl: song.downloadUrl ?? null,
        // 楽曲ソーターの共有カード用ジャケット画像URL(Spotify画像CDN)。下で解決して埋める
        artworkUrl: null as string | null,
        plays: sorted,
      };
    })
    .sort((a, b) => b.totalPlays - a.totalPlays);

  // 楽曲ソーターのブラケット共有カード用ジャケット画像のURL。画像は自サイトに保存せず、
  // ブラウザがSpotifyの画像CDNから直接読み込む。spotifyTrackIdが無い/解決に失敗した曲は
  // null のままで、フロント側はプレースホルダー描画にフォールバックする。
  const songArtwork = await resolveSongArtworkUrls(
    songStats.map((s) => ({ slug: s.slug, spotifyTrackId: s.spotifyTrackId }))
  );
  for (const s of songStats) {
    s.artworkUrl = songArtwork.urlBySlug.get(s.slug) ?? null;
  }
  console.log(
    `[song-artwork] resolved=${songArtwork.resolved}, failed=${songArtwork.failed} (songs=${songStats.length})`
  );

  for (const [name, info] of unmatchedAgg) {
    unmatched.push({ name, ...info });
  }
  unmatched.sort((a, b) => b.count - a.count);

  const summary = {
    totalSetlistInstances: liveItemSongs.length,
    matchedInstances: songStats.reduce((sum, s) => sum + s.totalPlays, 0),
    unmatchedInstances: unmatched.reduce((sum, u) => sum + u.count, 0),
    uniqueSongsPlayed: songStats.filter((s) => s.totalPlays > 0).length,
    uniqueUnmatched: unmatched.length,
  };

  createNode({
    id: createNodeId("SongStats"),
    songStats,
    summary,
    internal: {
      type: "SongStats",
      content: JSON.stringify(songStats),
      contentDigest: createContentDigest(songStats),
    },
  });

  // 楽曲詳細ページ(/songs/<slug>/)ごとのOGP画像。既存データ(演奏回数・初披露日)を
  // 画像化するだけなので新規執筆は不要。
  const songOg = await generateSongOgImages(
    songStats.map((s) => ({
      slug: s.slug,
      songName: s.songName,
      totalPlays: s.totalPlays,
      firstPlayedDate: s.firstPlayedDate,
    }))
  );
  console.log(
    `[song-og] generated=${songOg.generated}, skipped=${songOg.skipped} (songs=${songStats.length})`
  );

  // ----- トップページのヒーロー統計・NEXT LIVE(B案リデザイン)用のビルド時集計 -----
  // カウントアップ演出の最終値をビルド時に焼き込む(クライアントでの再計算はしない)
  const today = new Date().toISOString().slice(0, 10);
  const upcomingItems = liveItems
    .filter((it) => (it.date ?? "") >= today)
    .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  const nextItem = upcomingItems[0] ?? null;
  const nextLiveParent = nextItem ? liveByUuid.get(nextItem.liveUuid) : null;
  // HOME の PERFORMANCES の飛び先。日本時間の昨日までで、いちばん新しい公演(2026-12-25 ユーザー指定)
  const todayJst = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const latestItem =
    liveItems
      .filter((it) => !!it.slug && !!it.date && it.date < todayJst)
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))[0] ?? null;
  const siteStats = {
    songCount: songStats.length,
    liveItemCount: liveItems.length,
    // セトリ登録済みの演奏数(曲DBに未マッチの表記も演奏としてカウント。MC等のsegmentは除外)
    performanceCount: liveItemSongs.filter(
      (s) => !!s.liveItemSongName && s.type !== "segment"
    ).length,
    nextLive: nextItem
      ? {
          title: nextLiveParent?.title ?? null,
          itemName: nextItem.liveItemName ?? null,
          date: nextItem.date ?? null,
          place: nextItem.place ?? null,
          liveSlug: nextLiveParent?.slug ?? null,
        }
      : null,
    latestShow: latestItem
      ? {
          title: liveByUuid.get(latestItem.liveUuid)?.title ?? null,
          itemName: latestItem.liveItemName ?? null,
          slug: latestItem.slug,
        }
      : null,
  };
  createNode({
    id: createNodeId("SiteStats"),
    siteStats,
    internal: {
      type: "SiteStats",
      content: JSON.stringify(siteStats),
      contentDigest: createContentDigest(siteStats),
    },
  });

  await fs.mkdir("./public/static/data/", { recursive: true });
  await fs.writeFile(
    `./public/static/data/songStats.json`,
    JSON.stringify({ summary, songStats }, null, 2)
  );
  await fs.writeFile(
    `./public/static/data/unmatchedSetlist.json`,
    JSON.stringify({ summary, unmatched }, null, 2)
  );

  // ----- 新規コンテンツ案E「タイムマシン」用の月次スナップショット事前計算 -----
  // カットオフ日付までの楽曲数/ライブ数/演奏数は、SiteStats/SongStats と同じ
  // 集計対象(canonicalUuidMap で名寄せ済みの songStats, segment除外済みの
  // liveItemSongs)を日付でフィルタするだけにし、別ロジックで再集計しない
  // (「サイト内の数字が一致しない」問題の再発防止)。
  {
    const allLiveDates = liveItems
      .map((it) => it.date)
      .filter((d): d is string => !!d);
    if (allLiveDates.length > 0) {
      const sortedDiscByDate = [...discographies]
        .filter((d) => !!d.releaseDate)
        .sort((a, b) => (a.releaseDate ?? "").localeCompare(b.releaseDate ?? ""));
      const sortedLiveItemsByDate = [...liveItems]
        .filter((it) => !!it.date)
        .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));

      const minMonth = allLiveDates.reduce((a, b) => (a < b ? a : b)).slice(0, 7);
      const maxMonth = today.slice(0, 7);

      const monthKeys: string[] = [];
      {
        let [y, m] = minMonth.split("-").map(Number);
        const [maxY, maxM] = maxMonth.split("-").map(Number);
        while (y < maxY || (y === maxY && m <= maxM)) {
          monthKeys.push(`${y}-${String(m).padStart(2, "0")}`);
          m += 1;
          if (m > 12) {
            m = 1;
            y += 1;
          }
        }
      }

      let discPointer = -1;
      let livePointer = 0;
      const allSnapshots = monthKeys.map((month) => {
        // 過去月は月末、当月は「今日」をカットオフにする
        // (当月分を月末まで含めてしまうと、まだ開催されていない当月内の
        // 予定公演を「開催済み」として誤カウントするため)
        const cutoff = month === maxMonth ? today : `${month}-31`;

        while (
          discPointer + 1 < sortedDiscByDate.length &&
          (sortedDiscByDate[discPointer + 1].releaseDate ?? "") <= cutoff
        ) {
          discPointer += 1;
        }
        const latestDisc = discPointer >= 0 ? sortedDiscByDate[discPointer] : null;

        while (
          livePointer < sortedLiveItemsByDate.length &&
          (sortedLiveItemsByDate[livePointer].date ?? "") <= cutoff
        ) {
          livePointer += 1;
        }
        const nextItem = sortedLiveItemsByDate[livePointer] ?? null;
        const nextItemParent = nextItem
          ? liveByUuid.get(nextItem.liveUuid)
          : null;

        const songCount = songStats.filter(
          (s) => !!s.firstPlayedDate && s.firstPlayedDate <= cutoff
        ).length;
        const liveItemCount = liveItems.filter(
          (it) => (it.date ?? "") <= cutoff
        ).length;
        const performanceCount = liveItemSongs.filter((s) => {
          if (!s.liveItemSongName || s.type === "segment") return false;
          const item = itemMap.get(s.liveItemUuid);
          return !!item && (item.date ?? "") <= cutoff;
        }).length;

        // この月「限定」のできごと(リリース/公演/初披露曲)。スナップショット
        // 一覧を「変化のあった月だけ」に絞り込むための判定にも使う。
        const releases = sortedDiscByDate
          .filter((d) => (d.releaseDate ?? "").slice(0, 7) === month)
          .map((d) => ({
            title: d.title,
            slug: d.slug,
            releaseDate: d.releaseDate ?? null,
          }));
        const livesThisMonth = sortedLiveItemsByDate
          .filter((it) => (it.date ?? "").slice(0, 7) === month)
          .map((it) => {
            const parent = liveByUuid.get(it.liveUuid);
            return {
              title: parent?.title ?? null,
              itemName: it.liveItemName ?? null,
              date: it.date ?? null,
              place: it.place ?? null,
              liveSlug: parent?.slug ?? null,
              liveItemSlug: it.slug,
            };
          });
        const newSongs = songStats
          .filter((s) => (s.firstPlayedDate ?? "").slice(0, 7) === month)
          .map((s) => ({ songName: s.songName, slug: s.slug }));

        return {
          month,
          songCount,
          liveItemCount,
          performanceCount,
          latestRelease: latestDisc
            ? {
                title: latestDisc.title,
                slug: latestDisc.slug,
                releaseDate: latestDisc.releaseDate ?? null,
              }
            : null,
          nextLive: nextItem
            ? {
                title: nextItemParent?.title ?? null,
                itemName: nextItem.liveItemName ?? null,
                date: nextItem.date ?? null,
                place: nextItem.place ?? null,
                liveSlug: nextItemParent?.slug ?? null,
              }
            : null,
          releases,
          lives: livesThisMonth,
          newSongs,
        };
      });

      // 「全月」だと変化のない月が大半を占め閲覧体験が薄くなるため、
      // リリース/公演/初披露曲のいずれかがあった月だけに絞り込む
      // (累計値はその月時点のカットオフで計算済みのため、間引いても
      // 「その時点までの累計」としての正しさは変わらない)。
      // 最初と最後の月は範囲の起点/現在地として常に残す。
      const snapshots = allSnapshots.filter(
        (s, i) =>
          i === 0 ||
          i === allSnapshots.length - 1 ||
          s.releases.length > 0 ||
          s.lives.length > 0 ||
          s.newSongs.length > 0
      );

      await writeDataJson("timemachine.json", { snapshots });
      console.log(
        `[timemachine] generated ${snapshots.length}/${allSnapshots.length} eventful monthly snapshots (${minMonth} - ${maxMonth})`
      );
    }
  }

  // ----- ライブ類似度（Jaccard係数）の事前計算 -----
  // songUuid のセットを liveUuid 単位で構築
  const songSetByLive = new Map<string, Set<string>>();
  for (const stat of songStats) {
    for (const p of stat.plays) {
      const set = songSetByLive.get(p.liveUuid) ?? new Set<string>();
      set.add(stat.songUuid);
      songSetByLive.set(p.liveUuid, set);
    }
  }
  const liveUuids = Array.from(songSetByLive.keys());
  const similarityByLive: Record<
    string,
    {
      liveUuid: string;
      liveSlug: string;
      title: string;
      date: string;
      sharedCount: number;
      score: number;
      sharedSongUuids: string[];
    }[]
  > = {};
  for (const aId of liveUuids) {
    const a = songSetByLive.get(aId)!;
    const liveA = liveByUuid.get(aId);
    if (!liveA || a.size === 0) continue;
    const cands: {
      liveUuid: string;
      liveSlug: string;
      title: string;
      date: string;
      sharedCount: number;
      score: number;
      sharedSongUuids: string[];
    }[] = [];
    for (const bId of liveUuids) {
      if (bId === aId) continue;
      const b = songSetByLive.get(bId)!;
      if (b.size === 0) continue;
      const shared: string[] = [];
      for (const id of a) if (b.has(id)) shared.push(id);
      if (shared.length === 0) continue;
      const union = new Set<string>([...a, ...b]).size;
      const score = shared.length / union; // Jaccard
      const liveB = liveByUuid.get(bId);
      if (!liveB) continue;
      cands.push({
        liveUuid: bId,
        liveSlug: liveB.slug,
        title: liveB.title,
        date: liveB.date,
        sharedCount: shared.length,
        score: Math.round(score * 1000) / 1000,
        sharedSongUuids: shared,
      });
    }
    cands.sort((x, y) => y.score - x.score || y.sharedCount - x.sharedCount);
    similarityByLive[aId] = cands.slice(0, 5);
  }

  await fs.writeFile(
    `./public/static/data/liveSimilarity.json`,
    JSON.stringify(similarityByLive, null, 2)
  );

  console.log(
    `[songStats] matched=${summary.matchedInstances}/${summary.totalSetlistInstances} ` +
      `(${((summary.matchedInstances / summary.totalSetlistInstances) * 100).toFixed(1)}%) ` +
      `unique songs played=${summary.uniqueSongsPlayed}, unmatched=${summary.uniqueUnmatched}`
  );
  console.log(
    `[liveSimilarity] ${liveUuids.length} lives indexed, top5 each`
  );

  // ----- 公演(liveItem)単位のセトリ類似度(Jaccard係数)の事前計算 -----
  // 上のliveSimilarityはツアー(liveUuid)単位でまとめて比較するため、同一ツアー内の
  // 日程違いはほぼ同じセトリになりノイズになりやすい。セトリ比較(/live/compare/)や
  // 類似度ランキングでは「個別の公演」同士を比較したいため、liveItemUuid単位でも
  // 別途計算する。
  const songSetByLiveItem = new Map<string, Set<string>>();
  const playMetaByLiveItem = new Map<string, Play>();
  for (const stat of songStats) {
    for (const p of stat.plays) {
      const set = songSetByLiveItem.get(p.liveItemUuid) ?? new Set<string>();
      set.add(stat.songUuid);
      songSetByLiveItem.set(p.liveItemUuid, set);
      if (!playMetaByLiveItem.has(p.liveItemUuid)) {
        playMetaByLiveItem.set(p.liveItemUuid, p);
      }
    }
  }
  // ゲスト出演1曲のみ等、極端に少ない曲数の公演同士は「共通1曲=類似度100%」の
  // ようなトリビアルな一致を生みランキングのノイズになるため、両側とも一定曲数
  // 以上の公演のみを類似度計算の対象にする。
  const MIN_SONGS_FOR_SIMILARITY = 5;
  const liveItemUuidsForSimilarity = Array.from(songSetByLiveItem.keys());
  const similarityByLiveItem: Record<
    string,
    {
      liveItemUuid: string;
      liveItemSlug: string;
      liveTitle: string;
      liveItemName: string | null;
      date: string;
      place: string | null;
      sharedCount: number;
      score: number;
      sharedSongUuids: string[];
    }[]
  > = {};
  for (const aId of liveItemUuidsForSimilarity) {
    const a = songSetByLiveItem.get(aId)!;
    const metaA = playMetaByLiveItem.get(aId);
    if (!metaA || a.size < MIN_SONGS_FOR_SIMILARITY) continue;
    const cands: (typeof similarityByLiveItem)[string] = [];
    for (const bId of liveItemUuidsForSimilarity) {
      if (bId === aId) continue;
      const b = songSetByLiveItem.get(bId)!;
      if (b.size < MIN_SONGS_FOR_SIMILARITY) continue;
      const shared: string[] = [];
      for (const id of a) if (b.has(id)) shared.push(id);
      if (shared.length === 0) continue;
      const union = new Set<string>([...a, ...b]).size;
      const score = shared.length / union; // Jaccard
      const metaB = playMetaByLiveItem.get(bId);
      if (!metaB) continue;
      cands.push({
        liveItemUuid: bId,
        liveItemSlug: metaB.liveItemSlug,
        liveTitle: metaB.liveTitle,
        liveItemName: metaB.liveItemName,
        date: metaB.date,
        place: metaB.place,
        sharedCount: shared.length,
        score: Math.round(score * 1000) / 1000,
        sharedSongUuids: shared,
      });
    }
    cands.sort((x, y) => y.score - x.score || y.sharedCount - x.sharedCount);
    similarityByLiveItem[aId] = cands.slice(0, 5);
  }

  await writeDataJson("liveItemSimilarity.json", similarityByLiveItem);
  console.log(
    `[liveItemSimilarity] ${liveItemUuidsForSimilarity.length} performances indexed, top5 each`
  );

  // ----- セトリ類似度ランキング(全体) -----
  // 公演ペアのうち類似度が高い上位N組を、サイト横断のランキングとして書き出す。
  // 同一ツアー内の連日公演(セトリがほぼ同じで当然に類似度が高い)がランキングを
  // 埋め尽くさないよう、同一liveUuid同士のペアは除外する。
  type SimilarityPair = {
    a: { liveItemUuid: string; liveItemSlug: string; liveTitle: string; liveItemName: string | null; date: string; place: string | null };
    b: { liveItemUuid: string; liveItemSlug: string; liveTitle: string; liveItemName: string | null; date: string; place: string | null };
    sharedCount: number;
    score: number;
  };
  const seenPairs = new Set<string>();
  const allPairs: SimilarityPair[] = [];
  for (const aId of liveItemUuidsForSimilarity) {
    const metaA = playMetaByLiveItem.get(aId);
    if (!metaA) continue;
    const liveUuidA = liveUuidByItemUuid.get(aId);
    for (const cand of similarityByLiveItem[aId] ?? []) {
      const liveUuidB = liveUuidByItemUuid.get(cand.liveItemUuid);
      if (liveUuidA && liveUuidB && liveUuidA === liveUuidB) continue;
      const pairKey = [aId, cand.liveItemUuid].sort().join("::");
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);
      allPairs.push({
        a: {
          liveItemUuid: aId,
          liveItemSlug: metaA.liveItemSlug,
          liveTitle: metaA.liveTitle,
          liveItemName: metaA.liveItemName,
          date: metaA.date,
          place: metaA.place,
        },
        b: {
          liveItemUuid: cand.liveItemUuid,
          liveItemSlug: cand.liveItemSlug,
          liveTitle: cand.liveTitle,
          liveItemName: cand.liveItemName,
          date: cand.date,
          place: cand.place,
        },
        sharedCount: cand.sharedCount,
        score: cand.score,
      });
    }
  }
  allPairs.sort((x, y) => y.score - x.score || y.sharedCount - x.sharedCount);
  const similarityRanking = allPairs.slice(0, 50);
  await writeDataJson("similarityRanking.json", similarityRanking);
  console.log(
    `[similarityRanking] ${allPairs.length} cross-tour pairs, top${similarityRanking.length} kept`
  );

  // ----- 新規コンテンツ案H「セトリの文法解析」用の事前集計 -----
  // (plan/legit-improvement-plan.md 5章)。曲の隣接関係・出現ポジション・
  // 年別のオープニング傾向・ツアー内の変化を、既存のsongStats算出と同じ
  // 名寄せ(canonicalUuidMap)を通してから集計する。
  {
    const resolveSongIdentity = (
      s: LiveItemSong
    ): { uuid: string; name: string } | null => {
      if (s.type === "segment") return null;
      const matched = resolveTrustedSongUuid(
        s.songUuid,
        s.liveItemSongName,
        songNameByUuid,
        songIndex
      ).songUuid;
      if (!matched) return null;
      const resolvedUuid = canonicalUuidMap.get(matched) ?? matched;
      const songMeta = songs.find((sg) => sg.songUuid === resolvedUuid);
      return { uuid: resolvedUuid, name: songMeta?.songName ?? s.liveItemSongName };
    };

    // liveItemUuid → 演奏順(liveItemSongUuid昇順 = 他ページと同じ並び順ルール)
    const rawByItem = new Map<string, LiveItemSong[]>();
    for (const s of liveItemSongs) {
      const list = rawByItem.get(s.liveItemUuid) ?? [];
      list.push(s);
      rawByItem.set(s.liveItemUuid, list);
    }
    for (const list of rawByItem.values()) {
      list.sort((a, b) => a.liveItemSongUuid.localeCompare(b.liveItemSongUuid));
    }

    // 同一ツアー(liveUuid)内の複数日程は基本的にセトリがほぼ同じため、隣接・
    // 定位置・年別集計を日程ごとに数えると長期ツアーが過剰にカウントされる。
    // 各ツアーにつき最も早い日程(初日)1公演だけを代表として使う
    // (ツアー内の入れ替わり比較は別途この後で初日・最終日を突き合わせるので対象外)。
    const representativeItemUuidByLive = new Map<string, string>();
    for (const it of liveItems) {
      if (!it.date) continue;
      const curUuid = representativeItemUuidByLive.get(it.liveUuid);
      const curItem = curUuid ? itemMap.get(curUuid) : null;
      if (!curItem || !curItem.date || it.date < curItem.date) {
        representativeItemUuidByLive.set(it.liveUuid, it.liveItemUuid);
      }
    }
    const representativeItemUuids = new Set(
      representativeItemUuidByLive.values()
    );

    // 「何を数えたか」をクリックで確認できるように、集計の内訳(どのツアーが
    // カウントされたか)もソースとして残しておく。
    type GrammarSource = { liveTitle: string; liveSlug: string; date: string };

    const pairCounts = new Map<string, number>();
    const pairNames = new Map<string, [string, string]>();
    const pairSources = new Map<string, GrammarSource[]>();
    const songAppearanceCount = new Map<string, number>();
    const openerCount = new Map<string, number>();
    const openerSources = new Map<string, GrammarSource[]>();
    const closerCount = new Map<string, number>();
    const closerSources = new Map<string, GrammarSource[]>();
    const middleCount = new Map<string, number>();
    const yearlyOpeners = new Map<string, Map<string, number>>();
    const yearlyOpenerSources = new Map<string, GrammarSource[]>();
    const nameByUuid = new Map<string, string>();

    for (const [liveItemUuid, rawList] of rawByItem) {
      if (!representativeItemUuids.has(liveItemUuid)) continue;
      const item = itemMap.get(liveItemUuid);
      if (!item || !item.date) continue;
      const year = item.date.slice(0, 4);
      const live = liveByUuid.get(item.liveUuid);
      const source: GrammarSource = {
        liveTitle: live?.title ?? "",
        liveSlug: live?.slug ?? "",
        date: item.date,
      };
      const pushSource = (map: Map<string, GrammarSource[]>, key: string) => {
        const list = map.get(key) ?? [];
        list.push(source);
        map.set(key, list);
      };

      const resolved = rawList.map((s) => resolveSongIdentity(s));
      const songOnly: { uuid: string; name: string }[] = [];
      for (let i = 0; i < resolved.length; i++) {
        const cur = resolved[i];
        if (!cur) continue;
        songOnly.push(cur);
        songAppearanceCount.set(cur.uuid, (songAppearanceCount.get(cur.uuid) ?? 0) + 1);
        nameByUuid.set(cur.uuid, cur.name);
        // 隣接判定: 生の並びで直前がsegment/未マッチだった場合は連続とみなさない
        const prev = i > 0 ? resolved[i - 1] : null;
        if (prev) {
          const key = `${prev.uuid}>>${cur.uuid}`;
          pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
          pairNames.set(key, [prev.name, cur.name]);
          pushSource(pairSources, key);
        }
      }

      if (songOnly.length === 0) continue;
      const opener = songOnly[0];
      const closer = songOnly[songOnly.length - 1];
      openerCount.set(opener.uuid, (openerCount.get(opener.uuid) ?? 0) + 1);
      pushSource(openerSources, opener.uuid);
      closerCount.set(closer.uuid, (closerCount.get(closer.uuid) ?? 0) + 1);
      pushSource(closerSources, closer.uuid);
      for (let i = 1; i < songOnly.length - 1; i++) {
        const mid = songOnly[i];
        middleCount.set(mid.uuid, (middleCount.get(mid.uuid) ?? 0) + 1);
      }

      const yearMap = yearlyOpeners.get(year) ?? new Map<string, number>();
      yearMap.set(opener.name, (yearMap.get(opener.name) ?? 0) + 1);
      yearlyOpeners.set(year, yearMap);
      pushSource(yearlyOpenerSources, `${year}::${opener.name}`);
    }

    const topPairs = Array.from(pairCounts.entries())
      .map(([key, count]) => {
        const [prevUuid] = key.split(">>");
        const total = songAppearanceCount.get(prevUuid) ?? count;
        const [from, to] = pairNames.get(key) as [string, string];
        return {
          from,
          to,
          count,
          total,
          rate: total > 0 ? count / total : 0,
          sources: pairSources.get(key) ?? [],
        };
      })
      .filter((p) => p.count >= 3)
      .sort((a, b) => b.rate - a.rate || b.count - a.count)
      .slice(0, 20);

    const topOpeners = Array.from(openerCount.entries())
      .map(([uuid, count]) => ({
        name: nameByUuid.get(uuid) ?? uuid,
        count,
        sources: openerSources.get(uuid) ?? [],
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const topClosers = Array.from(closerCount.entries())
      .map(([uuid, count]) => ({
        name: nameByUuid.get(uuid) ?? uuid,
        count,
        sources: closerSources.get(uuid) ?? [],
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // オープナー/クローザー「専任」曲(中盤・逆側の役割には出ない)
    const openerSpecialists = Array.from(openerCount.entries())
      .filter(
        ([uuid, count]) =>
          count >= 2 && !middleCount.has(uuid) && !closerCount.has(uuid)
      )
      .map(([uuid, count]) => ({
        name: nameByUuid.get(uuid) ?? uuid,
        count,
        sources: openerSources.get(uuid) ?? [],
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
    const closerSpecialists = Array.from(closerCount.entries())
      .filter(
        ([uuid, count]) =>
          count >= 2 && !middleCount.has(uuid) && !openerCount.has(uuid)
      )
      .map(([uuid, count]) => ({
        name: nameByUuid.get(uuid) ?? uuid,
        count,
        sources: closerSources.get(uuid) ?? [],
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const yearlyOpenerTop = Array.from(yearlyOpeners.entries())
      .map(([year, m]) => {
        const sorted = Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
        const topSong = sorted[0]?.[0] ?? null;
        return {
          year,
          topSong,
          count: sorted[0]?.[1] ?? 0,
          sources: topSong
            ? yearlyOpenerSources.get(`${year}::${topSong}`) ?? []
            : [],
        };
      })
      .sort((a, b) => a.year.localeCompare(b.year));

    // ツアー内の変化: 同一liveUuid配下で複数日程がある場合、初日と最終日の
    // セトリを比較し、入れ替わった曲を抽出する。
    const itemsByLive = new Map<string, typeof liveItems>();
    for (const it of liveItems) {
      const list = itemsByLive.get(it.liveUuid) ?? [];
      list.push(it);
      itemsByLive.set(it.liveUuid, list);
    }
    const tourDiffs: {
      liveTitle: string;
      liveSlug: string;
      firstDate: string;
      lastDate: string;
      added: string[];
      removed: string[];
    }[] = [];
    for (const [liveUuid, items] of itemsByLive) {
      const dated = items
        .filter((it) => !!it.date)
        .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
      if (dated.length < 2) continue;
      const first = dated[0];
      const last = dated[dated.length - 1];
      const namesOf = (itemUuid: string): Set<string> =>
        new Set(
          (rawByItem.get(itemUuid) ?? [])
            .map((s) => resolveSongIdentity(s))
            .filter((x): x is { uuid: string; name: string } => !!x)
            .map((x) => x.name)
        );
      const firstNames = namesOf(first.liveItemUuid);
      const lastNames = namesOf(last.liveItemUuid);
      const added = Array.from(lastNames).filter((n) => !firstNames.has(n));
      const removed = Array.from(firstNames).filter((n) => !lastNames.has(n));
      if (added.length === 0 && removed.length === 0) continue;
      const live = liveByUuid.get(liveUuid);
      if (!live) continue;
      tourDiffs.push({
        liveTitle: live.title,
        liveSlug: live.slug,
        firstDate: first.date as string,
        lastDate: last.date as string,
        added,
        removed,
      });
    }
    tourDiffs.sort(
      (a, b) => b.added.length + b.removed.length - (a.added.length + a.removed.length)
    );

    // ----- 作品別のライブ採用傾向 -----
    // songStats(代表曲・演奏統計)を discographyUuid でグルーピングし、
    // 作品ごとの「ライブ再現率(収録曲のうち何曲がライブ演奏されたか)」と
    // 総演奏回数・初演奏日/最終演奏日を集計する。
    const discByUuidForTrends = new Map(
      discographies.map((d) => [d.discographyUuid, d])
    );
    type WorkTrend = {
      discographyUuid: string;
      discographyTitle: string;
      discographySlug: string;
      releaseDate: string | null;
      songCount: number;
      playedSongCount: number;
      totalPlays: number;
      firstPlayedDate: string | null;
      lastPlayedDate: string | null;
    };
    const workTrendsMap = new Map<string, WorkTrend>();
    for (const stat of songStats) {
      if (!stat.discographyUuid) continue;
      const disc = discByUuidForTrends.get(stat.discographyUuid);
      if (!disc) continue;
      const cur: WorkTrend = workTrendsMap.get(stat.discographyUuid) ?? {
        discographyUuid: stat.discographyUuid,
        discographyTitle: disc.title,
        discographySlug: disc.slug,
        releaseDate: disc.releaseDate ?? null,
        songCount: 0,
        playedSongCount: 0,
        totalPlays: 0,
        firstPlayedDate: null,
        lastPlayedDate: null,
      };
      cur.songCount += 1;
      if (stat.totalPlays > 0) {
        cur.playedSongCount += 1;
        cur.totalPlays += stat.totalPlays;
        if (!cur.firstPlayedDate || (stat.firstPlayedDate && stat.firstPlayedDate < cur.firstPlayedDate)) {
          cur.firstPlayedDate = stat.firstPlayedDate;
        }
        if (!cur.lastPlayedDate || (stat.lastPlayedDate && stat.lastPlayedDate > cur.lastPlayedDate)) {
          cur.lastPlayedDate = stat.lastPlayedDate;
        }
      }
      workTrendsMap.set(stat.discographyUuid, cur);
    }
    const workTrends = Array.from(workTrendsMap.values())
      .map((w) => ({
        ...w,
        coverageRate: w.songCount === 0 ? 0 : Math.round((w.playedSongCount / w.songCount) * 1000) / 1000,
      }))
      .sort((a, b) => b.totalPlays - a.totalPlays);

    await writeDataJson("setlist-grammar.json", {
      topPairs,
      topOpeners,
      topClosers,
      openerSpecialists,
      closerSpecialists,
      yearlyOpenerTop,
      tourDiffs: tourDiffs.slice(0, 15),
      workTrends,
    });
    console.log(
      `[setlist-grammar] pairs=${pairCounts.size} openers=${openerCount.size} closers=${closerCount.size} tourDiffs=${tourDiffs.length} workTrends=${workTrends.length}`
    );
  }  // サイト既定のOG画像にトップと同じ数字を載せるため、集計値を返す
  return {
    songCount: siteStats.songCount,
    liveItemCount: siteStats.liveItemCount,
    performanceCount: siteStats.performanceCount,
  };
};

/**
 * Reol を中心とした関係者の MusicBrainz リレーション情報を集約し、
 * `static/data/relations.json` および `public/static/data/relations.json` に書き出す。
 *
 * - `master/relations.json` があればそれを利用（手動編集 / キャッシュ）
 * - 無い場合のみ MusicBrainz API を 32 人ぶん並列で叩いて取得
 */
const RELATIONS_ARTIST_IDS: Record<string, string> = {
  Reol: "aea6ccea-deb0-44bb-886e-d91aa4c358bf",
  Giga: "fc7a99ac-32f0-4e2a-a2eb-03670470003d",
  "L.Petty": "cbd6676a-3dbe-4ada-a3c7-086d880820b0",
  かめりあ: "151bb385-1af0-40b6-9269-bf2ed982311f",
  niki: "2b6c2118-2eaa-42bf-9bab-82a83516bcd0",
  "monaca:factory": "15754432-7e9b-46a5-84c3-201b3ae1eeaa",
  EZFG: "81437e75-e52f-4d7d-bc9b-44da4d6b15b3",
  takamatt: "dd32b71a-83bb-4661-807d-969e55e8f97b",
  梅とら: "3b4c42b2-ee06-4e16-a512-93c834ee11c0",
  nqrse: "d6402d9b-652f-4f93-9e04-1c0d43bfd707",
  ミト: "cd8fcaa2-7217-483b-8b63-4f7e5b0689d7",
  瀬恒啓: "b624cc31-5949-450a-9605-f8272be5b091",
  NARASAKI: "71a707de-a665-4ad5-917b-7735e73c465d",
  ケンモチヒデフミ: "13ab45e0-ec9c-4b81-941c-1f6af00ad881",
  "Masayoshi Iimori": "aa401904-de90-4d24-9bb5-ee61a5a63e2b",
  KOTONOHOUSE: "c4e45a3c-aaa5-4ca8-9311-0e7aa161c9c8",
  "Al Swettenham": "e8e3bf28-64da-4985-95b1-6cddba9b9c20",
  ツミキ: "31ee7f64-3057-4eb5-93a4-7e8e7bc2f4d5",
  MONJOE: "d2ea484b-0c68-4d3a-a052-498e436ffce0",
  "LDN Noise": "9bd7b6a6-d0b6-47f5-a62b-04dade95f5d1",
  板井直樹: "a385aba2-6068-441a-969c-3f7e16608d98",
  "FAKE TYPE.": "e959608b-e13f-42a9-8fa3-4977d44c77f2",
  "Geek Boy": "eafa05df-9294-48f2-87eb-327a9f1744a3",
  HONNWAKA88: "84b354fa-416c-479c-9c3d-86d0e4591097",
  "Ivan Kwong": "220a03ac-c156-432d-a879-b8cf7cd08498",
  ピエール中野: "64229378-b6d2-4523-9216-5b39551dc4c9",
  "Yoshi Warashina": "5bf4c377-f932-492c-8ac4-83e65e6b46c1",
  藤浪潤一郎: "758ed564-be5a-4861-b725-f00825079568",
  八反田亮太: "50881902-fe69-425e-903a-5ec58f2a2bf7",
  北澤聖士: "439c99ae-be7b-43de-a575-0a7c7d694372",
  MAQUMA: "035a0d14-2fc0-48e1-bece-f408c9b4986f",
  "(sic)boy": "c88171c1-d78a-4c19-a603-58192b17151f",
};

const createRelationsNodes = async ({
  actions,
  createNodeId,
  createContentDigest,
}: SourceNodesArgs) => {
  const { createNode } = actions;
  let relations: { name: string; releases: MbRecord[] }[] = [];
  const masterPath = "./master/relations.json";
  if (await fileExists(masterPath)) {
    relations = JSON.parse((await fs.readFile(masterPath)).toString());
    console.log(
      `[relations] using cached ${masterPath} (${relations.length} artists)`
    );
  } else {
    console.log(
      `[relations] fetching from MusicBrainz API for ${
        Object.keys(RELATIONS_ARTIST_IDS).length
      } artists (this may take several minutes)…`
    );
    const service = new MusicBrainzService();
    const fetched = await Promise.all(
      Object.entries(RELATIONS_ARTIST_IDS).map(([name, id]) =>
        service.getArtistInfosRecursive(name, id)
      )
    );
    relations = fetched
      .map((artist) =>
        Object.entries(artist).map(([name, artistData]) => ({
          name,
          releases: artistData.sort(
            (a, b) =>
              +(a.date ?? "").replaceAll("-", "") -
              +(b.date ?? "").replaceAll("-", "")
          ),
        }))
      )
      .flat();
    // 取得結果を master にもキャッシュ
    await fs.mkdir("./master", { recursive: true });
    await fs.writeFile(masterPath, JSON.stringify(relations, null, 2));
  }

  createNode({
    id: createNodeId("Relations"),
    relations,
    internal: {
      type: "Relations",
      content: JSON.stringify(relations),
      contentDigest: createContentDigest(relations),
    },
  });

  await writeDataJson("relations.json", relations, { mirrorToStatic: true });
};

/**
 * クレジットの人物と担当を読む(plan/84)。正本は person・credit タブで、掲載承認を通った行だけが入る。
 * 手元で見た目を確かめる時だけ、CREDITS_FIXTURE にシートと同じ形の行の JSON({ person, credit })を
 * 指定すると、そちらを読む。本番のビルド(NODE_ENV=production)では使わない。
 */
const createCreditsNodes = async (
  sheet: SheetService,
  { actions, createNodeId, createContentDigest }: SourceNodesArgs
) => {
  let people: Person[];
  let credits: Credit[];
  const fixture = process.env.CREDITS_FIXTURE;
  if (fixture && process.env.NODE_ENV !== "production") {
    const rows = JSON.parse(await fs.readFile(fixture, "utf8")) as { person: unknown[][]; credit: unknown[][] };
    people = parsePeople(rows.person ?? []);
    credits = parseCredits(rows.credit ?? []);
    console.warn(`[credits] 手元の確認用データ(CREDITS_FIXTURE)を使います: people=${people.length} credits=${credits.length}`);
  } else {
    if (fixture) console.warn("[credits] 本番のビルドなので CREDITS_FIXTURE は使いません");
    [people, credits] = await Promise.all([sheet.getPeople(), sheet.getCredits()]);
    console.log(`[credits] people=${people.length} credits=${credits.length}`);
  }
  const data = { people, credits };
  actions.createNode({
    id: createNodeId("CreditsData"),
    ...data,
    internal: { type: "CreditsData", contentDigest: createContentDigest(data) },
  });
};

export const createSchemaCustomization: GatsbyNode["createSchemaCustomization"] = ({ actions }) => {
  const { createTypes } = actions;
  const typeDefs = `
    type DiscographyDiscographyWithSongs {
      themeColorPrimary: String
      themeColorSecondary: String
      # Spotify の作品(全件 null のビルドでもクエリできるよう明示定義。plan/85)
      spotifyAlbumId: String
      spotifyArtworkUrl: String
    }

    # 楽曲ソーターのジャケット画像URL(全曲nullのビルドでもクエリできるよう明示定義)
    type SongStatsSongStats {
      artworkUrl: String
    }

    type LiveLiveInfos {
      themeColorPrimary: String
      themeColorSecondary: String
      # 公式サイトの OGP(全件 null のビルドでもクエリできるよう明示定義)
      siteOgImage: String
      siteOgImageWidth: Int
      siteOgImageHeight: Int
    }

    # LIVE REPORT の OGP(全件 null のビルドでもクエリできるよう明示定義。plan/81)
    type LiveLiveInfosReports {
      ogImage: String
      ogImageWidth: Int
      ogImageHeight: Int
      ogSiteName: String
    }

    # クレジット(参加アーティスト・スタッフ。plan/84)。person・credit タブを読んだもの。タブが無い間は空
    type CreditsData implements Node @dontInfer {
      people: JSON
      credits: JSON
    }

    # トップページ用のビルド時統計(nextLive が null でもクエリできるよう明示定義)
    type SiteStats implements Node {
      siteStats: SiteStatsData
    }
    type SiteStatsData {
      songCount: Int!
      liveItemCount: Int!
      performanceCount: Int!
      nextLive: SiteStatsNextLive
      latestShow: SiteStatsLatestShow
    }
    type SiteStatsLatestShow {
      title: String
      itemName: String
      slug: String!
    }
    type SiteStatsNextLive {
      title: String
      itemName: String
      date: String
      place: String
      liveSlug: String
    }
  `;
  createTypes(typeDefs);
};

export const sourceNodes: GatsbyNode["sourceNodes"] = async (args) => {
  try {
    const sheet = new SheetService();
    await sheet.initialize();
    await Promise.all([
      createVideoNodes(sheet, args),
      createDiscographyNodes(sheet, args),
      createLiveNodes(sheet, args),
      createRecommendNodes(sheet, args),
      createPlaceNodes(sheet, args),
      createRelationsNodes(args),
      createPostsIndexNode(sheet, args),
      createCreditsNodes(sheet, args),
    ]);
    // disc/live のロード後に楽曲×ライブのインデックスを作る
    const siteOgStats = await createSongStatsNodes(sheet, args);
    const relive = await generateReliveData({
      liveJsonPath: "static/data/live.json",
      discographyJsonPath: "static/data/discography.json",
      venueLayoutOverridesPath: "src/data/relive/venue-layout-overrides.json",
      outputDir: "static/relive/generated",
      mirrorOutputDir: "public/relive/generated",
    });
    console.log(
      `[relive] generated=${relive.manifest.counts.setlists} setlists, ` +
        `tracks=${relive.manifest.counts.tracks}, venues=${relive.manifest.counts.venues}`
    );
    // ファンタイプ診断のタイプ別OG画像(16枚)を static/public の両方へ生成する
    const og = await generateReolTypeOgImages({
      outputDir: "static/reol-type-og",
      mirrorOutputDir: "public/reol-type-og",
    });
    console.log(`[reol-type-og] generated=${og.generated}, skipped=${og.skipped}`);
    // サイト既定のOG画像(SEO.tsxのOG_IMAGEが参照)を static/public の両方へ生成する
    const siteOg = await generateSiteOgImage({
      outputDir: "static",
      mirrorOutputDir: "public",
      stats: siteOgStats,
    });
    console.log(`[site-og] generated=${siteOg.generated}, skipped=${siteOg.skipped}`);
  } catch (error) {
    console.error(error);
  }
};

export const onCreateWebpackConfig: GatsbyNode["onCreateWebpackConfig"] = ({
  actions,
  stage,
  loaders,
}) => {
  actions.setWebpackConfig({
    module: {
      rules: [
        {
          test: /\.md$/,
          type: "asset/source",
        },
        // Leaflet / react-leaflet は window を参照するため SSR ビルドでは null 化
        ...(stage === "build-html" || stage === "develop-html"
          ? [
              {
                test: /node_modules\/(leaflet|@react-leaflet|react-leaflet)\//,
                use: loaders.null(),
              },
            ]
          : []),
      ],
    },
  });
};

// ----- 記事 & 会場の静的ページを生成 -----
export const onCreatePage: GatsbyNode["onCreatePage"] = ({ page, actions }) => {
  // リデザイン比較用の /design-preview/ は開発時のみ生成し、本番ビルドには含めない
  if (process.env.NODE_ENV === "production" && page.path.startsWith("/design-preview")) {
    actions.deletePage(page);
    return;
  }

  const context = (page.context ?? {}) as Record<string, unknown>;

  // HOME の「読みもの」(plan/59): 公開日時の新しい順に、大きく出す1本+カルーセルの HOME_ARTICLE_COUNT 本を渡す。
  // 限定公開(plan/43)と公開日時の無い記事は出さない。予約公開の記事は HOME 側で公開日時を過ぎるまで外すので、その本数だけ多めに渡す。
  // 記事が0本なら空配列で、欄を出さない(本番で /articles/ が無い時にリンク切れにしない)。日本語の HOME だけで使う
  if (page.path === "/" && !context.lang && context.homeArticles === undefined) {
    let homeArticles: { slug: string; title: string; songTitle: string; createdAt: string | null; publishedAt: string | null; cover: string | null; ogImage: string | null }[] = [];
    try {
      // 手で書いたガイド(guides.ts。曲に付かないので songTitle は空)と記録(plan/72)も、楽曲記事と同じ並びに入れる。
      // announce が false の記事(PHOTO から移した過去の記録など)は、新着として出さない
      const songArticles = loadSongArticles(process.cwd());
      const recordArticles = loadRecordArticles(
        process.cwd(),
        new Map([...songArticles.map((a) => [a.article.slug as string, a.article.id] as const), ...GUIDE_ARTICLES.map((g) => [g.slug, g.id] as const)])
      );
      const listed: { slug: string; title: string; songTitle: string; createdAt: string | null; publishedAt: string | null; covers?: { cover: string | null; ogImage: string | null } }[] = [
        ...songArticles
          .filter((a) => a.article.status !== "unlisted" && a.article.publishedAt && a.article.announce !== false)
          .map((a) => ({
            slug: a.article.slug as string,
            title: a.parsed.title,
            songTitle: a.article.songTitle,
            createdAt: (a.article.createdAt ?? null) as string | null,
            publishedAt: (a.article.publishedAt ?? null) as string | null,
          })),
        ...GUIDE_ARTICLES.map((g) => ({ slug: g.slug, title: g.title, songTitle: "", createdAt: g.publishedAt, publishedAt: g.publishedAt })),
        ...recordArticles
          .filter((a) => a.article.status !== "unlisted" && a.article.publishedAt && a.article.announce !== false)
          .map((a) => ({
            slug: a.article.slug as string,
            title: a.parsed.title,
            songTitle: "",
            createdAt: (a.article.createdAt ?? null) as string | null,
            publishedAt: (a.article.publishedAt ?? null) as string | null,
            // 記録の表紙は、ビルドが表紙の写真から作る(createPages の中)
            covers: recordCoverPaths(a.article.slug as string, a.article.contentSha256, a.media),
          })),
      ].sort((x, y) => String(y.publishedAt).localeCompare(String(x.publishedAt)));
      const scheduledCount = listed.filter((a) => !isReleased(a.publishedAt, BUILT_AT)).length;
      homeArticles = listed.slice(0, 1 + HOME_ARTICLE_COUNT + scheduledCount).map(({ covers, ...a }) => ({
        ...a,
        // 表紙の画像(plan/59)。大きく出す1本は、より大きい OGP 画像(1200×630)も使う
        cover: covers ? covers.cover : articleCoverPath(a.slug),
        ogImage: covers ? covers.ogImage : articleOgImagePath(a.slug),
      }));
    } catch (e) {
      console.warn(`[articles] HOME の読みもの欄を作れませんでした: ${(e as Error).message}`);
    }
    actions.deletePage(page);
    actions.createPage({ ...page, context: { ...context, homeArticles, builtAt: BUILT_AT } });
    // ここで作り直したページには onCreatePage がもう一度呼ばれないので、各言語の HOME もここで作る
    // (2026-10-11〜10-18、これが無く /en/ などが 404 だった)。読みもの欄は日本語の HOME だけ
    for (const lang of ENABLED_LANGS) {
      actions.createPage({ ...page, path: localizePath(page.path, lang), context: { ...context, lang } });
    }
    return;
  }

  // 多言語ページ(plan/28): 翻訳済みのルートを言語ごとに /<lang>/... として複製する。
  // onCreatePage はテンプレートから作ったページでも呼ばれるので、曲詳細等もここで複製できる。
  // 複製したページでも再び呼ばれるため、context.lang を持つページ(=複製済み)は何もしない。
  if (context.lang) return;
  if (!isLocalizedRoute(page.path)) return;
  for (const lang of ENABLED_LANGS) {
    actions.createPage({
      ...page,
      path: localizePath(page.path, lang),
      context: { ...context, lang },
    });
  }
};

/**
 * クレジットを曲・LIVE・人物のページごとに組み立てる(plan/84)。曲ページへは収録行の UUID → 代表の曲 → 曲ページの順で
 * 結び付け、曲名では照合しない。公開用の credits.json には、ネタバレを除いた担当と、その人物だけを書く。
 */
type CreditShow = { uuid: string; label: string };
const assembleCreditPages = async (
  graphql: Parameters<NonNullable<GatsbyNode["createPages"]>>[0]["graphql"]
): Promise<{ assembled: AssembledCredits; showsByLive: Map<string, CreditShow[]> }> => {
  const result = await graphql<{
    creditsData: { people: Person[] | null; credits: Credit[] | null } | null;
    songStats: { songStats: { songUuid: string; slug: string }[] } | null;
    discography: {
      discographyWithSongs: {
        title: string | null;
        format: string | null;
        releaseDate: string | null;
        songs: { songUuid: string; songName: string | null }[];
      }[];
    } | null;
    live: {
      liveInfos: {
        liveUuid: string;
        slug: string;
        title: string;
        date: string;
        items: {
          liveItemUuid: string;
          slug: string;
          liveItemName: string | null;
          date: string;
          place: string | null;
          setList: { liveItemSongUuid: string; liveItemSongName: string }[];
        }[];
      }[];
    } | null;
  }>(`
    query CreditPagesData {
      creditsData {
        people
        credits
      }
      songStats {
        songStats {
          songUuid
          slug
        }
      }
      discography {
        discographyWithSongs {
          title
          format
          releaseDate
          songs {
            songUuid
            songName
          }
        }
      }
      live {
        liveInfos {
          liveUuid
          slug
          title
          date
          items {
            liveItemUuid
            slug
            liveItemName
            date
            place
            setList {
              liveItemSongUuid
              liveItemSongName
            }
          }
        }
      }
    }
  `);
  if (result.errors) console.error("[credits] GraphQLクエリでエラーが発生しました", result.errors);
  const data = result.data;
  const people = data?.creditsData?.people ?? [];
  const credits = data?.creditsData?.credits ?? [];
  const discs = data?.discography?.discographyWithSongs ?? [];
  const canonical = buildCanonicalUuidMap(
    discs.flatMap((disc) =>
      disc.songs.map((s) => ({ songUuid: s.songUuid, songName: s.songName, isCover: disc.format === COVER_FORMAT }))
    )
  );
  const statsSlug = new Map((data?.songStats?.songStats ?? []).map((s) => [s.songUuid, s.slug]));
  const lives = (data?.live?.liveInfos ?? []).filter((l) => l.items.length > 0);
  const showLabel = (it: { liveItemName: string | null; place: string | null; date: string }) =>
    it.liveItemName || it.place || it.date;
  const catalog: CreditCatalog = {
    songs: discs.flatMap((disc) =>
      disc.songs.map((s) => {
        const slug = statsSlug.get(canonical.get(s.songUuid) ?? s.songUuid);
        return {
          uuid: s.songUuid,
          title: s.songName ?? "",
          workTitle: disc.title,
          date: disc.releaseDate,
          pagePath: slug ? `/songs/${slug}/` : null,
        };
      })
    ),
    lives: lives.map((l) => {
      const items = [...l.items].sort((a, b) => a.date.localeCompare(b.date));
      return {
        uuid: l.liveUuid,
        title: l.title,
        date: l.date,
        // 公演が 1 つだけの LIVE は、公演ページが詳細ページの役をする(ツアーのページは作られない)
        pagePath: items.length >= 2 ? `/live/tour/${l.slug}/` : `/live/${items[0].slug}/`,
        items: items.map((it) => ({ uuid: it.liveItemUuid, date: it.date, label: showLabel(it), pagePath: `/live/${it.slug}/` })),
      };
    }),
    itemSongs: lives.flatMap((l) =>
      l.items.flatMap((it) =>
        it.setList.map((s, i) => ({
          uuid: s.liveItemSongUuid,
          liveItemUuid: it.liveItemUuid,
          order: i + 1,
          title: s.liveItemSongName.replace(/<br\s*\/?>/gi, " / ").trim(),
        }))
      )
    ),
  };
  const assembled = assembleCredits(people, credits, catalog, new Date(BUILT_AT));
  const showsByLive = new Map(
    catalog.lives.map((l) => [l.uuid, l.items.map((it) => ({ uuid: it.uuid, label: it.label }))])
  );
  // 人物は、担当がまだ無い人も載せる(登録の公開を確かめられるように)。ネタバレの担当しか無い人だけは、ツアーが終わるまで載せない
  const publicPeople = new Set(assembled.publicCredits.map((c) => c.personUuid));
  const creditedPeople = new Set(credits.map((c) => c.personUuid));
  await writeDataJson("credits.json", {
    people: people.filter((p) => publicPeople.has(p.uuid) || !creditedPeople.has(p.uuid)),
    credits: assembled.publicCredits,
  });
  console.log(
    `[credits] songs=${assembled.bySongPage.size} lives=${assembled.byLive.size} people=${assembled.people.length} public=${assembled.publicCredits.length}`
  );
  return { assembled, showsByLive };
};

export const createPages: GatsbyNode["createPages"] = async ({
  actions,
  graphql,
}) => {
  const { createPage } = actions;

  // 多言語ページ(plan/28): onCreatePage はサイト自身の createPages で作ったページには呼ばれないため、
  // テンプレートのページはここで翻訳済みルートを言語ごとに複製する。
  const createPageWithLocales = (page: Parameters<typeof createPage>[0]) => {
    createPage(page);
    if (!isLocalizedRoute(page.path)) return;
    for (const lang of ENABLED_LANGS) {
      createPage({
        ...page,
        path: localizePath(page.path, lang),
        context: { ...(page.context ?? {}), lang },
      });
    }
  };

  // クレジット(plan/84)。曲・LIVE のページへ渡し、人物ページを作る
  const { assembled: creditPages, showsByLive: creditShowsByLive } = await assembleCreditPages(graphql);
  const personTemplate = path.resolve("./src/templates/person.tsx");
  for (const page of creditPages.people) {
    createPageWithLocales({
      path: `/people/${page.person.slug}/`,
      component: personTemplate,
      context: page,
    });
  }
  // 人物の一覧。人物ページが 1 つも無い間は作らない
  if (creditPages.people.length > 0) {
    createPageWithLocales({
      path: "/people/",
      component: path.resolve("./src/templates/people.tsx"),
      context: { rows: buildPeopleIndex(creditPages.people, new Date(BUILT_AT)) },
    });
  }

  // リリースノート(plan/87)。日本語版だけ。データの分はデプロイ前に scripts/collect-site-updates.ts が書いたファイルから(無ければ手書きの分だけ)
  const updatesPath = ".updates-local/updates.json";
  const updateDays: UpdateDay[] = existsSync(updatesPath) ? JSON.parse(await fs.readFile(updatesPath, "utf8")).days : [];
  const personPaths = new Set(creditPages.people.map((p) => `/people/${p.person.slug}/`));
  const updateDates = Array.from(new Set([...updateDays.map((d) => d.date), ...SITE_UPDATE_NOTES.map((n) => n.date)])).sort().reverse();
  const updateMonths = Array.from(new Set(updateDates.map((d) => d.slice(0, 7)))).map((month, i) => ({
    month,
    path: i === 0 ? "/updates/" : `/updates/${month}/`,
  }));
  for (const { month, path: pagePath } of updateMonths) {
    createPage({
      path: pagePath,
      component: path.resolve("./src/templates/updates.tsx"),
      context: {
        month,
        months: updateMonths,
        days: updateDates
          .filter((date) => date.startsWith(month))
          .map((date) => ({
            date,
            notes: SITE_UPDATE_NOTES.filter((n) => n.date === date),
            // 人物は、ページを作った人だけリンクにする(曲ページの無い曲だけに参加した人などは、ページが無い)
            groups: (updateDays.find((d) => d.date === date)?.groups ?? []).map((g) =>
              g.kind === "person" ? { ...g, items: g.items.map((i) => ({ ...i, to: i.to && personPaths.has(i.to) ? i.to : null })) } : g
            ),
          })),
      },
    });
  }

  // 記事ページ — slugは記事データと同期が必要（markdownインポートを含むため直接import不可）
  const articleSlugs = [
    "live-tips-first-timer",
    "venue-guide-overview",
  ];
  const articleTemplate = path.resolve("./src/templates/article.tsx");
  articleSlugs.forEach((slug) => {
    createPage({
      path: `/bijigaku-navi/articles/${slug}/`,
      component: articleTemplate,
      context: { slug },
    });
  });

  // 会場ページ
  const { VENUES_2026 } = require("./src/data/venues");
  const venueTemplate = path.resolve("./src/templates/venue.tsx");
  VENUES_2026.forEach((venue: { id: string }) => {
    createPage({
      path: `/bijigaku-navi/venue/${venue.id}/`,
      component: venueTemplate,
      context: { venueId: venue.id },
    });
  });

  // Reolファンタイプ診断 — 全16タイプの詳細ページ
  const typeCodes = [
    'FGSA', 'FGSI', 'FGQA', 'FGQI',
    'FESA', 'FESI', 'FEQA', 'FEQI',
    'BGSA', 'BGSI', 'BGQA', 'BGQI',
    'BESA', 'BESI', 'BEQA', 'BEQI',
  ];
  const typeDetailTemplate = path.resolve("./src/templates/reol-type-detail.tsx");
  typeCodes.forEach((code) => {
    createPageWithLocales({
      path: `/quiz/reol-type/types/${code.toLowerCase()}/`,
      component: typeDetailTemplate,
      context: { typeCode: code },
    });
  });

  // ----- 曲詳細ハブページ(/songs/<slug>/) -----
  // SongStats(演奏統計 + plays)と Discography(クレジット等の追加メタ)を
  // songUuid で結合し、曲ごとに1ページ生成する。
  const songResult = await graphql<{
    songStats: {
      songStats: {
        songUuid: string;
        slug: string;
        songName: string;
        discographyUuid: string | null;
        discographySlug: string | null;
        totalPlays: number;
        firstPlayedDate: string | null;
        lastPlayedDate: string | null;
        musicVideoUrl: string | null;
        downloadUrl: string | null;
        plays: {
          date: string;
          place: string | null;
          liveTitle: string;
          liveSlug: string;
          liveItemSlug: string;
          liveItemName: string | null;
          liveItemSongUuid: string;
          youtubeVideoId: string | null;
        }[];
      }[];
    } | null;
    discography: {
      discographyWithSongs: {
        discographyUuid: string;
        title: string | null;
        format: string | null;
        releaseDate: string | null;
        name: string | null;
        reports: {
          discographyRepoUuid: string;
          discographyReportName: string;
          discographyReportUrl: string;
        }[];
        posts: {
          discographyPostUuid: string;
          discographyPostId: string;
          discographyPostHTML: string;
        }[];
        songs: {
          songUuid: string;
          slug: string;
          songName: string | null;
          songNo: number | null;
          discographyTitle: string | null;
          lyricUrl: string | null;
          spotifyTrackId: string | null;
          lyricMember: string | null;
          musicMember: string | null;
          lyricVideoUrl: string | null;
          liveVideoUrl: string | null;
          tieupDescription: string | null;
        }[];
      }[];
    } | null;
  }>(`
    query SongPagesData {
      songStats {
        songStats {
          songUuid
          slug
          songName
          discographyUuid
          discographySlug
          totalPlays
          firstPlayedDate
          lastPlayedDate
          musicVideoUrl
          downloadUrl
          plays {
            date
            place
            liveTitle
            liveSlug
            liveItemSlug
            liveItemName
            liveItemSongUuid
            youtubeVideoId
          }
        }
      }
      discography {
        discographyWithSongs {
          discographyUuid
          title
          format
          releaseDate
          name
          reports {
            discographyRepoUuid
            discographyReportName
            discographyReportUrl
          }
          posts {
            discographyPostUuid
            discographyPostId
            discographyPostHTML
          }
          songs {
            songUuid
            slug
            songName
            songNo
            discographyTitle
            lyricUrl
            spotifyTrackId
            lyricMember
            musicMember
            lyricVideoUrl
            liveVideoUrl
            tieupDescription
          }
        }
      }
    }
  `);

  if (songResult.errors) {
    console.error("[songs] GraphQLクエリでエラーが発生しました", songResult.errors);
  } else {
    const songStats = songResult.data?.songStats?.songStats ?? [];
    // songUuid → クレジット等の追加メタ(discography ノードとの結合)
    const creditByUuid = new Map(
      (songResult.data?.discography?.discographyWithSongs ?? [])
        .flatMap((disc) => disc.songs)
        .map((song) => [song.songUuid, song])
    );
    // discographyUuid → 収録曲一覧(同アルバム内回遊用。曲順でソート)
    const albumSongsByDiscUuid = new Map(
      (songResult.data?.discography?.discographyWithSongs ?? []).map((disc) => [
        disc.discographyUuid,
        [...disc.songs]
          .sort((a, b) => (a.songNo ?? 0) - (b.songNo ?? 0))
          .map((s) => ({
            songUuid: s.songUuid,
            slug: s.slug,
            songName: s.songName ?? "",
          })),
      ])
    );

    // 楽曲ページは代表曲(songStats)にしか存在しないため、アルバム収録曲の
    // リンク先slugは songUuid → 曲名 の順で代表曲へ解決する(解決不能ならリンクなし)
    const statsSlugByUuid = new Map(songStats.map((s) => [s.songUuid, s.slug]));
    const statsSlugByName = new Map(songStats.map((s) => [s.songName, s.slug]));

    // ----- 楽曲記事(読みもの) /articles/ ・ /articles/<slug>/ (plan/29) -----
    // 通常ビルドは content/articles の公開記事だけ。ARTICLES_PREVIEW=1 のときだけ staging も含め、
    // プレビュー記事は noindex(サイトマップからも除外)。未公開記事はページ自体を作らない。
    // 曲ページとの対応は管理表「song対応」の収録uuid → 代表uuid → 曲ページの順で解決し、曲名では照合しない。
    const articlesBySongUuid = new Map<string, { slug: string; title: string; publishedAt: string | null }[]>();
    {
      const songArticles = loadSongArticles(process.cwd());
      const canonicalSongUuid = buildCanonicalUuidMap(
        (songResult.data?.discography?.discographyWithSongs ?? []).flatMap((disc) =>
          disc.songs.map((s) => ({
            songUuid: s.songUuid,
            songName: s.songName,
            isCover: disc.format === COVER_FORMAT,
          }))
        )
      );
      const statsByUuid = new Map(songStats.map((s) => [s.songUuid, s]));
      const articleTemplate = path.resolve("./src/templates/song-article.tsx");

      // 記事別デザインが登録表で指定した公演(plan/31)。公演名・日付・会場・セットリストを渡す
      type LiveRef = {
        liveItemUuid: string;
        liveTitle: string;
        liveItemName: string | null;
        date: string;
        place: string | null;
        path: string;
        setList: { name: string; type: string | null }[];
      };
      const liveRefByUuid = new Map<string, LiveRef>();
      const wantedLiveItems = new Set(
        songArticles.flatMap(({ article }) => DESIGN_MANIFEST[article.id]?.liveItemUuids ?? [])
      );
      if (wantedLiveItems.size > 0) {
        const liveRefResult = await graphql<{
          live: {
            liveInfos: {
              title: string;
              items: {
                liveItemUuid: string;
                slug: string;
                liveItemName: string | null;
                date: string;
                place: string | null;
                setList: { liveItemSongName: string; type: string | null }[];
              }[];
            }[];
          } | null;
        }>(`
          query SongArticleLiveRefs {
            live {
              liveInfos {
                title
                items {
                  liveItemUuid
                  slug
                  liveItemName
                  date
                  place
                  setList {
                    liveItemSongName
                    type
                  }
                }
              }
            }
          }
        `);
        for (const live of liveRefResult.data?.live?.liveInfos ?? []) {
          for (const item of live.items) {
            if (!wantedLiveItems.has(item.liveItemUuid)) continue;
            liveRefByUuid.set(item.liveItemUuid, {
              liveItemUuid: item.liveItemUuid,
              liveTitle: live.title,
              liveItemName: item.liveItemName,
              date: item.date,
              place: item.place,
              path: `/live/${item.slug}/`,
              setList: item.setList.map((s) => ({ name: s.liveItemSongName, type: s.type })),
            });
          }
        }
      }

      const indexEntries: {
        /** 記事ID(一覧のいいね数の問い合わせに使う) */
        id: string;
        slug: string;
        title: string;
        songTitle: string;
        versionLabel: string | null;
        summary: string | null;
        createdAt: string | null;
        publishedAt: string | null;
        seriesSlug: string;
        tags: string[];
        /** 一覧でまとめる作品(シングルよりアルバム・EP を優先。アルバムの絞り込みにも使う)。無ければ null */
        album: { title: string; releaseDate: string | null; trackNo: number | null } | null;
        /** カードの表紙の画像。無ければ null */
        cover: string | null;
        preview: boolean;
        /** 限定公開(plan/43)。運営のログイン時だけ一覧に出す */
        unlisted: boolean;
        /** 公開日以降の表示回数(GA4。plan/46)。取れていない時・公開日時の無い記事は null */
        pageViews: number | null;
        /** 手で書いたガイド(guides.ts。いいねが無いので、一覧でいいね数を出さない)か、記録(plan/72)。楽曲記事には無い */
        kind?: "guide" | "record";
        /** 記録の出来事の日付(YYYY-MM-DD)。一覧のカードに出し、並び順にも使う */
        eventDate?: string | null;
        eventDateEnd?: string | null;
        /** false なら HOME の新着と RSS に出さない(plan/72)。無ければ出す */
        announce?: boolean;
      }[] = [];
      // 表示回数はデプロイ前に scripts/fetch-article-pageviews.ts が書いたファイルから(無ければ数を出さない)
      const pageViewsPath = ".analytics-local/article-pageviews.json";
      const pageViewsFile: PageViewsFile | null = existsSync(pageViewsPath)
        ? JSON.parse(await fs.readFile(pageViewsPath, "utf8"))
        : null;
      if (pageViewsFile) console.log(`[articles] 表示回数: ${pageViewsFile.fetchedAt} に GA から取得したもの`);
      // 記事ページは、関連記事(全記事のタグがそろってから選ぶ)を入れてから最後にまとめて作る
      const articlePages: { page: Parameters<typeof createPage>[0]; self: { id: string; seriesSlug: string; tags: string[]; relatedArticleIds: string[] } }[] = [];
      const relatedCandidates: RelatedCandidate[] = [];

      for (const { article, parsed, preview } of songArticles) {
        const slug = article.slug as string;
        // 限定公開(plan/43): 記事ページだけ作る。一覧・関連・曲ページには出さず、noindex(サイトマップからも外れる)
        const unlisted = article.status === "unlisted";
        const songPages = new Map<
          string,
          { songUuid: string; slug: string; songName: string; musicVideoUrl: string | null }
        >();
        for (const uuid of article.songRefs) {
          const stats = statsByUuid.get(canonicalSongUuid.get(uuid) ?? uuid);
          if (stats) {
            songPages.set(stats.slug, {
              songUuid: stats.songUuid,
              slug: stats.slug,
              songName: stats.songName,
              musicVideoUrl: stats.musicVideoUrl,
            });
          }
        }
        if (songPages.size === 0) {
          console.warn(`[articles] ${article.id}: 対応する曲ページが見つからないため曲ページへのリンクを出しません`);
        }

        // 冒頭のMVリンクは、登録済みの公式MV(管理表の official_mv か、曲データの MV URL)または
        // 管理表の公式配信音源(official_audio。MVのない曲。plan/32)と動画IDが一致するときだけメディア部品にする。
        // 一致しなければ本文のリンクのまま
        let leadMedia: { index: number; videoId: string; href: string; text: string } | null = null;
        if (parsed.lead) {
          const leadId = youtubeVideoId(parsed.lead.href);
          const registered = new Set(
            [
              ...article.media.filter((m) => m.role === "official_mv" || m.role === "official_audio").map((m) => m.url),
              ...[...songPages.values()].map((p) => p.musicVideoUrl),
            ]
              .map((u) => youtubeVideoId(u))
              .filter((id): id is string => Boolean(id))
          );
          if (leadId && registered.has(leadId)) {
            leadMedia = { index: parsed.lead.index, videoId: leadId, href: parsed.lead.href, text: parsed.lead.text };
          } else {
            console.warn(`[articles] ${article.id}: 冒頭リンクが登録済みの公式MV・公式配信音源と一致しないため埋め込みにしません`);
          }
        }

        // 記事別デザイン(plan/30)。本文の版・段落が作成時と違えば使わず、共通テンプレートに戻す
        const designIssues = designProblems(article.id, {
          bodyRevision: article.bodyRevision,
          bodySha256: article.bodySha256,
          blocks: parsed.blocks,
        });
        if (designIssues.length > 0) {
          console.warn(`[articles] ${article.id}: 記事別デザインを使いません(${designIssues.join(" / ")})`);
        }

        // 締めのクレジット等に使う、サイトの確認済みデータ(収録作・発売日・作詞作曲)。収録uuidから引く
        // trackNo: その作品での曲順(読みもの一覧の「曲順」の並べ替えに使う)
        const releases = new Map<string, { title: string; format: string | null; releaseDate: string | null; artist: string | null; trackNo: number | null }>();
        let lyricMember: string | null = null;
        let musicMember: string | null = null;
        let tieup: string | null = null;
        for (const disc of songResult.data?.discography?.discographyWithSongs ?? []) {
          for (const s of disc.songs) {
            if (!article.songRefs.includes(s.songUuid)) continue;
            lyricMember = lyricMember ?? s.lyricMember;
            musicMember = musicMember ?? s.musicMember;
            tieup = tieup ?? (s.tieupDescription?.trim() || null);
            const title = disc.title ?? s.discographyTitle;
            if (title && !releases.has(disc.discographyUuid)) {
              releases.set(disc.discographyUuid, { title, format: disc.format, releaseDate: disc.releaseDate, artist: disc.name, trackNo: s.songNo ?? null });
            }
          }
        }
        // 演奏記録(サイトの演奏統計。代表曲の songStats)。対応する曲ページが1つの時だけ使う
        const statsForFacts =
          songPages.size === 1 ? statsByUuid.get([...songPages.values()][0].songUuid) ?? null : null;
        const songFacts = {
          lyricMember,
          musicMember,
          tieup,
          stats: statsForFacts
            ? {
                totalPlays: statsForFacts.totalPlays,
                firstPlayedDate: statsForFacts.firstPlayedDate,
                lastPlayedDate: statsForFacts.lastPlayedDate,
              }
            : null,
          releases: [...releases.values()].sort((a, b) =>
            (a.releaseDate ?? "9999").localeCompare(b.releaseDate ?? "9999")
          ),
        };
        // 読みものの分類(シリーズ+タグ)。楽曲記事は「曲を読む」、タグはサイトのデータから(src/utils/songArticles/series.ts)
        const series = seriesBySlug(SONG_ARTICLE_SERIES) ?? ARTICLE_SERIES[0];
        const tags = songArticleTags({
          releases: songFacts.releases,
          lyricMember: songFacts.lyricMember,
          musicMember: songFacts.musicMember,
          extra: article.tags,
        });

        const excerpt = article.summary ?? firstParagraphText(parsed);
        if (!unlisted) relatedCandidates.push({
          id: article.id,
          slug,
          title: parsed.title,
          songTitle: article.songTitle,
          seriesSlug: series.slug,
          tags,
          createdAt: article.createdAt ?? null,
          publishedAt: article.publishedAt ?? null,
        });
        articlePages.push({
          self: { id: article.id, seriesSlug: series.slug, tags, relatedArticleIds: article.relatedArticleIds ?? [] },
          page: {
          path: `/articles/${slug}/`,
          component: articleTemplate,
          context: {
            id: article.id,
            slug,
            title: parsed.title,
            songTitle: article.songTitle,
            versionLabel: article.versionLabel,
            description: excerpt,
            createdAt: article.createdAt ?? null,
            publishedAt: article.publishedAt,
            // Gatsby は pageContext の updatedAt を消すので、別の名前で渡す
            modifiedAt: article.updatedAt ?? null,
            series: { slug: series.slug, name: series.name },
            tags,
            bodyRevision: article.bodyRevision,
            blocks: parsed.blocks,
            leadMedia,
            songPages: [...songPages.values()].map(({ slug: s, songName }) => ({ slug: s, songName })),
            songFacts,
            liveRefs: (DESIGN_MANIFEST[article.id]?.liveItemUuids ?? []).flatMap((uuid) => {
              const ref = liveRefByUuid.get(uuid);
              if (!ref) console.warn(`[articles] ${article.id}: 公演 ${uuid} が見つからないため注記を出しません`);
              return ref ? [ref] : [];
            }),
            // 表紙を撮った OGP 画像(npm run articles:og)
            ogImage: articleOgImagePath(slug),
            designId: designIssues.length === 0 ? article.id : null,
            preview,
            noindex: preview || unlisted,
            unlisted,
            // 予約公開(公開日時が未来)。ページは置くが、サイトマップには載せない(plan/43)。
            // noindex にはしない(公開日時を過ぎても次のデプロイまで静的HTMLに残ってしまうため)
            scheduled: !isReleased(article.publishedAt, BUILT_AT),
            builtAt: BUILT_AT,
          },
          },
        });
        // 限定公開の記事も一覧の情報には入れる(静的HTMLには出さない。運営のログイン時だけ一覧に出す。plan/43)
        indexEntries.push({
          id: article.id,
          slug,
          title: parsed.title,
          songTitle: article.songTitle,
          versionLabel: article.versionLabel,
          summary: excerpt,
          createdAt: article.createdAt ?? null,
          publishedAt: article.publishedAt,
          seriesSlug: series.slug,
          tags,
          // 一覧でまとめる作品(シングルよりアルバム・EP を優先。タグは初出の作品のまま)
          album: ((r) => (r ? { title: r.title, releaseDate: r.releaseDate, trackNo: r.trackNo } : null))(groupingRelease(songFacts.releases)),
          cover: articleCoverPath(slug),
          preview,
          unlisted,
          pageViews: unlisted ? null : articlePageViews(pageViewsFile, slug, article.publishedAt),
          ...(article.announce === false ? { announce: false } : {}),
        });
        // 曲ページからの逆引き(通常ビルドでは公開記事だけ。プレビュー時は確認用にプレビュー記事も含む)
        for (const page of unlisted ? [] : songPages.values()) {
          const list = articlesBySongUuid.get(page.songUuid) ?? [];
          list.push({ slug, title: parsed.title, publishedAt: article.publishedAt ?? null });
          articlesBySongUuid.set(page.songUuid, list);
        }
      }

      // 関連記事(記事ページの下部。最大3本)を入れて記事ページを作る。
      // 予約公開の記事は、ページ側で公開日時を過ぎるまで外すので、その本数だけ多めに選んで渡す(plan/43)
      const scheduledCount = relatedCandidates.filter((c) => !isReleased(c.publishedAt, BUILT_AT)).length;
      for (const { page, self } of articlePages) {
        const related = pickRelatedArticles(self, relatedCandidates, 3 + scheduledCount).map(
          ({ slug: s, title: t, songTitle: st, publishedAt: p }) => ({
            slug: s,
            title: t,
            songTitle: st,
            publishedAt: p,
            cover: articleCoverPath(s),
          })
        );
        createPage({ ...page, context: { ...(page.context as object), related } });
      }

      // 手で書いたガイド(guides.ts。ページは src/pages/articles/<slug>.tsx)を一覧・シリーズ・RSS に入れる
      for (const g of GUIDE_ARTICLES) {
        if (indexEntries.some((a) => a.slug === g.slug)) {
          throw new Error(`[articles] ガイド「${g.id}」の slug「${g.slug}」が楽曲記事と重なっています`);
        }
        indexEntries.push({
          id: g.id,
          slug: g.slug,
          title: g.title,
          songTitle: "",
          versionLabel: null,
          summary: g.summary,
          createdAt: g.publishedAt,
          publishedAt: g.publishedAt,
          seriesSlug: g.seriesSlug,
          tags: g.tags,
          album: null,
          cover: articleCoverPath(g.slug),
          preview: false,
          unlisted: false,
          // 表示回数は出さない(渋谷編は公開した後に URL を移したので、公開日からの数にならない)
          pageViews: null,
          kind: "guide",
        });
      }

      // ----- 記録(kind: "record"。ライヴ・遠征・聖地巡礼・イベントの写真と動画の読みもの。plan/72) -----
      // 楽曲記事と同じ置き場(content/articles、プレビュー時は staging も)から読み、共通のテンプレートで描く。
      // 写真はここでページ用の大きさに作り直して public/articles-media/ に置く(前のビルドの分は先に消す)。
      // 曲ページからの逆引き(songRefs)はまだ出していない
      {
        resetRecordMediaDir(process.cwd());
        const recordTemplate = path.resolve("./src/templates/record-article.tsx");
        // slug は楽曲記事・ガイドとも重ならないこと(重なればここで止まる)
        const recordArticles = loadRecordArticles(process.cwd(), new Map(indexEntries.map((a) => [a.slug, a.id])));
        const recordCandidates: RelatedCandidate[] = [];
        const recordCovers = new Map<string, string | null>();
        const recordPages: { page: Parameters<typeof createPage>[0]; self: { id: string; seriesSlug: string; tags: string[]; relatedArticleIds: string[] } }[] = [];
        for (const { article, parsed, media, preview } of recordArticles) {
          const slug = article.slug as string;
          const unlisted = article.status === "unlisted";
          // シリーズが登録表にあることは、読み込みの検査(recordProblems)で確かめてある
          const series = seriesBySlug(article.seriesSlug) as ArticleSeries;
          const tags = article.tags ?? [];
          const built = await buildRecordMedia({ rootDir: process.cwd(), slug, contentSha256: article.contentSha256, media });
          recordCovers.set(slug, built.cover);
          // 検索結果などに出す説明。要約が無ければ、題名・出来事の日付・写真と動画の数だけで作る(本文から文を作らない)
          const photoCount = media.items.filter((m) => m.type === "photo").length;
          const videoCount = media.items.length - photoCount;
          const eventLabel = formatEventDate(article.eventDate, article.eventDateEnd);
          const counts = [photoCount > 0 ? `写真${photoCount}枚` : null, videoCount > 0 ? `動画${videoCount}本` : null].filter(Boolean).join("・");
          const description = article.summary ?? `${parsed.title}。${eventLabel ? `${eventLabel}の` : ""}${counts}。`;
          if (!unlisted) {
            recordCandidates.push({
              id: article.id,
              slug,
              title: parsed.title,
              songTitle: "",
              seriesSlug: series.slug,
              tags,
              createdAt: article.createdAt ?? null,
              publishedAt: article.publishedAt ?? null,
            });
          }
          recordPages.push({
            self: { id: article.id, seriesSlug: series.slug, tags, relatedArticleIds: article.relatedArticleIds ?? [] },
            page: {
              path: `/articles/${slug}/`,
              component: recordTemplate,
              context: {
                id: article.id,
                slug,
                title: parsed.title,
                description,
                series: { slug: series.slug, name: series.name },
                tags,
                eventDate: article.eventDate,
                eventDateEnd: article.eventDateEnd ?? null,
                createdAt: article.createdAt ?? null,
                publishedAt: article.publishedAt,
                // Gatsby は pageContext の updatedAt を消すので、別の名前で渡す
                modifiedAt: article.updatedAt ?? null,
                blocks: parsed.blocks,
                media: built.assets,
                relatedLinks: article.relatedLinks,
                ogImage: built.ogImage,
                preview,
                noindex: preview || unlisted,
                unlisted,
                scheduled: !isReleased(article.publishedAt, BUILT_AT),
                builtAt: BUILT_AT,
              },
            },
          });
          indexEntries.push({
            id: article.id,
            slug,
            title: parsed.title,
            songTitle: "",
            versionLabel: null,
            // カードの短い導入は、要約がある時だけ(本文の最初の段落は使わない)
            summary: article.summary ?? null,
            createdAt: article.createdAt ?? null,
            publishedAt: article.publishedAt,
            seriesSlug: series.slug,
            tags,
            album: null,
            cover: built.cover,
            preview,
            unlisted,
            pageViews: unlisted ? null : articlePageViews(pageViewsFile, slug, article.publishedAt),
            kind: "record",
            eventDate: article.eventDate,
            eventDateEnd: article.eventDateEnd ?? null,
            ...(article.announce === false ? { announce: false } : {}),
          });
        }
        // その他の記事: ほかの記録から選ぶ。楽曲記事は、編集で指定した時(relatedArticleIds)だけ入る
        const recordScheduledCount = recordCandidates.filter((c) => !isReleased(c.publishedAt, BUILT_AT)).length;
        for (const { page, self } of recordPages) {
          const pool = [...recordCandidates, ...relatedCandidates.filter((c) => self.relatedArticleIds.includes(c.id))];
          const related = pickRelatedArticles(self, pool, 3 + recordScheduledCount).map(
            ({ slug: s, title: t, songTitle: st, publishedAt: p }) => ({
              slug: s,
              title: t,
              songTitle: st,
              publishedAt: p,
              cover: recordCovers.has(s) ? recordCovers.get(s) ?? null : articleCoverPath(s),
            })
          );
          createPage({ ...page, context: { ...(page.context as object), related } });
        }
      }

      if (indexEntries.length > 0) {
        // 新着順 = 公開日時の降順(2026-10-13 ユーザー指定。カードの日付も公開日)。
        // 記録(plan/72)は出来事の日付の降順(過去の記録をまとめて公開しても、出来事の順に並ぶように)。
        // 公開日時の無い記事(限定公開・プレビュー)は末尾で、作成日の降順
        const orderKey = (a: (typeof indexEntries)[number]): string => (a.publishedAt ? a.eventDate ?? a.publishedAt : "");
        indexEntries.sort(
          (a, b) =>
            orderKey(b).localeCompare(orderKey(a)) ||
            (b.eventDate ?? "").localeCompare(a.eventDate ?? "") ||
            (b.createdAt ?? "").localeCompare(a.createdAt ?? "")
        );
        // RSS フィード(全体公開の記事だけ)。/articles/feed.xml に書き出す
        const feedFile = path.join(process.cwd(), "public", ARTICLES_FEED_PATH);
        await fs.mkdir(path.dirname(feedFile), { recursive: true });
        await fs.writeFile(
          feedFile,
          buildArticlesFeed({
            siteUrl: "https://reol.twilightea.com",
            description: "Reolの曲やライヴについての読みもの。",
            articles: indexEntries,
            builtAt: BUILT_AT,
          })
        );
        const indexTemplate = path.resolve("./src/templates/song-articles-index.tsx");
        createPage({
          path: "/articles/",
          component: indexTemplate,
          context: {
            articles: indexEntries,
            series: ARTICLE_SERIES,
            seriesSlug: null,
            // 公開記事が無くプレビュー記事だけのときは一覧も noindex
            noindex: indexEntries.every((a) => a.preview),
            builtAt: BUILT_AT,
            pageViewsAt: pageViewsFile?.fetchedAt ?? null,
          },
        });
        // シリーズごとのページ(記事が1件以上あるシリーズだけ)
        for (const s of ARTICLE_SERIES) {
          const inSeries = indexEntries.filter((a) => a.seriesSlug === s.slug);
          if (inSeries.length === 0) continue;
          createPage({
            path: `/articles/series/${s.slug}/`,
            component: indexTemplate,
            context: {
              articles: inSeries,
              series: ARTICLE_SERIES,
              seriesSlug: s.slug,
              noindex: inSeries.every((a) => a.preview),
              builtAt: BUILT_AT,
              pageViewsAt: pageViewsFile?.fetchedAt ?? null,
            },
          });
        }
      }
      console.log(
        `[articles] generated ${indexEntries.length} article pages${isArticlesPreview() ? " (ARTICLES_PREVIEW: staging を含む)" : ""}`
      );
    }

    // discographyUuid → 収録アルバムのインタビュー/関連ポスト(楽曲詳細ページに転載)
    const reportsByDiscUuid = new Map(
      (songResult.data?.discography?.discographyWithSongs ?? []).map((disc) => [
        disc.discographyUuid,
        disc.reports ?? [],
      ])
    );
    const releaseDateByDiscUuid = new Map(
      (songResult.data?.discography?.discographyWithSongs ?? []).map((disc) => [
        disc.discographyUuid,
        disc.releaseDate ?? null,
      ])
    );
    const postsByDiscUuid = new Map(
      (songResult.data?.discography?.discographyWithSongs ?? []).map((disc) => [
        disc.discographyUuid,
        disc.posts ?? [],
      ])
    );

    const songTemplate = path.resolve("./src/templates/song.tsx");
    songStats.forEach((song) => {
      // /songs/stats/ という既存ページと衝突するため、万一 slug が "stats" の曲が
      // 紛れ込んだ場合はページ生成をスキップする(現データにはない想定の将来ガード)
      if (song.slug === "stats") {
        console.warn(
          `[songs] slug "stats" は /songs/stats/ と衝突するためページ生成をスキップします (songUuid=${song.songUuid})`
        );
        return;
      }

      const credit = creditByUuid.get(song.songUuid);
      const albumSongs = (
        song.discographyUuid
          ? albumSongsByDiscUuid.get(song.discographyUuid) ?? []
          : []
      ).map((s) => ({
        songName: s.songName,
        slug:
          statsSlugByUuid.get(s.songUuid) ??
          statsSlugByName.get(s.songName) ??
          null,
      }));
      const albumReports = song.discographyUuid
        ? reportsByDiscUuid.get(song.discographyUuid) ?? []
        : [];
      const albumPosts = song.discographyUuid
        ? postsByDiscUuid.get(song.discographyUuid) ?? []
        : [];
      createPageWithLocales({
        path: `/songs/${song.slug}/`,
        component: songTemplate,
        context: {
          songUuid: song.songUuid,
          slug: song.slug,
          songName: song.songName,
          discographyUuid: song.discographyUuid,
          discographySlug: song.discographySlug,
          discographyTitle: credit?.discographyTitle ?? null,
          totalPlays: song.totalPlays,
          firstPlayedDate: song.firstPlayedDate,
          lastPlayedDate: song.lastPlayedDate,
          musicVideoUrl: song.musicVideoUrl,
          downloadUrl: song.downloadUrl,
          lyricUrl: credit?.lyricUrl ?? null,
          spotifyTrackId: credit?.spotifyTrackId ?? null,
          lyricMember: credit?.lyricMember ?? null,
          musicMember: credit?.musicMember ?? null,
          lyricVideoUrl: credit?.lyricVideoUrl ?? null,
          liveVideoUrl: credit?.liveVideoUrl ?? null,
          albumSongs,
          albumReports,
          albumPosts,
          albumReleaseDate: song.discographyUuid
            ? releaseDateByDiscUuid.get(song.discographyUuid) ?? null
            : null,
          plays: song.plays,
          articles: articlesBySongUuid.get(song.songUuid) ?? [],
          builtAt: BUILT_AT,
          credits: creditPages.bySongPage.get(`/songs/${song.slug}/`) ?? [],
        },
      });
    });
    console.log(`[songs] generated ${songStats.length} song pages`);

    // URL に向かないスラッグを変えた曲の旧URLに転送ページを置く(plan/27 P3)。
    // スラッグはシート側で変えるので、旧スラッグの曲がもう無く、新スラッグの曲がある時だけ作る
    // (シートの変更前にデプロイしても、実在する曲ページを転送ページで潰さない)。
    const SONG_SLUG_REDIRECTS: Record<string, string> = {
      "0": "000000", // -#000000-
      q: "q-question", // Q?
    };
    const songSlugs = new Set(songStats.map((s) => s.slug));
    const redirectTemplate = path.resolve("./src/templates/redirect.tsx");
    for (const [from, to] of Object.entries(SONG_SLUG_REDIRECTS)) {
      if (songSlugs.has(from) || !songSlugs.has(to)) {
        console.warn(
          `[songs] /songs/${from}/ → /songs/${to}/ の転送ページは作りません(シートのスラッグが未変更か、転送先の曲がありません)`
        );
        continue;
      }
      createPageWithLocales({
        path: `/songs/${from}/`,
        component: redirectTemplate,
        context: { to: `/songs/${to}/`, noindex: true },
      });
    }
  }

  // ----- ライブ公演詳細ページ(/live/<liveItem.slug>/) -----
  // 1公演(1日程 = 従来のSetCard相当)ごとに1ページ生成する。
  // セットリスト曲は songStats(代表曲のみ)へ解決してリンクする(曲詳細ページ側と同じ方針)。
  const liveResult = await graphql<{
    live: {
      liveInfos: {
        liveUuid: string;
        slug: string;
        title: string;
        name: string;
        date: string;
        siteUrl: string | null;
        siteOgImage: string | null;
        siteOgImageWidth: number | null;
        siteOgImageHeight: number | null;
        themeColorPrimary: string | null;
        themeColorSecondary: string | null;
        spotifyPlaylistId: string | null;
        youtubeVideoId: string | null;
        posts: { livePostUuid: string; livePostId: string; livePostHTML: string }[];
        reports: LiveReport[];
        items: {
          liveItemUuid: string;
          slug: string;
          liveItemName: string | null;
          date: string;
          place: string | null;
          placeSite: string | null;
          address: string | null;
          googleMapsUrl: string | null;
          spotifyPlaylistId: string | null;
          youtubeVideoId: string | null;
          setList: {
            liveItemSongUuid: string;
            liveItemSongName: string;
            songUuid: string | null;
            type: LiveItemSong["type"] | null;
            youtubeVideoId: string | null;
          }[];
          posts: {
            liveItemPostUuid: string;
            liveItemPostId: string;
            liveItemPostHTML: string;
          }[];
        }[];
      }[];
    } | null;
    songStats: {
      songStats: { songUuid: string; slug: string; songName: string }[];
    } | null;
  }>(`
    query LiveItemPagesData {
      live {
        liveInfos {
          liveUuid
          slug
          title
          name
          date
          siteUrl
          siteOgImage
          siteOgImageWidth
          siteOgImageHeight
          themeColorPrimary
          themeColorSecondary
          spotifyPlaylistId
          youtubeVideoId
          posts {
            livePostUuid
            livePostId
            livePostHTML
          }
          reports {
            liveReportUuid
            liveReportName
            liveReportUrl
            ogImage
            ogImageWidth
            ogImageHeight
            ogSiteName
          }
          items {
            liveItemUuid
            slug
            liveItemName
            date
            place
            placeSite
            address
            googleMapsUrl
            spotifyPlaylistId
            youtubeVideoId
            setList {
              liveItemSongUuid
              liveItemSongName
              songUuid
              type
              youtubeVideoId
            }
            posts {
              liveItemPostUuid
              liveItemPostId
              liveItemPostHTML
            }
          }
        }
      }
      songStats {
        songStats {
          songUuid
          slug
          songName
        }
      }
    }
  `);

  if (liveResult.errors) {
    console.error("[live] GraphQLクエリでエラーが発生しました", liveResult.errors);
  } else {
    const liveInfos = liveResult.data?.live?.liveInfos ?? [];
    const statsSlugByUuid = new Map(
      (liveResult.data?.songStats?.songStats ?? []).map((s) => [s.songUuid, s.slug])
    );
    const statsSlugByName = new Map(
      (liveResult.data?.songStats?.songStats ?? []).map((s) => [s.songName, s.slug])
    );
    const statsNameBySlug = new Map(
      (liveResult.data?.songStats?.songStats ?? []).map((s) => [s.slug, s.songName])
    );

    const liveItemTemplate = path.resolve("./src/templates/live-item.tsx");
    const liveTourTemplate = path.resolve("./src/templates/live-tour.tsx");
    let liveItemPageCount = 0;
    let liveTourPageCount = 0;
    const liveOgInputs: PageOgInput[] = [];
    liveInfos.forEach((live) => {
      // 同ツアー内の他公演一覧(回遊用)。日付昇順。
      const siblingItems = [...live.items]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((it) => ({
          slug: it.slug,
          date: it.date,
          liveItemName: it.liveItemName,
          place: it.place,
        }));

      // 公演が 1 つだけの LIVE は、LIVE に結んだ Instagram を公演ページにも出す(plan/86)。
      // 編集の決まりで単独公演の投稿は LIVE 側(live_post)に置くため。X は今までどおり公演の行だけ。
      const singleLiveInstagramPosts =
        live.items.length === 1 ? (live.posts ?? []).filter((p) => isInstagramId(p.livePostId)) : [];
      if (singleLiveInstagramPosts.length > 0) {
        const childIds = new Set((live.items[0].posts ?? []).map((p) => p.liveItemPostId));
        const both = singleLiveInstagramPosts.filter((p) => childIds.has(p.livePostId));
        if (both.length > 0) {
          console.warn(
            `[posts] ${live.slug}: 同じ Instagram が LIVE と公演の両方に登録されています(公演ページでは 1 件にまとめます): ${both
              .map((p) => p.livePostUuid)
              .join(", ")}`
          );
        }
      }

      live.items.forEach((item) => {
        const songCount = item.setList.filter(
          (s) => !!s.liveItemSongName && s.type !== "segment"
        ).length;
        liveOgInputs.push({
          file: `live/${item.slug}.jpg`,
          kicker: "LIVE ARCHIVE",
          title: live.title,
          lines: [
            [item.date?.replace(/-/g, "."), item.liveItemName].filter(Boolean).join("  "),
            item.place ?? "",
            songCount > 0 ? `セットリスト ${songCount}曲` : "",
          ].filter(Boolean),
        });
        const setList = item.setList.map((s) => ({
          liveItemSongUuid: s.liveItemSongUuid,
          liveItemSongName: s.liveItemSongName,
          type: s.type ?? null,
          youtubeVideoId: s.youtubeVideoId ?? null,
          slug: s.songUuid
            ? statsSlugByUuid.get(s.songUuid) ??
              statsSlugByName.get(s.liveItemSongName) ??
              null
            : null,
        }));

        createPageWithLocales({
          path: `/live/${item.slug}/`,
          component: liveItemTemplate,
          context: {
            liveItemUuid: item.liveItemUuid,
            slug: item.slug,
            liveUuid: live.liveUuid,
            liveSlug: live.slug,
            liveTitle: live.title,
            liveDate: live.date,
            liveSiteUrl: live.siteUrl,
            liveSiteOgImage: live.siteOgImage,
            liveSiteOgImageWidth: live.siteOgImageWidth,
            liveSiteOgImageHeight: live.siteOgImageHeight,
            liveItemName: item.liveItemName,
            date: item.date,
            place: item.place,
            placeSite: item.placeSite,
            address: item.address,
            googleMapsUrl: item.googleMapsUrl,
            spotifyPlaylistId: item.spotifyPlaylistId || live.spotifyPlaylistId,
            youtubeVideoId: item.youtubeVideoId || live.youtubeVideoId || null,
            setList,
            posts: item.posts,
            singleLiveInstagramPosts,
            // 公演の行が無い時は、LIVE 全体の関連ポスト(X・Instagram とも)を出す(2026-12-22 運営者の指示)
            livePostsFallback: (item.posts ?? []).length === 0 ? live.posts ?? [] : [],
            reports: live.reports,
            siblingItems: siblingItems.filter((s) => s.slug !== item.slug),
            credits: creditPages.byLiveItem.get(item.liveItemUuid) ?? [],
            creditShows: creditShowsByLive.get(live.liveUuid) ?? [],
          },
        });
        liveItemPageCount += 1;
      });

      // ----- ツアー・連続公演のページ(/live/tour/<live.slug>/) -----
      // 公演が 2 つ以上ある LIVE だけ作る(1 公演だけの LIVE は、公演ページが詳細ページの役をする。plan/80)。
      // /live/<slug>/ は公演ページが使っていて、LIVE と公演で同じ slug のものがあるので、/live/tour/ の下に置く。
      if (live.items.length >= 2) {
        const isSong = (s: { liveItemSongName: string; type: LiveItemSong["type"] | null }) =>
          !!s.liveItemSongName && s.type !== "segment";
        const sortedItems = [...live.items].sort((a, b) => a.date.localeCompare(b.date));
        const withSetlist = sortedItems.filter((it) => it.setList.some(isSong));
        // 演奏された曲: セットリストのある公演のうち、何公演で演奏されたか(同じ公演で 2 回は 1 と数える)。
        // 曲ページへの解決は公演ページと同じ(songUuid → 代表曲、無ければ曲名)
        const tally = new Map<string, { name: string; slug: string | null; count: number; first: number }>();
        let order = 0;
        for (const it of withSetlist) {
          const seen = new Set<string>();
          for (const s of it.setList.filter(isSong)) {
            const slug = s.songUuid
              ? statsSlugByUuid.get(s.songUuid) ?? statsSlugByName.get(s.liveItemSongName) ?? null
              : null;
            // 曲ページがある曲は曲ページの名前にする(公演ごとの注記「(途中で中止)」などを、ツアー全体の名前にしない)
            const name = (slug ? statsNameBySlug.get(slug) : null) ?? s.liveItemSongName.replace(/<br\s*\/?>/gi, " / ").trim();
            const key = slug ?? name;
            if (seen.has(key)) continue;
            seen.add(key);
            const t = tally.get(key);
            if (t) t.count += 1;
            else tally.set(key, { name, slug, count: 1, first: order++ });
          }
        }
        const songs = [...tally.values()]
          .sort((a, b) => b.count - a.count || a.first - b.first)
          .map(({ name, slug, count }) => ({ name, slug, count }));
        const tourItems = sortedItems.map((it) => ({
          slug: it.slug,
          date: it.date,
          liveItemName: it.liveItemName,
          place: it.place,
          songCount: it.setList.filter(isSong).length,
        }));
        liveOgInputs.push({
          file: `live-tour/${live.slug}.jpg`,
          kicker: "LIVE ARCHIVE",
          title: live.title,
          lines: [
            (live.date ?? "").replace(/-/g, "."),
            `全${live.items.length}公演`,
            withSetlist.length > 0 ? `演奏された曲 ${songs.length}曲` : "",
          ].filter(Boolean),
        });
        createPageWithLocales({
          path: `/live/tour/${live.slug}/`,
          component: liveTourTemplate,
          context: {
            liveUuid: live.liveUuid,
            slug: live.slug,
            title: live.title,
            date: live.date,
            siteUrl: live.siteUrl,
            siteOgImage: live.siteOgImage,
            siteOgImageWidth: live.siteOgImageWidth,
            siteOgImageHeight: live.siteOgImageHeight,
            themeColorPrimary: live.themeColorPrimary,
            themeColorSecondary: live.themeColorSecondary,
            youtubeVideoId: live.youtubeVideoId,
            spotifyPlaylistId: live.spotifyPlaylistId,
            items: tourItems,
            setlistShowCount: withSetlist.length,
            songs,
            reports: live.reports,
            posts: live.posts ?? [],
            credits: creditPages.byLive.get(live.liveUuid) ?? [],
            creditShows: creditShowsByLive.get(live.liveUuid) ?? [],
          },
        });
        liveTourPageCount += 1;
      }
    });
    console.log(`[live] generated ${liveItemPageCount} live item pages, ${liveTourPageCount} tour pages`);

    // シートでスラッグを変えた公演の旧URLに転送ページを置く(曲ページの転送と同じ作り)。
    // 転送先は公演の UUID で引くので、スラッグをもう一度変えても今のページへ向く。
    // 旧スラッグを別の公演が使っている時は作らない(実在する公演ページを潰さない)。
    const LIVE_ITEM_SLUG_REDIRECTS: Record<string, string> = {
      "585982729ed6": "01a1d88f-c086-7348-a8e9-a74853e5c609", // 音沙汰 神奈川 1st
      "285067fc5855": "01a1d88f-c0f5-7db2-9711-285067fc5855", // 音沙汰 神奈川 2nd(以前は大阪)
      d098fa8f90d0: "01a1d88f-c165-7c78-bc29-d098fa8f90d0", // 音沙汰 大阪 1st(以前は東京)
      "585982729ed6-2": "01a1afd0-172a-71ea-bc0d-585982729ed6", // MIKIROCK PARTY
    };
    const liveItemSlugByUuid = new Map(
      liveInfos.flatMap((live) => live.items.map((item) => [item.liveItemUuid, item.slug] as const))
    );
    const liveItemSlugs = new Set(liveItemSlugByUuid.values());
    const liveRedirectTemplate = path.resolve("./src/templates/redirect.tsx");
    for (const [from, uuid] of Object.entries(LIVE_ITEM_SLUG_REDIRECTS)) {
      const to = liveItemSlugByUuid.get(uuid);
      if (!to || to === from || liveItemSlugs.has(from)) continue;
      createPageWithLocales({
        path: `/live/${from}/`,
        component: liveRedirectTemplate,
        context: { to: `/live/${to}/`, noindex: true },
      });
    }
    // 公演ごとのOGP画像(plan/27 ステップ5)。public にだけ書き出す(リポジトリには置かない)
    const liveOg = await generatePageOgImages(liveOgInputs);
    console.log(
      `[live-og] generated=${liveOg.generated} (${Math.round(liveOg.bytes / 1024)}KB)`
    );
  }

  // ----- On This Day 個別ページ(/on-this-day/MM-DD/) -----
  // ホームの OnThisDay ウィジェット(src/components/index/OnThisDay.tsx)と同じ
  // ソース(discography の releaseDate / liveItems の date)から月日(MM-DD)ごとに
  // 出来事を集約し、365日ぶんの静的ページを生成する。イベントが無い日も
  // ページ自体は作り(前日/翌日ナビが途切れないように)、「記録なし」を明示する。
  {
    const onThisDayResult = await graphql<{
      discography: {
        discographyWithSongs: {
          title: string;
          slug: string;
          releaseDate: string | null;
          format: string | null;
          songs: {
            songUuid: string;
            songName: string;
            slug: string;
            musicVideoUrl: string | null;
          }[];
        }[];
      } | null;
      live: {
        liveInfos: {
          title: string;
          date: string | null;
          type: string;
          items: {
            slug: string;
            date: string | null;
            place: string | null;
            setList: {
              liveItemSongUuid: string;
              liveItemSongName: string;
              type: string | null;
            }[];
          }[];
        }[];
      } | null;
    }>(`
      query OnThisDayPagesData {
        discography {
          discographyWithSongs {
            title
            slug
            releaseDate
            format
            songs {
              songUuid
              songName
              slug
              musicVideoUrl
            }
          }
        }
        live {
          liveInfos {
            title
            date
            type
            items {
              slug
              date
              place
              setList {
                liveItemSongUuid
                liveItemSongName
                type
              }
            }
          }
        }
      }
    `);
    if (onThisDayResult.errors) {
      throw onThisDayResult.errors;
    }

    // ライブのセトリ曲名 → 楽曲slug の解決用。「今日は何の日」限定の簡易解決で、
    // 副題違い等の名寄せ(buildCanonicalUuidMap)までは行わない。一致しない場合は
    // 単にリンク無し(プレーンテキスト)で表示するだけなので、誤リンクの実害は無い。
    const songSlugByName = new Map<string, string>();
    for (const disc of onThisDayResult.data?.discography?.discographyWithSongs ??
      []) {
      if (disc.format === COVER_FORMAT) continue; // 歌ってみたの曲は曲名では結び付けない(曲ページが無いことも多い)
      for (const s of disc.songs) {
        songSlugByName.set(s.songName, s.slug);
      }
    }

    const parseMonthDay = (
      value: string | null | undefined
    ): { year: number; monthDay: string } | null => {
      if (!value) return null;
      const m = value.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (!m) return null;
      return {
        year: parseInt(m[1], 10),
        monthDay: `${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`,
      };
    };

    type OnThisDayEvent = {
      kind: "release" | "live";
      year: number;
      label: string;
      /** ライブの「 @ 会場名」。リリースの「リリース」等の文言は表示言語に合わせてテンプレート側で付ける */
      suffix: string;
      to: string;
      /** 補足行の材料(plan/28: 文言はテンプレート側で表示言語に合わせて組み立てる) */
      format: string | null;
      liveType: string | null;
      songCount: number;
      mcCount: number;
      /** リリースイベント: MVがある楽曲だけを列挙 */
      musicVideos: { name: string; slug: string; url: string }[];
      /** ライブイベント: セトリ(MC等のsegmentは除く) */
      setlist: { name: string; slug: string | null }[];
    };
    const eventsByMonthDay = new Map<string, OnThisDayEvent[]>();
    const pushOnThisDayEvent = (monthDay: string, ev: OnThisDayEvent) => {
      const list = eventsByMonthDay.get(monthDay) ?? [];
      list.push(ev);
      eventsByMonthDay.set(monthDay, list);
    };

    for (const disc of onThisDayResult.data?.discography?.discographyWithSongs ??
      []) {
      const d = parseMonthDay(disc.releaseDate);
      if (!d) continue;
      const musicVideos = disc.songs
        .filter((s) => !!s.musicVideoUrl)
        .map((s) => ({
          name: s.songName,
          slug: s.slug,
          url: s.musicVideoUrl as string,
        }));
      pushOnThisDayEvent(d.monthDay, {
        kind: "release",
        year: d.year,
        label: `『${disc.title}』`,
        suffix: "",
        to: `/discography/#disc-${disc.slug}`,
        format: disc.format ?? null,
        liveType: null,
        songCount: disc.songs.length,
        mcCount: 0,
        musicVideos,
        setlist: [],
      });
    }
    for (const live of onThisDayResult.data?.live?.liveInfos ?? []) {
      const hideSetlist = isOngoing(tourDates(live), new Date(BUILT_AT));
      for (const item of live.items ?? []) {
        const d = parseMonthDay(item.date);
        if (!d) continue;
        // liveItemSongName が空文字のエントリは「セトリ未登録」のプレースホルダー
        // (segment同様、実際の演奏曲としては扱わない)。
        const songs = item.setList.filter(
          (s) => !!s.liveItemSongName && s.type !== "segment"
        );
        const mcCount = item.setList.filter(
          (s) => s.type === "segment"
        ).length;
        pushOnThisDayEvent(d.monthDay, {
          kind: "live",
          year: d.year,
          label: live.title,
          suffix: item.place ? ` @ ${item.place}` : "",
          to: `/live/#live-item-${item.slug}`,
          format: null,
          liveType: live.type ?? null,
          songCount: songs.length,
          mcCount,
          musicVideos: [],
          setlist: hideSetlist ? [] : songs.map((s) => ({
            name: s.liveItemSongName,
            slug: songSlugByName.get(s.liveItemSongName) ?? null,
          })),
        });
      }
    }

    const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const onThisDayTemplate = path.resolve("./src/templates/on-this-day.tsx");
    let onThisDayPageCount = 0;
    const onThisDayOgInputs: PageOgInput[] = [];
    for (let month = 1; month <= 12; month++) {
      for (let day = 1; day <= DAYS_IN_MONTH[month - 1]; day++) {
        const monthDay = `${String(month).padStart(2, "0")}-${String(
          day
        ).padStart(2, "0")}`;
        const events = (eventsByMonthDay.get(monthDay) ?? []).sort(
          (a, b) => a.year - b.year
        );
        // 出来事が無い日は noindex にし(サイトマップからも除外)、行き止まりに
        // ならないよう前後7日以内の近い日の出来事を最大5件まで載せる。
        const nearbyEvents: {
          monthDay: string;
          kind: OnThisDayEvent["kind"];
          year: number;
          label: string;
          suffix: string;
          to: string;
        }[] = [];
        if (events.length === 0) {
          for (let delta = 1; delta <= 7 && nearbyEvents.length < 5; delta++) {
            for (const shift of [delta, -delta]) {
              const nearMonthDay = shiftMonthDay(monthDay, shift);
              const nearEvents = [...(eventsByMonthDay.get(nearMonthDay) ?? [])].sort(
                (a, b) => a.year - b.year
              );
              for (const ev of nearEvents) {
                if (nearbyEvents.length >= 5) break;
                nearbyEvents.push({
                  monthDay: nearMonthDay,
                  kind: ev.kind,
                  year: ev.year,
                  label: ev.label,
                  suffix: ev.suffix,
                  to: ev.to,
                });
              }
            }
          }
        }
        if (events.length > 0) {
          const [mo, d] = monthDay.split("-").map((v) => parseInt(v, 10));
          onThisDayOgInputs.push({
            file: `on-this-day/${monthDay}.jpg`,
            kicker: "ON THIS DAY",
            title: `${mo}月${d}日は何の日`,
            lines: events
              .slice(0, 3)
              .map(
                (ev) => `${ev.year}  ${ev.label}${ev.kind === "release" ? " リリース" : ev.suffix}`
              ),
          });
        }
        createPageWithLocales({
          path: `/on-this-day/${monthDay}/`,
          component: onThisDayTemplate,
          context: { monthDay, events, noindex: events.length === 0, nearbyEvents },
        });
        onThisDayPageCount += 1;
      }
    }
    // カレンダーUI用の軽量インデックス(MM-DD → イベント件数)。個々の日ページの
    // pageContextには自分の月の365日ぶんを重複して埋め込みたくないため、
    // 別ファイルとしてクライアント側からfetchする。
    const calendarIndex: Record<string, number> = {};
    for (const [monthDay, events] of eventsByMonthDay) {
      calendarIndex[monthDay] = events.length;
    }
    await writeDataJson("on-this-day-index.json", calendarIndex);
    // 出来事がある日だけ OGP 画像を作る(出来事の無い日は noindex なので既定の画像のまま)
    const otdOg = await generatePageOgImages(onThisDayOgInputs);
    console.log(
      `[on-this-day-og] generated=${otdOg.generated} (${Math.round(otdOg.bytes / 1024)}KB)`
    );

    console.log(
      `[on-this-day] generated ${onThisDayPageCount} day pages, ${eventsByMonthDay.size} have events`
    );
  }
};

// React 18.3.1 の静的HTML生成(react-dom/server の writeStringChunk)は、2048バイトの書き込みバッファの
// 末尾に日本語などのマルチバイト文字が収まらないと、未使用分の0バイトごとバッファを書き出してしまう。
// その結果、文字と文字の間に NUL(\x00)が1〜2バイト入る(本番の既存ページにも発生していた。plan/29 6章)。
// UTF-8 の文字に 0x00 のバイトは含まれないため、HTMLから NUL だけを取り除けば元の文字列に戻る。
export const onPostBuild: GatsbyNode["onPostBuild"] = async ({ reporter }) => {
  const publicDir = path.join(process.cwd(), "public");
  let fixedFiles = 0;
  let removedBytes = 0;
  const walk = async (dir: string): Promise<void> => {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.name.endsWith(".html")) {
        const buf = await fs.readFile(full);
        if (!buf.includes(0)) continue;
        const cleaned = Buffer.from(buf.filter((b) => b !== 0));
        removedBytes += buf.length - cleaned.length;
        fixedFiles++;
        await fs.writeFile(full, cleaned);
      }
    }
  };
  await walk(publicDir);
  reporter.info(`[html-nul] ${fixedFiles} files から NUL を ${removedBytes} バイト除去しました`);
};
