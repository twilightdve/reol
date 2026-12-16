/**
 * セトリの曲名と Discography 楽曲を相互参照するためのマッチング層。
 *
 * - シート側の表記揺れを吸収して `songUuid` を解決する。
 * - 完全一致 → 副題ストリップ → 正規化 → エイリアス辞書 の順で照合する。
 * - 「代表 songUuid」は同一表記の中で最も古い (= songUuid の文字列順で最小) を採用する。
 *   UUIDv7 は時系列で単調増加するため、文字列順 = リリース順となる前提。
 *   後から登録した過去の曲は「登録順」になるが、必ず既存の曲より後ろに並ぶので、既存の代表は変わらない。
 * - 歌ってみたの曲(isCover)は、曲名では照合も名寄せもしない。同じ曲名の原曲・別録音や、他の歌い手の
 *   歌唱(「WAVE（kradness）」等)と混ざるため、シートの songUuid 列で指定した行だけを結び付ける。
 */

import { Song } from "../types/discography";
import { SONG_ALIASES } from "../data/songAliases";

/** Unicode 正規化 + 小文字化 + 余白/記号除去 */
export const normalizeSongName = (s: string | null | undefined): string => {
  if (!s) return "";
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s()（）\[\]【】「」『』!?！？/／・,，.。\-_~〜]+/g, "");
};

/** 副題などの括弧書きを除去(〔feat.kradness〕のような歌唱クレジットも) */
export const stripParenthetical = (s: string | null | undefined): string => {
  if (!s) return "";
  return s.replace(/\s*(?:[（(].*?[)）]|〔.*?〕)\s*/g, "").trim();
};

/** 歌ってみたの作品の規格 */
export const COVER_FORMAT = "歌ってみた";

/** 歌ってみたの作品に入っている曲に isCover を付ける */
export const markCoverSongs = <T extends { discographyUuid: string }>(
  songs: T[],
  works: { discographyUuid: string; format?: string | null }[]
): (T & { isCover: boolean })[] => {
  const covers = new Set(works.filter((w) => w.format === COVER_FORMAT).map((w) => w.discographyUuid));
  return songs.map((s) => ({ ...s, isCover: covers.has(s.discographyUuid) }));
};

export interface SongIndex {
  byExact: Map<string, string>;
  byStripped: Map<string, string>;
  byNormalized: Map<string, string>;
}

/** Discography 楽曲一覧から照合用インデックスを構築する。 */
export const buildSongIndex = (songs: (Song & { isCover?: boolean })[]): SongIndex => {
  const byExact = new Map<string, string>();
  const byStripped = new Map<string, string>();
  const byNormalized = new Map<string, string>();

  // 代表 songUuid は UUIDv7 文字列順で最小（最古のリリース）を採用
  const sorted = [...songs].sort((a, b) =>
    a.songUuid.localeCompare(b.songUuid)
  );
  for (const s of sorted) {
    const name = s.songName;
    if (!name || !s.songUuid || s.isCover) continue;
    if (!byExact.has(name)) byExact.set(name, s.songUuid);
    const stripped = stripParenthetical(name);
    if (stripped && !byStripped.has(stripped))
      byStripped.set(stripped, s.songUuid);
    const norm = normalizeSongName(name);
    if (norm && !byNormalized.has(norm)) byNormalized.set(norm, s.songUuid);
  }
  return { byExact, byStripped, byNormalized };
};

export type MatchSource =
  | "sheet"
  | "sheet-normalized"
  | "exact"
  | "alias"
  | "stripped"
  | "normalized"
  | "stripped+normalized"
  | "none";

export interface MatchResult {
  songUuid: string | null;
  source: MatchSource;
}

/** 曲名同士が(表記揺れを許容して)同一曲を指しているとみなせるか */
const isPlausibleSameSong = (a: string, b: string): boolean =>
  a === b ||
  stripParenthetical(a) === stripParenthetical(b) ||
  normalizeSongName(a) === normalizeSongName(b) ||
  normalizeSongName(stripParenthetical(a)) === normalizeSongName(stripParenthetical(b));

/**
 * シート側の live_item_song.songUuid を信頼する前に、曲名との整合性を検証する。
 *
 * シートは手入力(行のコピペ等)のため、songUuid列だけが更新されず前の行の値が
 * 残ってしまうケースがある(例: 別の曲名なのに前の曲のsongUuidを引き継ぐ)。
 * songUuidの指す曲名がliveItemSongNameと明らかに違う場合は、シート側の値を
 * 信頼せず通常の名前マッチングにフォールバックする。
 */
