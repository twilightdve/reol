import {
  buildCanonicalUuidMap,
  buildSongIndex,
  markCoverSongs,
  resolveTrustedSongUuid,
} from "../songMatcher";
import { getPredictionGroups } from "../predictionGroups";
import type { Song } from "../../types/discography";

const song = (songUuid: string, discographyUuid: string, songName: string) =>
  ({ songUuid, discographyUuid, songName, slug: songUuid, discographyTitle: "", songNo: 1, tieupDescription: "" }) as Song;

const works = [
  { discographyUuid: "album", format: "fullAL" },
  { discographyUuid: "cover-1", format: "歌ってみた" },
  { discographyUuid: "cover-2", format: "歌ってみた" },
  { discographyUuid: "cover-3", format: "歌ってみた" },
];
const before = [song("019-original", "album", "極彩色")];
const after = [
  ...before,
  song("01a-sweet", "cover-1", "Sweet Devil"),
  song("01a-wave", "cover-2", "WAVE"),
  song("01a-gokusai", "cover-3", "極彩色"),
];

const resolver = (songs: Song[]) => {
  const marked = markCoverSongs(songs, works);
  const index = buildSongIndex(marked);
  const names = new Map(marked.map((s) => [s.songUuid, s.songName]));
  return (sheetUuid: string | null, name: string) => resolveTrustedSongUuid(sheetUuid, name, names, index);
};

describe("歌ってみたの曲の照合", () => {
  it("songUuid の無い行は、曲名が同じでも歌ってみたの曲に結び付けない", () => {
    const resolve = resolver(after);
    expect(resolve(null, "WAVE（kradness）").songUuid).toBeNull();
    expect(resolve(null, "WAVE").songUuid).toBeNull();
    expect(resolve(null, "Sweet Devil 〔feat.kradness〕").songUuid).toBeNull();
  });

  it("シートで指定した行は、歌唱クレジット付きの曲名でも結び付く", () => {
    expect(resolver(after)("01a-sweet", "Sweet Devil 〔feat.kradness〕")).toEqual({ songUuid: "01a-sweet", source: "sheet" });
  });

  it("曲名の違う songUuid は信頼しない", () => {
    expect(resolver(after)("01a-sweet", "WAVE（kradness）").songUuid).toBeNull();
  });

  it("同じ曲名の原曲の照合と代表は変わらず、歌ってみたの曲は原曲にまとめない", () => {
    expect(resolver(after)(null, "極彩色")).toEqual(resolver(before)(null, "極彩色"));
    const canonical = buildCanonicalUuidMap(markCoverSongs(after, works));
    expect(canonical.get("019-original")).toBe("019-original");
    expect(canonical.get("01a-gokusai") ?? "01a-gokusai").toBe("01a-gokusai");
  });
});

describe("セトリ予想の歌ってみた", () => {
  const disc = { discographyUuid: "cover-1", title: "Sweet Devil 〔feat.kradness〕", format: "歌ってみた", releaseDate: "2013-03-24" };

  it("曲データを足しても、投票は作品の UUID のまま", () => {
    const [empty] = getPredictionGroups([{ ...disc, songs: [] }]);
    const [filled] = getPredictionGroups([{ ...disc, songs: [{ songUuid: "01a-sweet", songName: "Sweet Devil", songNo: 1 }] }]);
    expect(empty.songs).toEqual([{ songUuid: "cover-1", songName: disc.title }]);
    expect(filled.songs).toEqual([{ songUuid: "cover-1", songName: "Sweet Devil" }]);
  });

  it("ほかの作品は曲の UUID で投票する", () => {
    const [g] = getPredictionGroups([{ discographyUuid: "album", title: "A", format: "fullAL", songs: [{ songUuid: "s1", songName: "x", songNo: 1 }] }]);
    expect(g.songs).toEqual([{ songUuid: "s1", songName: "x" }]);
  });
});
