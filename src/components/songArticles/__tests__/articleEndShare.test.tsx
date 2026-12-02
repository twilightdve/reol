import React from "react";
import { render, screen } from "@testing-library/react";
import ArticleEnd from "../ArticleEnd";

jest.mock("gatsby", () => ({
  __esModule: true,
  Link: ({ children, to, ...rest }: { children: React.ReactNode; to: string }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));
jest.mock("../../../services/articleLikeService", () => ({
  fetchArticleLikes: jest.fn(() => new Promise(() => undefined)),
  setArticleLike: jest.fn(),
}));
jest.mock("../ArticleCarousel", () => () => null);
jest.mock("../../../utils/analytics", () => ({ trackEvent: jest.fn() }));

const BUILT_AT = Date.parse("2026-12-02T12:00:00Z");
const base = { slug: "seimei-sen", title: "生命線", publishedAt: "2026-11-01T00:00:00Z" };
const renderEnd = (share: React.ComponentProps<typeof ArticleEnd>["share"]) =>
  render(
    <ArticleEnd articleId="a1" series={{ slug: "s", name: "曲を読む" }} tags={[]} related={[]} builtAt={BUILT_AT} share={share} />
  );

describe("ArticleEnd の共有ボタン(plan/82)", () => {
  it("公開済みの記事には出す", () => {
    renderEnd(base);
    const x = screen.getByRole("link", { name: /Xに投稿/ });
    expect(new URL(x.getAttribute("href") as string).searchParams.get("url")).toBe(
      "https://reol.twilightea.com/articles/seimei-sen/"
    );
  });

  it.each([
    ["予約公開で時間前", { ...base, publishedAt: "2027-01-01T00:00:00Z" }],
    ["限定公開", { ...base, unlisted: true }],
    ["プレビュー", { ...base, preview: true }],
    ["noindex", { ...base, noindex: true }],
  ])("%s の記事には出さない", (_, share) => {
    renderEnd(share);
    expect(screen.queryByRole("link", { name: /Xに投稿/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /リンクをコピー/ })).toBeNull();
  });
});
