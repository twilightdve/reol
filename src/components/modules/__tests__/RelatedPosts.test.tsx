import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import RelatedPosts from "../RelatedPosts";
import { INSTAGRAM_EMBED_SCRIPT, resetInstagramEmbedScriptForTest } from "../../../utils/instagramEmbedScript";

// X の埋め込みは外へ通信するので、ID だけを出す代わりの部品にする
jest.mock("../tweets", () => ({
  XPost: ({ id, label }: { id: string; label: string | null }) => (
    <p data-testid="x-post">
      {id}
      {label ? ` [${label}]` : ""}
    </p>
  ),
}));

// 編集基盤との共通の決まり(plan/86)の架空の試験値
const IG_A = {
  rowUuid: "01900000-0000-7000-8000-000000000301",
  id: "ig:Demo_Ab-123",
  html: '{"handle":"demo.artist","mode":"embed","postedAt":"2026-11-29","url":"https://www.instagram.com/reel/Demo_Ab-123/","v":1}',
};
const IG_B = {
  rowUuid: "01900000-0000-7000-8000-000000000302",
  id: "ig:Demo_Xy-456",
  html: '{"handle":"demo.artist","mode":"link","postedAt":null,"url":"https://www.instagram.com/p/Demo_Xy-456/","v":1}',
};
const x = (n: number) => ({
  rowUuid: `01900000-0000-7000-8000-00000000010${n}`,
  id: `120000000000000000${n}`,
  html: `<blockquote class="twitter-tweet"><p>x${n}</p>&mdash; Demo (@demo_x) <a href="https://twitter.com/demo_x/status/120000000000000000${n}">November 2${n}, 2026</a></blockquote>`,
});
const X3 = [x(1), x(2), x(3)];
const REF = { kind: "live" as const, date: "2026-11-29" };

const radio = (name: RegExp) => screen.getByRole("radio", { name });

afterEach(() => {
  document.querySelectorAll(`script[src="${INSTAGRAM_EMBED_SCRIPT}"]`).forEach((s) => s.remove());
  delete (window as { instgrm?: unknown }).instgrm;
  resetInstagramEmbedScriptForTest();
  jest.useRealTimers();
});

describe("RelatedPosts", () => {
  const section = (name: RegExp) => screen.getByRole("region", { name });

  it("X だけの時は今までどおり(小見出しも欄も分けない)", () => {
    render(<RelatedPosts parentId="p" posts={X3} reference={REF} />);
    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.queryByText(/^X \d/)).toBeNull();
    expect(screen.getAllByTestId("x-post")).toHaveLength(3);
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
  });

  it("例A: X と Instagram は別の欄。X の欄に X 3 件、Instagram の欄に例A", () => {
    render(<RelatedPosts parentId="p" posts={[...X3, IG_A]} reference={REF} />);
    const xs = section(/^X 3/);
    const igs = section(/^Instagram 1/);
    expect(within(xs).getAllByTestId("x-post")).toHaveLength(3);
    expect(within(xs).queryByText("@demo.artist")).toBeNull();
    expect(within(igs).getByText("@demo.artist")).toBeInTheDocument();
    expect(within(igs).getByText("▸ 2026年11月29日 · 公演当日")).toBeInTheDocument();
    const link = within(igs).getByRole("link", { name: /Instagramで開く/ });
    expect(link).toHaveAttribute("href", "https://www.instagram.com/reel/Demo_Ab-123/");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(within(xs).getByRole("button", { name: "次の投稿" })).toBeEnabled();
    // 1 件だけの欄には送るボタンを出さない
    expect(within(igs).queryByRole("button", { name: "次の投稿" })).toBeNull();
  });

  it("投稿が多い時は、見ている位置の少し先までだけを描き、送ると続きを描く", () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ ...x(1), rowUuid: `row-${i}` }));
    const { container } = render(<RelatedPosts parentId="p" posts={many} reference={REF} />);
    expect(screen.getByText("1 / 9")).toBeInTheDocument();
    expect(screen.getAllByTestId("x-post")).toHaveLength(5);
    expect(screen.getByRole("button", { name: "前の投稿" })).toBeDisabled();
    const track = container.querySelector("ul")!;
    Array.from(track.children).forEach((li, i) => Object.defineProperty(li, "offsetLeft", { value: i * 300, configurable: true }));
    Object.defineProperty(track, "scrollWidth", { value: 1500 });
    Object.defineProperty(track, "clientWidth", { value: 320 });
    track.scrollLeft = 600;
    fireEvent.scroll(track);
    expect(screen.getByText("3 / 9")).toBeInTheDocument();
    expect(screen.getAllByTestId("x-post")).toHaveLength(7);
  });

  it("例B: 日付不明の投稿は、日付を出さない", () => {
    render(<RelatedPosts parentId="p" posts={[IG_B]} reference={REF} />);
    expect(section(/^Instagram 1/)).toBeInTheDocument();
    expect(screen.getByText("@demo.artist")).toBeInTheDocument();
    expect(screen.queryByText(/▸/)).toBeNull();
    expect(screen.getByRole("link", { name: /Instagramで開く/ })).toHaveAttribute("href", "https://www.instagram.com/p/Demo_Xy-456/");
  });

  it("決まりに合わない Instagram の行は出さず、X の埋め込みにも流さない", () => {
    const broken = { rowUuid: "r-bad", id: "ig:Demo_Ab-123", html: '<blockquote class="twitter-tweet"></blockquote>' };
    render(<RelatedPosts parentId="p" posts={[x(1), broken]} reference={REF} />);
    expect(screen.getAllByTestId("x-post").map((e) => e.textContent)).toEqual([expect.stringContaining("1200000000000000001")]);
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("ネタバレの同意前は Instagram を出さず、Instagram の欄で隠した件数だけ伝える", () => {
    render(<RelatedPosts parentId="p" posts={[x(1), IG_A]} reference={REF} hideInstagram />);
    expect(screen.queryByText("@demo.artist")).toBeNull();
    expect(within(section(/^Instagram 0/)).getByText(/Instagram の投稿 1 件を隠しています/)).toBeInTheDocument();
    expect(screen.getAllByTestId("x-post")).toHaveLength(1);
  });
});

