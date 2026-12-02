import { parseReportOgp, isImageOff, reportSiteName } from "../../../scripts/resolve-report-ogp";

describe("parseReportOgp", () => {
  it("属性の順番によらず og:image とサイト名を拾い、&amp; を戻す", () => {
    const html = `<head>
      <meta property="og:site_name" content="音楽ナタリー" />
      <meta content="https://img.example.com/a.jpg?x=1&amp;y=2" property="og:image">
      <meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
    </head>`;
    expect(parseReportOgp(html, "https://natalie.mu/music/news/1")).toEqual({
      image: "https://img.example.com/a.jpg?x=1&y=2",
      imageWidth: 1200,
      imageHeight: 630,
      siteName: "音楽ナタリー",
    });
  });

  it("相対 URL は記事の URL で解決し、http の画像は使わない", () => {
    expect(parseReportOgp(`<meta property="og:image" content="/ogp.png">`, "https://a.example.jp/x/").image).toBe(
      "https://a.example.jp/ogp.png"
    );
    expect(parseReportOgp(`<meta property="og:image" content="http://a.example.jp/o.png">`, "https://a.example.jp/").image).toBeNull();
  });

  it("og:image が無ければ twitter:image、どちらも無ければ null", () => {
    expect(parseReportOgp(`<meta name="twitter:image" content="https://t.example/i.jpg">`, "https://t.example/").image).toBe(
      "https://t.example/i.jpg"
    );
    expect(parseReportOgp(`<title>x</title>`, "https://t.example/")).toEqual({
      image: null,
      imageWidth: null,
      imageHeight: null,
      siteName: null,
    });
  });
});

describe("isImageOff", () => {
  it("URL そのものかホスト名で止める", () => {
    expect(isImageOff("https://natalie.mu/music/news/1", ["natalie.mu"])).toBe(true);
    expect(isImageOff("https://natalie.mu/music/news/1", ["https://natalie.mu/music/news/1"])).toBe(true);
    expect(isImageOff("https://natalie.mu/music/news/2", ["https://natalie.mu/music/news/1"])).toBe(false);
  });
});

describe("reportSiteName", () => {
  it("決めた名前、短い og:site_name、ホスト名の順に使う", () => {
    expect(reportSiteName("https://realsound.jp/2019/08/post-1.html", "Real Sound｜リアルサウンド")).toBe("Real Sound");
    expect(reportSiteName("https://natalie.mu/music/news/1", "音楽ナタリー")).toBe("音楽ナタリー");
    expect(reportSiteName("https://www.example.com/a", "とても長いサイト名でカードに入れると読みにくくなるもの")).toBe("example.com");
    expect(reportSiteName("https://www.example.com/a", null)).toBe("example.com");
  });

  it("数値の文字参照を戻す", () => {
    expect(parseReportOgp(`<meta property="og:site_name" content="32&#x20;Manga&#x20;Barcelona">`, "https://x.example/").siteName).toBe(
      "32 Manga Barcelona"
    );
  });
});