export const resolveTrustedSongUuid = (
  sheetSongUuid: string | null | undefined,
  liveItemSongName: string | null | undefined,
  songNameByUuid: Map<string, string>,
  index: SongIndex
): MatchResult => {
  if (sheetSongUuid) {
    const discoName = songNameByUuid.get(sheetSongUuid);
    if (discoName && liveItemSongName && isPlausibleSameSong(liveItemSongName, discoName)) {
      return { songUuid: sheetSongUuid, source: "sheet" };
    }
  }
  return matchSongId(liveItemSongName, index);
};

/** セトリ表記から songUuid を解決する */
export const matchSongId = (
  setlistName: string | null | undefined,
  index: SongIndex
): MatchResult => {
  if (!setlistName) return { songUuid: null, source: "none" };

  // 1) 完全一致
  const exact = index.byExact.get(setlistName);
  if (exact !== undefined) return { songUuid: exact, source: "exact" };

  // 2) 手動 alias 辞書
  const aliased = SONG_ALIASES[setlistName];
  if (aliased !== undefined) return { songUuid: aliased, source: "alias" };

  // 3) 副題ストリップで一致
  const stripped = stripParenthetical(setlistName);
  if (stripped) {
    const s = index.byExact.get(stripped) ?? index.byStripped.get(stripped);
    if (s !== undefined) return { songUuid: s, source: "stripped" };
  }

  // 4) 正規化で一致
  const norm = normalizeSongName(setlistName);
  if (norm) {
    const s = index.byNormalized.get(norm);
    if (s !== undefined) return { songUuid: s, source: "normalized" };
  }

  // 5) ストリップ + 正規化
  if (stripped) {
    const ns = normalizeSongName(stripped);
    if (ns) {
      const s = index.byNormalized.get(ns);
      if (s !== undefined)
        return { songUuid: s, source: "stripped+normalized" };
    }
  }

  return { songUuid: null, source: "none" };
};

/**
 * 楽曲マスタ自身の名寄せ用。
 *
 * `matchSongId` は「完全一致」を最優先するため、"煽げや尊し(Agitate)" のように
 * 曲名自体に副題が含まれるレコードは常に自分自身と完全一致してしまい、
 * 副題なし版("煽げや尊し")等の別レコードへ正規化されない
 * (`byExact` は文字列完全一致でしか引けないため)。
 *
 * そのため楽曲マスタ同士の名寄せは、副題を落とした文字列
 * (`stripParenthetical`)をグルーピングキーとして行う。
 * 同一グループ内では songUuid が UUIDv7 で文字列順=時系列順になる前提のもと、
 * 最小(最古)の songUuid を代表として採用する。
 *
 * "mede:mede" と "mede:mede -JJJ Remix-" のように括弧書きでない別曲は
 * `stripParenthetical` で変化しないため、別グループのまま維持される。
 * "ディア(Instrumental)" のように括弧書きが別アレンジ/別トラックを示す場合も
 * (`isArrangementVariant`)、同一楽曲の副題とはみなさず名寄せしない。
 */
// 括弧書きの中身がこれらのキーワードを含む場合、副題(別題)ではなく
// 別アレンジ/別トラックの印なので名寄せしない(例: "ディア(Instrumental)"は
// "ディア"とは別の1トラックであり、同一楽曲の副題違いではない)。
const ARRANGEMENT_VARIANT_KEYWORDS = [
  "instrumental",
  "remix",
  "anime size",
  "ending",
  "special edition",
  "off vocal",
  "acoustic",
  "tv size",
  "short ver",
];

/** 括弧書きの中身が別アレンジ/別トラックを示すものかどうか */
const isArrangementVariant = (songName: string): boolean => {
  const matches = songName.match(/[（(]([^）)]*)[)）]/g) ?? [];
  return matches.some((m) => {
    const inner = m.slice(1, -1).toLowerCase();
    return ARRANGEMENT_VARIANT_KEYWORDS.some((kw) => inner.includes(kw));
  });
};

export const buildCanonicalUuidMap = (
  songs: { songUuid: string; songName: string | null; isCover?: boolean }[]
): Map<string, string> => {
  const groups = new Map<string, string[]>();
  for (const s of songs) {
    if (!s.songUuid || !s.songName || s.isCover) continue; // 歌ってみたは名寄せせず、その曲自身が代表
    // 別アレンジ/別トラックは名寄せせず、曲名そのものを単独グループのキーにする
    const key = isArrangementVariant(s.songName)
      ? s.songName
      : stripParenthetical(s.songName) || s.songName;
    const list = groups.get(key) ?? [];
    list.push(s.songUuid);
    groups.set(key, list);
  }

  const canonical = new Map<string, string>();
  for (const uuids of groups.values()) {
    const representative = [...uuids].sort((a, b) => a.localeCompare(b))[0];
    for (const uuid of uuids) {
      canonical.set(uuid, representative);
    }
  }
  return canonical;
};
