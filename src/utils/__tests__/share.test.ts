import { shareLabel, shareUrlFor, xIntentUrl } from "../share";

describe("shareUrlFor", () => {
  it("本番の URL を言語つきのパスで作る", () => {
    expect(shareUrlFor("/songs/edge/", "ja")).toBe("https://reol.twilightea.com/songs/edge/");
    expect(shareUrlFor("/songs/edge/", "en")).toBe("https://reol.twilightea.com/en/songs/edge/");
    expect(shareUrlFor("/live/tour/highfidelity/", "zh-hant")).toBe(
      "https://reol.twilightea.com/zh-hant/live/tour/highfidelity/"
    );
  });

  it("翻訳していないページは日本語の URL のまま", () => {
    expect(shareUrlFor("/articles/seimei-sen/", "en")).toBe("https://reol.twilightea.com/articles/seimei-sen/");
  });

  it("DISCOGRAPHY の # は言語つきのパスの後ろに残る", () => {
    expect(shareUrlFor("/discography/#disc-kyokoushuu", "ko")).toBe(
      "https://reol.twilightea.com/ko/discography/#disc-kyokoushuu"
    );
  });

  it("追跡用の文字を付けない", () => {
    expect(shareUrlFor("/songs/edge/", "ja")).not.toMatch(/utm_|\?/);
  });
});

describe("xIntentUrl", () => {
  it("文面と URL をエンコードして X の投稿画面に渡す", () => {
    const url = xIntentUrl("Reol「エンド」 & #test", "https://reol.twilightea.com/discography/#disc-a");
    expect(url.startsWith("https://x.com/intent/post?")).toBe(true);
    const params = new URL(url).searchParams;
    expect(params.get("text")).toBe("Reol「エンド」 & #test");
    expect(params.get("url")).toBe("https://reol.twilightea.com/discography/#disc-a");
    expect(url).not.toContain("#disc-a");
  });
});

describe("shareLabel", () => {
  it("一覧の中から押した時は @list を付ける", () => {
    expect(shareLabel("song", "x")).toBe("song/x");
    expect(shareLabel("live_item", "copy", true)).toBe("live_item@list/copy");
  });
});
