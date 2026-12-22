import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import PostsPage from "../posts";

jest.mock("gatsby", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  graphql: jest.fn(),
  useStaticQuery: () => ({ siteBuildMetadata: null }),
}));
jest.mock("../../components/modules/layout", () => ({ children }: { children: React.ReactNode }) => <>{children}</>);
jest.mock("react-twitter-widgets", () => ({ Tweet: ({ tweetId }: { tweetId: string }) => <p>tweet {tweetId}</p> }));

// 編集基盤との共通の決まり(plan/86)の架空の試験値
const TOUR = "01900000-0000-7000-8000-0000000000d2";
const OTHER_TOUR = "01900000-0000-7000-8000-0000000000f9";
const SINGLE = "01900000-0000-7000-8000-0000000000e1";
const ig = (over: Record<string, unknown>) => ({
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
  liveUuid: TOUR,
  tourDates: ["2026-11-29", "2026-12-15"],
  ...over,
});
const xPost = (n: number) => ({
  id: `12000000000000${String(n).padStart(5, "0")}`,
  rowUuid: `01900000-0000-7000-8000-0000000${String(n).padStart(5, "0")}`,
  platform: "x",
  html: `<blockquote><p>x${n}</p></blockquote>`,
  handle: "demo_x",
  displayName: "Demo",
  postedAt: `2025-01-${String((n % 28) + 1).padStart(2, "0")}`,
  category: "その他",
  sourceType: "discography",
  sourceTitle: `架空の作品 ${n}`,
  sourceSlug: `/discography/#disc-w${n}`,
});
const POSTS = [
  ig({}),
  // 例D: 同じ投稿を、根拠のある別の親(東京回)にも結んだ
  ig({ rowUuid: "01900000-0000-7000-8000-000000000304", sourceTitle: "架空ツアー - 東京", sourceSlug: "/live/demo-tokyo/" }),
  // 別の開催中ツアー
  ig({
    id: "ig:Demo_Cd-789",
    rowUuid: "01900000-0000-7000-8000-000000000305",
    url: "https://www.instagram.com/p/Demo_Cd-789/",
    sourceTitle: "別の架空ツアー",
    sourceSlug: "/live/other/",
    liveUuid: OTHER_TOUR,
  }),
  ...Array.from({ length: 22 }, (_, i) => xPost(i + 1)),
  // 例B: 単独公演の LIVE に結んだ、日付不明・リンクだけの投稿(一覧では末尾)
  ig({
    id: "ig:Demo_Xy-456",
    rowUuid: "01900000-0000-7000-8000-000000000302",
    url: "https://www.instagram.com/p/Demo_Xy-456/",
    mode: "link",
    postedAt: null,
    sourceType: "live",
    sourceTitle: "架空の単独公演",
    sourceSlug: "/live/#live-demo-single",
    liveUuid: SINGLE,
    tourDates: ["2026-10-01"],
  }),
];

const renderPage = async (posts: unknown[] = POSTS) => {
  (global as { fetch?: unknown }).fetch = jest.fn(() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve({ posts }) })
  );
  render(<PostsPage />);
  await act(async () => {
    await Promise.resolve();
  });
};
const radio = (group: string, name: string | RegExp) =>
  within(screen.getByRole("radiogroup", { name: group })).getByRole("radio", { name });
const count = () => screen.getByText(/^\d+件$/).textContent;

beforeEach(() => {
  // 架空ツアーは 11/29 と 12/15。12/01 は開催中
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] }).setSystemTime(new Date("2026-12-01T03:00:00Z"));
  sessionStorage.clear();
});
afterEach(() => jest.useRealTimers());

