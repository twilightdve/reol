import { parseCredits, parseLinks, parsePeople } from "../credits/parse";
import { assembleCredits, buildPeopleIndex, CreditCatalog } from "../credits/assemble";
import { creditGroup, roleLabel } from "../credits/roles";

// すべて架空のデータ(実在の人物・調査中の記録は使わない)
const P1 = "01a00000-0000-7000-8000-000000000001";
const P2 = "01a00000-0000-7000-8000-000000000002";
const P3 = "01a00000-0000-7000-8000-000000000003";
const SONG_A = "01a00000-0000-7000-8000-0000000000a1";
const SONG_A2 = "01a00000-0000-7000-8000-0000000000a2";
const SONG_B = "01a00000-0000-7000-8000-0000000000b1";
const LIVE = "01a00000-0000-7000-8000-0000000000c1";
const ITEM_1 = "01a00000-0000-7000-8000-0000000000c2";
const ITEM_2 = "01a00000-0000-7000-8000-0000000000c3";
const ITEM_SONG = "01a00000-0000-7000-8000-0000000000c4";
const SRC = "出典 | https://example.com/credit";
const SONG_NO_PAGE = "01a00000-0000-7000-8000-0000000000d1";

const personRow = (uuid: string, name: string, slug: string, extra: Partial<Record<number, string>> = {}) => {
  const row = ["=ROW()", name, "person", "", "", "", "", SRC, uuid, slug];
  for (const [i, v] of Object.entries(extra)) row[Number(i)] = v as string;
  return row;
};
let n = 0;
const creditRow = (
  kind: string,
  target: string,
  person: string,
  role: string,
  scope: string,
  extra: Partial<Record<number, string>> = {}
) => {
  n += 1;
  const uuid = `01a00000-0000-7000-9000-${String(n).padStart(12, "0")}`;
  const row = ["=ROW()", kind, "対象", "人物", role, scope, "", "", "", "", SRC, uuid, person, target, ""];
  for (const [i, v] of Object.entries(extra)) row[Number(i)] = v as string;
  return row;
};

const catalog: CreditCatalog = {
  songs: [
    { uuid: SONG_A, title: "曲A", workTitle: "シングルA", date: "2024-01-01", pagePath: "/songs/a/" },
    { uuid: SONG_A2, title: "曲A", workTitle: "アルバムX", date: "2025-01-01", pagePath: "/songs/a/" },
    { uuid: SONG_B, title: "曲B", workTitle: "アルバムX", date: "2025-01-01", pagePath: "/songs/b/" },
    // 曲ページの無い収録行(セットリストから結び付く前の歌ってみた など)
    { uuid: SONG_NO_PAGE, title: "曲C", workTitle: "歌ってみた", date: "2025-02-01", pagePath: null },
  ],
  lives: [
    {
      uuid: LIVE,
      title: "ツアー",
      date: "2026-11-29〜2026-12-15",
      pagePath: "/live/tour/t/",
      items: [
        { uuid: ITEM_1, date: "2026-11-29", label: "大阪", pagePath: "/live/t-osaka/" },
        { uuid: ITEM_2, date: "2026-12-15", label: "東京", pagePath: "/live/t-tokyo/" },
      ],
    },
  ],
  itemSongs: [{ uuid: ITEM_SONG, liveItemUuid: ITEM_1, order: 3, title: "曲B" }],
};

describe("parseLinks", () => {
  it("1 行 1 件の「ラベル | https URL」だけを読む", () => {
    expect(parseLinks("公式 | https://example.com/a\nだめ | http://example.com/b\n壊れ |  javascript:alert(1)\n| https://example.org/")).toEqual([
      { label: "公式", url: "https://example.com/a" },
      { label: "example.org", url: "https://example.org/" },
    ]);
  });
});

describe("parsePeople / parseCredits", () => {
  it("UUID・slug・種別の無い人物は読まない", () => {
    const people = parsePeople([
      personRow(P1, "甲", "kou", { 3: "Kou\nこう" }),
      personRow("not-a-uuid", "乙", "otsu"),
      personRow(P2, "丙", "Bad Slug"),
      personRow(P3, "丁", "tei", { 2: "robot" }),
    ]);
    expect(people.map((p) => p.slug)).toEqual(["kou"]);
    expect(people[0].aliases).toEqual(["Kou", "こう"]);
  });

  it("出典・担当・範囲が無い担当や、知らない値は読まない", () => {
    const credits = parseCredits([
      creditRow("song", SONG_A, P1, "作曲", "audio"),
      creditRow("song", SONG_A, P1, "作曲", "audio", { 10: "" }), // 出典なし
      creditRow("song", SONG_A, P1, "", "audio"), // 担当なし
      creditRow("song", SONG_A, P1, "作曲", "radio"), // 知らない範囲
      creditRow("work", SONG_A, P1, "作曲", "audio"), // 知らない対象
      creditRow("song", SONG_A, P1, "作曲", "audio", { 14: ITEM_SONG }), // 曲に演目は付かない
      creditRow("live_item", ITEM_1, P1, "客演", "guest", { 14: "broken" }), // 演目の UUID が読めない
    ]);
    expect(credits).toHaveLength(1);
    expect(credits[0]).toMatchObject({ role: "作曲", scope: "audio", spoiler: false, itemSongUuid: null });
  });
});

