import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import type { PageProps } from "gatsby";
import LiveItemPage, { Head, LiveItemPageContext } from "../live-item";
import { getDict } from "../../i18n/site/dict";

const { renderToStaticMarkup } = jest.requireActual<typeof import("react-dom/server")>("react-dom/server.node");

jest.mock("gatsby", () => ({
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
  graphql: jest.fn(),
  useStaticQuery: () => ({ siteBuildMetadata: null }),
}));
jest.mock("../../components/modules/layout", () =>
  ({ children }: { children: React.ReactNode }) => <>{children}</>
);

const context: LiveItemPageContext = {
  liveItemUuid: "show-a", liveUuid: "tour-a", slug: "first-show", liveSlug: "first-tour",
  liveTitle: "Sample tour", liveItemName: "First show", date: "2030-06-11",
  siblingItems: [{ slug: "last-show", date: "2030-06-13", liveItemName: "Last show", place: null }],
  place: null, placeSite: null, address: null, googleMapsUrl: null,
  youtubeVideoId: null, spotifyPlaylistId: null, reports: [], posts: [],
  setList: [{ liveItemSongUuid: "row-a", liveItemSongName: "Fixture track", type: "song", slug: "fixture-track", youtubeVideoId: null }],
};
const props = (pageContext: LiveItemPageContext) => ({ pageContext } as PageProps<object, LiveItemPageContext>);
const dict = getDict("ja");

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date("2030-06-12T03:00:00Z"));
  sessionStorage.clear();
});
afterEach(() => jest.useRealTimers());

it("直接開いた公演の静的HTMLと検索用データは曲名を伏せ、ツアー終了後は掲載する", () => {
  const body = () => renderToStaticMarkup(<LiveItemPage {...props(context)} />);
  const head = () => renderToStaticMarkup(<Head {...props(context)} />);
  expect(body()).toContain(dict.live.showSpoiler);
  expect(body()).not.toContain("Fixture track");
  expect(head()).not.toContain("Fixture track");
  jest.setSystemTime(new Date("2030-06-13T15:00:00Z"));
  expect(body()).toContain("Fixture track");
  expect(head()).toContain("Fixture track");
});

it("同意したツアーだけ曲・コピー・再生を開き、別ツアーから戻った時も同意を共有する", () => {
  const { rerender } = render(<LiveItemPage {...props(context)} />);
  const copy = () => screen.queryByRole("button", { name: dict.show.copy });
  const player = () => screen.queryByRole("link", { name: dict.show.relive });
  expect(copy()).toBeNull();
  expect(player()).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: dict.live.showSpoiler }));
  expect(screen.getByText("Fixture track")).toBeInTheDocument();
  expect(copy()).toBeInTheDocument();
  expect(player()).toBeInTheDocument();
  expect(sessionStorage.getItem("spoiler-ack-tour-a")).toBe("1");

  rerender(<LiveItemPage {...props({ ...context, liveUuid: "tour-b" })} />);
  expect(screen.queryByText("Fixture track")).toBeNull();
  expect(screen.getByRole("button", { name: dict.live.showSpoiler })).toBeInTheDocument();
  rerender(<LiveItemPage {...props(context)} />);
  expect(screen.getByText("Fixture track")).toBeInTheDocument();
});