it("媒体・種別・年・検索をすべて重ねて絞り、条件を変えたら 20 件に戻す", async () => {
  await renderPage();
  expect(count()).toBe("26件");
  expect(screen.getByText("もっと見る (6件)")).toBeInTheDocument();
  fireEvent.click(screen.getByText("もっと見る (6件)"));
  expect(screen.queryByText(/もっと見る/)).toBeNull();

  fireEvent.click(radio("媒体で絞り込み", "Instagram"));
  expect(count()).toBe("4件");
  fireEvent.click(radio("種別で絞り込み", "公演"));
  expect(count()).toBe("3件");
  fireEvent.change(screen.getByPlaceholderText("曲名・ライブ名で検索"), { target: { value: "東京" } });
  expect(count()).toBe("1件");

  fireEvent.change(screen.getByPlaceholderText("曲名・ライブ名で検索"), { target: { value: "" } });
  fireEvent.click(radio("種別で絞り込み", "すべて"));
  // 年を選ぶと日付不明(例B)は外れる
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "2026" } });
  expect(count()).toBe("3件");

  fireEvent.change(screen.getByRole("combobox"), { target: { value: "ALL" } });
  fireEvent.click(radio("媒体で絞り込み", "すべて"));
  expect(screen.getByText("もっと見る (6件)")).toBeInTheDocument();
});

it("開催中のツアーの Instagram は、同意するまで投稿者・リンク・埋め込みを隠す。同意は同じツアーだけ", async () => {
  await renderPage();
  fireEvent.click(radio("媒体で絞り込み", "Instagram"));
  const items = () => screen.getAllByRole("listitem");
  expect(items()).toHaveLength(4);
  // 開催中の 3 件は隠し、親ページへのリンクは残す
  expect(screen.getAllByText(/ネタバレを防ぐため、投稿者とリンクを隠しています/)).toHaveLength(3);
  // 隠している行には分類の印も出さない(例B の「その他」だけ)
  expect(screen.getAllByText("その他", { selector: "span" })).toHaveLength(1);
  expect(screen.getByRole("link", { name: "架空ツアー - 大阪" })).toHaveAttribute("href", "/live/demo-osaka/");
  // 終わった単独公演(例B)は見える。登録が link でも埋め込みを開ける
  const single = items()[3];
  expect(within(single).getByText("@demo.artist")).toBeInTheDocument();
  expect(within(single).getByRole("button", { name: "投稿を表示" })).toBeInTheDocument();
  expect(within(single).getByRole("link", { name: /Instagramで開く/ })).toHaveAttribute("href", "https://www.instagram.com/p/Demo_Xy-456/");

  fireEvent.click(within(items()[0]).getByRole("button", { name: "ネタバレを承知で表示する" }));
  expect(sessionStorage.getItem(`spoiler-ack-${TOUR}`)).toBe("1");
  // 同じツアーの 2 件(大阪・東京)が開き、別のツアーは隠したまま
  expect(screen.getAllByText(/ネタバレを防ぐため/)).toHaveLength(1);
  expect(within(items()[2]).queryByText("@demo.artist")).toBeNull();
  expect(within(items()[0]).getByText("@demo.artist")).toBeInTheDocument();
  expect(within(items()[1]).getByText("@demo.artist")).toBeInTheDocument();
});

it("例D: 同じ投稿を別の親に結んだ 2 件は、片方を開いても他方は開かない", async () => {
  sessionStorage.setItem(`spoiler-ack-${TOUR}`, "1");
  await renderPage();
  fireEvent.click(radio("媒体で絞り込み", "Instagram"));
  const [osaka, tokyo] = screen.getAllByRole("listitem");
  fireEvent.click(within(osaka).getByRole("button", { name: "投稿を表示" }));
  expect(within(osaka).getByRole("button", { name: "閉じる" })).toHaveAttribute("aria-expanded", "true");
  expect(within(tokyo).getByRole("button", { name: "投稿を表示" })).toHaveAttribute("aria-expanded", "false");
  expect(document.querySelectorAll("blockquote.instagram-media")).toHaveLength(1);
  // 絞り込みを変えても、別の投稿が勝手に開かない
  fireEvent.click(radio("種別で絞り込み", "公演"));
  expect(within(screen.getAllByRole("listitem")[1]).getByRole("button", { name: "投稿を表示" })).toBeInTheDocument();
});

it("一覧データの Instagram が決まりに合わなければ出さない(古い一覧データの数字の ID は X)", async () => {
  const legacyX = { ...xPost(1), platform: undefined, rowUuid: undefined };
  const badIg = ig({ url: "https://www.instagram.com.example.org/reel/Demo_Ab-123/" });
  await renderPage([legacyX, badIg]);
  expect(count()).toBe("1件");
  expect(screen.getByText("x1")).toBeInTheDocument();
});