describe("creditGroup", () => {
  it("音源の担当と MV の担当を分ける", () => {
    expect(creditGroup("song", "audio", "作曲")).toBe("writing");
    expect(creditGroup("song", "audio", "ミックス")).toBe("engineering");
    expect(creditGroup("song", "audio", "ベース")).toBe("performance");
    expect(creditGroup("song", "mv", "ベース")).toBe("mv");
    expect(creditGroup("live_item", "dance", "ダンサー")).toBe("dance");
    expect(creditGroup("live", "staff", "主催")).toBe("staff");
    // stage はステージでの出演。演出・照明などは担当名で「演出・舞台」、振付は範囲が staff でもダンス
    expect(creditGroup("live_item", "stage", "出演アーティスト")).toBe("cast");
    expect(creditGroup("live_item", "staff", "照明")).toBe("stage");
    expect(creditGroup("live_item", "staff", "振付")).toBe("dance");
  });
  it("訳の無い担当はそのまま出す", () => {
    expect(roleLabel("作曲", "en")).toBe("Composition");
    expect(roleLabel("ストーン装飾", "en")).toBe("ストーン装飾");
    expect(roleLabel("作曲", "ja")).toBe("作曲");
  });
});

describe("assembleCredits", () => {
  const people = parsePeople([
    personRow(P1, "甲", "kou", { 3: "Kou" }),
    personRow(P2, "乙", "otsu"),
    personRow(P3, "丙", "hei"),
  ]);
  const credits = parseCredits([
    creditRow("song", SONG_A, P1, "作曲", "audio"),
    creditRow("song", SONG_A, P1, "編曲", "audio"),
    creditRow("song", SONG_A2, P2, "ベース", "audio"),
    creditRow("song", SONG_A, P2, "出演", "mv"),
    creditRow("song", SONG_B, P1, "作曲", "audio"),
    creditRow("live", LIVE, P1, "グッズデザイン", "staff"),
    creditRow("live_item", ITEM_1, P2, "ダンサー", "dance"),
    creditRow("live_item", ITEM_1, P3, "客演", "guest", { 9: "TRUE", 14: ITEM_SONG }),
    creditRow("live_item", ITEM_2, P3, "客演", "guest", { 9: "TRUE", 14: ITEM_SONG }), // 演目が別の回
    creditRow("song", "01a00000-0000-7000-8000-0000000000ff", P1, "作曲", "audio"), // 対象が無い
    creditRow("song", SONG_NO_PAGE, P2, "歌唱", "vocal", { 10: "日本語の出典 | https://example.com/記事/1" }),
  ]);
  const during = new Date("2026-12-01T03:00:00Z"); // ツアー中
  const after = new Date("2026-12-20T03:00:00Z");

  it("曲ページに、収録版が 2 つある時だけ収録作を添える", () => {
    const { bySongPage } = assembleCredits(people, credits, catalog, during);
    const a = bySongPage.get("/songs/a/")!;
    expect(a.map((e) => [e.name, e.role, e.group, e.workTitle])).toEqual([
      ["甲", "作曲", "writing", "シングルA"],
      ["甲", "編曲", "writing", "シングルA"],
      ["乙", "ベース", "performance", "アルバムX"],
      ["乙", "出演", "mv", "シングルA"],
    ]);
    expect(bySongPage.get("/songs/b/")![0].workTitle).toBeNull();
  });

  it("LIVE は公演全体の担当を各回に出し、別の回の演目に付いた担当は出さない", () => {
    const { byLive, byLiveItem } = assembleCredits(people, credits, catalog, during);
    expect(byLive.get(LIVE)!.map((e) => [e.role, e.shows])).toEqual([
      ["グッズデザイン", null],
      ["ダンサー", [ITEM_1]],
      ["客演", [ITEM_1]],
    ]);
    expect(byLiveItem.get(ITEM_2)!.map((e) => e.role)).toEqual(["グッズデザイン"]);
    expect(byLiveItem.get(ITEM_1)!.find((e) => e.role === "客演")!.itemSong).toEqual({ order: 3, title: "曲B" });
  });

  it("ツアー中のネタバレは、LIVE のページにだけ印付きで入り、人物ページ・ほかの参加作・公開用には入らない", () => {
    const now = assembleCredits(people, credits, catalog, during);
    expect(now.byLive.get(LIVE)!.find((e) => e.role === "客演")!.spoiler).toBe(true);
    expect(now.people.map((p) => p.person.slug)).toEqual(["kou", "otsu"]);
    expect(now.publicCredits.some((c) => c.role === "客演")).toBe(false);
    // 曲ページの無い曲の担当も公開用には載る(ページには出ない)。URL は書いてあるとおり
    const noPage = now.publicCredits.find((c) => c.targetUuid === SONG_NO_PAGE)!;
    expect(noPage.sources[0].url).toBe("https://example.com/記事/1");
    expect([...now.bySongPage.keys()]).not.toContain(null);
    // 対象が正本に無い担当は載らない
    expect(now.publicCredits.some((c) => c.targetUuid.endsWith("0000000000ff"))).toBe(false);

    const later = assembleCredits(people, credits, catalog, after);
    expect(later.people.map((p) => p.person.slug)).toEqual(["kou", "otsu", "hei"]);
    expect(later.people[2].lives).toEqual([
      { kind: "live", title: "ツアー", path: "/live/tour/t/", date: "2026-11-29", shows: ["大阪"], roles: [{ role: "客演", scope: "guest" }] },
    ]);
  });

  it("人物ページの参加作は担当から逆引きし、ほかの参加作は今のページを除く", () => {
    const { people: pages, bySongPage } = assembleCredits(people, credits, catalog, after);
    const kou = pages.find((p) => p.person.slug === "kou")!;
    expect(kou.songs.map((s) => [s.path, s.roles.map((r) => r.role)])).toEqual([
      ["/songs/b/", ["作曲"]],
      ["/songs/a/", ["作曲", "編曲"]],
    ]);
    expect(kou.lives.map((l) => l.path)).toEqual(["/live/tour/t/"]);
    const entry = bySongPage.get("/songs/a/")![0];
    expect(entry.personPath).toBe("/people/kou/");
    expect(entry.subName).toBe("Kou");
    expect(entry.others.map((w) => w.path).sort()).toEqual(["/live/tour/t/", "/songs/b/"]);
  });

  it("一覧は人物ページのある人だけを、参加作の多い順に、多い担当から並べる", () => {
    const { people: pages } = assembleCredits(people, credits, catalog, after);
    const index = buildPeopleIndex(pages, after);
    expect(index.map((r) => r.slug).sort()).toEqual(pages.map((p) => p.person.slug).sort());
    const totals = index.map((r) => r.songCount + r.liveCount);
    expect(totals).toEqual([...totals].sort((a, b) => b - a));
    const kou = index.find((r) => r.slug === "kou")!;
    expect([kou.songCount, kou.liveCount]).toEqual([2, 1]);
    expect(kou.roles[0]).toMatchObject({ role: "作曲", group: "writing", kind: "song", works: 2 });
    expect(kou.roles.map((r) => r.role)).toContain("編曲");
    expect(kou.roles.some((r) => r.kind === "live")).toBe(true);
    // 見出しごとの参加作の数と新しさ。曲 A の 2 つの収録版は 1 つの曲ページなので 1 作
    const writing = kou.groups.find((g) => g.kind === "song" && g.group === "writing")!;
    expect(writing.works).toBe(2);
    // ツアーの「2026-11-29〜2026-12-15」からも新しい日付を取り、今日より先の日付は使わない
    const liveLatest = (r: typeof kou) => r.groups.find((g) => g.kind === "live")!.latest;
    expect(liveLatest(kou)).toBe("2026-12-15");
    expect(liveLatest(buildPeopleIndex(pages, new Date("2026-12-01T00:00:00+09:00")).find((r) => r.slug === "kou")!)).toBe(
      "2026-11-29"
    );
  });

  it("同じ slug の人物には人物ページを作らない(クレジットには出す)", () => {
    const dup = parsePeople([personRow(P1, "甲", "same"), personRow(P2, "乙", "same")]);
    const { people: pages, bySongPage } = assembleCredits(dup, credits, catalog, after);
    expect(pages).toHaveLength(0);
    expect(bySongPage.get("/songs/a/")![0].personPath).toBeNull();
  });
});
