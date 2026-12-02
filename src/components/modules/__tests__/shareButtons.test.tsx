import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import ShareButtons from "../ShareButtons";
import { trackEvent } from "../../../utils/analytics";

jest.mock("../../../utils/analytics", () => ({ trackEvent: jest.fn() }));
const mockTrack = trackEvent as jest.Mock;

const props = {
  url: "https://reol.twilightea.com/songs/edge/",
  text: "Reol「エッジ」",
  contentType: "song" as const,
  itemId: "edge",
};

const setShare = (fn: unknown) => {
  Object.defineProperty(navigator, "share", { value: fn, configurable: true, writable: true });
};
const setClipboard = (writeText: unknown) => {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
};

beforeEach(() => {
  mockTrack.mockClear();
  setShare(undefined);
});

describe("ShareButtons", () => {
  it("X の投稿画面へのリンクを出し、押すと記録する", () => {
    render(<ShareButtons {...props} />);
    const x = screen.getByRole("link", { name: /Xに投稿/ });
    expect(x.getAttribute("href")).toContain("https://x.com/intent/post?");
    expect(x.getAttribute("rel")).toBe("noopener noreferrer");
    fireEvent.click(x);
    expect(mockTrack).toHaveBeenCalledWith(
      "share",
      expect.objectContaining({ label: "song/x", method: "x", content_type: "song", item_id: "edge" })
    );
  });

  it("navigator.share が無い時は「共有」を出さない", () => {
    render(<ShareButtons {...props} />);
    expect(screen.queryByRole("button", { name: /^共有$/ })).toBeNull();
  });

  it("共有シートを閉じた時は記録しない", async () => {
    const share = jest.fn().mockRejectedValue(Object.assign(new Error("x"), { name: "AbortError" }));
    setShare(share);
    render(<ShareButtons {...props} />);
    const btn = await screen.findByRole("button", { name: /共有/ });
    await act(async () => {
      fireEvent.click(btn);
    });
    expect(share).toHaveBeenCalledWith({ text: props.text, url: props.url });
    expect(mockTrack).not.toHaveBeenCalled();
  });

  it("共有シートで送った時は native を記録する", async () => {
    setShare(jest.fn().mockResolvedValue(undefined));
    render(<ShareButtons {...props} fromList />);
    const btn = await screen.findByRole("button", { name: /共有/ });
    await act(async () => {
      fireEvent.click(btn);
    });
    expect(mockTrack).toHaveBeenCalledWith("share", expect.objectContaining({ label: "song@list/native" }));
  });

  it("コピーすると「コピーしました」を出す", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    setClipboard(writeText);
    render(<ShareButtons {...props} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /リンクをコピー/ }));
    });
    expect(writeText).toHaveBeenCalledWith(props.url);
    expect(screen.getAllByText("コピーしました").length).toBeGreaterThan(0);
  });

  it("コピーできない時は URL を選べる形で見せる", async () => {
    setClipboard(jest.fn().mockRejectedValue(new Error("denied")));
    render(<ShareButtons {...props} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /リンクをコピー/ }));
    });
    expect((screen.getByDisplayValue(props.url) as HTMLInputElement).readOnly).toBe(true);
  });

  it("押しても親の click に伝えない(一覧の行が開閉しない)", () => {
    const parent = jest.fn();
    render(
      <div onClick={parent}>
        <ShareButtons {...props} />
      </div>
    );
    fireEvent.click(screen.getByRole("link", { name: /Xに投稿/ }));
    fireEvent.click(screen.getByRole("button", { name: /リンクをコピー/ }));
    expect(parent).not.toHaveBeenCalled();
  });
});