// 枠が画面に入ったことを試験から起こす(X と同じ LazyComponent を使う)
let observers: { cb: IntersectionObserverCallback; el: Element[] }[] = [];
beforeEach(() => {
  observers = [];
  (window as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
    entry: { cb: IntersectionObserverCallback; el: Element[] };
    constructor(cb: IntersectionObserverCallback) {
      this.entry = { cb, el: [] };
      observers.push(this.entry);
    }
    observe(el: Element) {
      this.entry.el.push(el);
    }
    disconnect() {
      this.entry.el = [];
    }
  };
});
const enterViewport = () =>
  act(() => {
    for (const o of [...observers]) {
      for (const el of o.el) {
        o.cb([{ isIntersecting: true, target: el } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
      }
    }
  });
const script = () => document.querySelectorAll(`script[src="${INSTAGRAM_EMBED_SCRIPT}"]`);

describe("Instagram の埋め込み", () => {
  const two = [IG_A, { ...IG_A, rowUuid: "01900000-0000-7000-8000-000000000303" }];

  it("枠が画面に入るまでは通信しない。入ったら自動で開き、スクリプトは 1 回だけ読む", () => {
    render(<RelatedPosts parentId="p" posts={two} reference={REF} />);
    expect(script()).toHaveLength(0);
    expect(document.querySelector("blockquote.instagram-media")).toBeNull();
    const [first] = screen.getAllByRole("button", { name: "閉じる" });
    expect(first).toHaveAttribute("aria-expanded", "true");

    enterViewport();
    const panel = document.getElementById(first.getAttribute("aria-controls")!)!;
    expect(panel.querySelector("blockquote.instagram-media")!.getAttribute("data-instgrm-permalink")).toBe(
      "https://www.instagram.com/reel/Demo_Ab-123/"
    );
    expect(document.querySelectorAll("blockquote.instagram-media")).toHaveLength(2);
    expect(script()).toHaveLength(1);
  });

  it("登録が link の投稿も、画面に入ったら自動で開く", () => {
    render(<RelatedPosts parentId="p" posts={[IG_B]} reference={REF} />);
    enterViewport();
    expect(script()).toHaveLength(1);
    expect(document.querySelector("blockquote.instagram-media")!.getAttribute("data-instgrm-permalink")).toBe(
      "https://www.instagram.com/p/Demo_Xy-456/"
    );
  });

  it("読み込めたら公式の処理を呼ぶ。閉じたら埋め込みを消し、ボタンにフォーカスを戻す。押せばまた開く", async () => {
    render(<RelatedPosts parentId="p" posts={[IG_A]} reference={REF} />);
    enterViewport();
    const process = jest.fn();
    window.instgrm = { Embeds: { process } };
    await act(async () => {
      (script()[0] as HTMLScriptElement).onload!(new Event("load"));
    });
    expect(process).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "閉じる" }));
    expect(document.querySelector("blockquote.instagram-media")).toBeNull();
    expect(screen.getByRole("button", { name: "投稿を表示" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "投稿を表示" }));
    enterViewport();
    expect(document.querySelectorAll("blockquote.instagram-media")).toHaveLength(1);
  });

  it("10 秒で読み込めなければ案内を出す。原投稿のリンクは残る", () => {
    jest.useFakeTimers();
    render(<RelatedPosts parentId="p" posts={[IG_A]} reference={REF} />);
    enterViewport();
    expect(screen.getByRole("status")).toHaveTextContent("読み込んでいます");
    act(() => {
      jest.advanceTimersByTime(10000);
    });
    expect(screen.getByRole("alert")).toHaveTextContent("投稿を読み込めませんでした。Instagramでご確認ください。");
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("link", { name: /Instagramで開く/ })).toBeInTheDocument();
  });

  it("スクリプトが読めない時も案内を出し、開き直すと読み直す", async () => {
    render(<RelatedPosts parentId="p" posts={[IG_A]} reference={REF} />);
    enterViewport();
    await act(async () => {
      (script()[0] as HTMLScriptElement).onerror!(new Event("error"));
    });
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(script()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "閉じる" }));
    fireEvent.click(screen.getByRole("button", { name: "投稿を表示" }));
    enterViewport();
    expect(script()).toHaveLength(1);
  });

  it("閉じた投稿の待ちが後から終わっても、案内は出ず、ほかの投稿にも触らない", () => {
    jest.useFakeTimers();
    render(<RelatedPosts parentId="p" posts={two} reference={REF} />);
    enterViewport();
    const [first] = screen.getAllByRole("button", { name: "閉じる" });
    fireEvent.click(first);
    act(() => {
      jest.advanceTimersByTime(10000);
    });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "投稿を表示" })).toHaveLength(1);
    expect(document.querySelectorAll("blockquote.instagram-media")).toHaveLength(1);
  });
});
