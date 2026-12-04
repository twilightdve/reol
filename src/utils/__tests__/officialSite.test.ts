import { isOfficialSiteUrl, splitOfficial } from "../officialSite";

describe("isOfficialSiteUrl", () => {
  it("reol.jp とその下のホストだけを公式とみなす", () => {
    expect(isOfficialSiteUrl("https://reol.jp/news/detail/601")).toBe(true);
    expect(isOfficialSiteUrl("https://www.reol.jp/feature/bb_special")).toBe(true);
    expect(isOfficialSiteUrl("https://reol.lnk.to/xxx")).toBe(false);
    expect(isOfficialSiteUrl("https://natalie.mu/music/news/1")).toBe(false);
    expect(isOfficialSiteUrl("https://notreol.jp/")).toBe(false);
    expect(isOfficialSiteUrl("壊れた URL")).toBe(false);
  });
});

describe("splitOfficial", () => {
  it("並び順を保ったまま、公式とそれ以外に分ける", () => {
    const items = [
      { url: "https://natalie.mu/a" },
      { url: "https://reol.jp/news/detail/1" },
      { url: "https://realsound.jp/b" },
      { url: "https://reol.jp/news/detail/2" },
    ];
    const { official, others } = splitOfficial(items, (i) => i.url);
    expect(official.map((i) => i.url)).toEqual(["https://reol.jp/news/detail/1", "https://reol.jp/news/detail/2"]);
    expect(others.map((i) => i.url)).toEqual(["https://natalie.mu/a", "https://realsound.jp/b"]);
  });
});
