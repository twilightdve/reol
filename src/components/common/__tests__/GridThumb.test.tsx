import React from "react";
import { fireEvent, render } from "@testing-library/react";
import GridThumb from "../GridThumb";

const SPOTIFY = "https://image-cdn-ak.spotifycdn.com/image/abc";
const youtube = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const img = (c: HTMLElement) => c.querySelector("img");

describe("GridThumb", () => {
  it("preferSrc では Spotify → YouTube → 代わりの中身の順に替える", () => {
    const { container, getByText } = render(
      <GridThumb shape="square" src={SPOTIFY} preferSrc youtubeId="abcdefghijk" fallback={<span>none</span>} />
    );
    expect(img(container)?.getAttribute("src")).toBe(SPOTIFY);
    // Spotify の画像は帯が無いので拡大しない
    expect(img(container)?.className).not.toContain("scale-[1.34]");
    fireEvent.error(img(container)!);
    expect(img(container)?.getAttribute("src")).toBe(youtube("abcdefghijk"));
    expect(img(container)?.className).toContain("scale-[1.34]");
    fireEvent.error(img(container)!);
    expect(img(container)).toBeNull();
    expect(getByText("none")).toBeTruthy();
  });

  it("Spotify が無ければ YouTube、どちらも無ければ代わりの中身", () => {
    const a = render(<GridThumb shape="square" src={null} preferSrc youtubeId="abcdefghijk" fallback={<span>none</span>} />);
    expect(img(a.container)?.getAttribute("src")).toBe(youtube("abcdefghijk"));
    const b = render(<GridThumb shape="square" preferSrc fallback={<span>none2</span>} />);
    expect(b.getByText("none2")).toBeTruthy();
  });

  it("既定(LIVE)は YouTube を先に使う", () => {
    const { container } = render(<GridThumb shape="wide" src="https://example.com/og.png" youtubeId="abcdefghijk" fallback={null} />);
    expect(img(container)?.getAttribute("src")).toBe(youtube("abcdefghijk"));
  });
});
