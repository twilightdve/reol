import { sortPostsIndex, toPostsIndexEntry, type PostsIndexEntry } from "../postsIndex";

// 編集基盤との共通の決まり(plan/86)の架空の試験値
const A = {
  rowUuid: "01900000-0000-7000-8000-000000000301",
  id: "ig:Demo_Ab-123",
  html: '{"handle":"demo.artist","mode":"embed","postedAt":"2026-11-29","url":"https://www.instagram.com/reel/Demo_Ab-123/","v":1}',
};
const B = {
  rowUuid: "01900000-0000-7000-8000-000000000302",
  id: "ig:Demo_Xy-456",
  html: '{"handle":"demo.artist","mode":"link","postedAt":null,"url":"https://www.instagram.com/p/Demo_Xy-456/","v":1}',
};
const x = (n: number) => ({
  rowUuid: `01900000-0000-7000-8000-00000000010${n}`,
  id: `120000000000000000${n}`,
  html: `<blockquote class="twitter-tweet"><p>x${n}</p>&mdash; Demo (@demo_x) <a href="https://twitter.com/demo_x/status/120000000000000000${n}">November 2${n}, 2026</a></blockquote>\n<script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>`,
});
const OSAKA = {
  sourceType: "liveItem" as const,
  sourceTitle: "架空ツアー - 大阪",
  sourceSlug: "/live/demo-osaka/",
  live: { liveUuid: "01900000-0000-7000-8000-0000000000d2", dates: ["2026-11-29", "2026-12-15"] },
};
const SINGLE = {
  sourceType: "live" as const,
  sourceTitle: "架空の単独公演",
  sourceSlug: "/live/#live-demo-single",
  live: { liveUuid: "01900000-0000-7000-8000-0000000000e1", dates: ["2026-10-01"] },
};

describe("toPostsIndexEntry", () => {
  it("例A は共通の決まりの一覧の 1 件と同じ", () => {
    expect(toPostsIndexEntry(A, OSAKA)).toEqual({
      id: "ig:Demo_Ab-123",
      rowUuid: "01900000-0000-7000-8000-000000000301",
      platform: "instagram",
      html: "",
      url: "https://www.instagram.com/reel/Demo_Ab-123/",
      mode: "embed",
      handle: "demo.artist",
      displayName: null,
      postedAt: "2026-11-29",
      category: "その他",
      sourceType: "liveItem",
      sourceTitle: "架空ツアー - 大阪",
      sourceSlug: "/live/demo-osaka/",
      liveUuid: "01900000-0000-7000-8000-0000000000d2",
      tourDates: ["2026-11-29", "2026-12-15"],
    });
  });

  it("X は今までの中身に platform と rowUuid を足しただけ", () => {
    const e = toPostsIndexEntry(x(1), OSAKA)!;
    expect(e).toEqual({
      id: "1200000000000000001",
      html: '<blockquote><p>x1</p>&mdash; Demo (@demo_x) <a href="https://twitter.com/demo_x/status/1200000000000000001">November 21, 2026</a></blockquote>',
      handle: "demo_x",
      displayName: "Demo",
      postedAt: "2026-11-21",
      category: "その他",
      sourceType: "liveItem",
      sourceTitle: "架空ツアー - 大阪",
      sourceSlug: "/live/demo-osaka/",
      platform: "x",
      rowUuid: "01900000-0000-7000-8000-000000000101",
    });
    expect(e).not.toHaveProperty("liveUuid");
  });

  it("作品の Instagram には LIVE の情報を持たせない", () => {
    const e = toPostsIndexEntry(A, { sourceType: "discography", sourceTitle: "W1", sourceSlug: "/discography/#disc-w1" })!;
    expect(e).not.toHaveProperty("liveUuid");
    expect(e).not.toHaveProperty("tourDates");
  });

  it("決まりに合わない Instagram は外す", () => {
    expect(toPostsIndexEntry({ ...A, html: "{}" }, OSAKA)).toBeNull();
  });

  it("例A・例B と X 3 件で 5 件。X 3・Instagram 2。日付不明は末尾", () => {
    const posts = [x(1), x(2), x(3), A]
      .map((r) => toPostsIndexEntry(r, OSAKA))
      .concat([toPostsIndexEntry(B, SINGLE)])
      .filter((e): e is PostsIndexEntry => !!e);
    sortPostsIndex(posts);
    expect(posts).toHaveLength(5);
    expect(posts.filter((p) => p.platform === "x")).toHaveLength(3);
    expect(posts.filter((p) => p.platform === "instagram")).toHaveLength(2);
    expect(posts.map((p) => p.id)).toEqual([
      "ig:Demo_Ab-123",
      "1200000000000000003",
      "1200000000000000002",
      "1200000000000000001",
      "ig:Demo_Xy-456",
    ]);
    expect(posts[4].sourceSlug).toBe("/live/#live-demo-single");
  });
});
