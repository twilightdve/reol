import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { DiscographyWithSongs } from "../../../../types/discography";
import Discography from "../discography";

jest.mock("gatsby", () => ({ Link: () => null }), { virtual: true });
jest.mock("../enhanced-timeline-item", () => ({
  __esModule: true,
  default: ({ item }: { item: DiscographyWithSongs }) => <p data-testid="work">{item.slug}</p>,
}));

const work = (slug: string, releaseDate: string | null) =>
  ({ discographyUuid: slug, slug, title: slug, name: "Reol", format: "配信SG", releaseDate, songs: [] }) as unknown as DiscographyWithSongs;

const years = () => screen.queryAllByText(/^#\d{4}$/).map((e) => e.textContent);
const works = () => screen.getAllByTestId("work").map((e) => e.textContent);

describe("DISCOGRAPHY の年の絞り込み", () => {
  const data = [work("noir", "2027-01-10"), work("b", "2026-05-01"), work("c", "2026-01-01"), work("d", null), work("e", "2012-08-01")];

  test("作品のある年だけを新しい順に1つずつ出す", () => {
    render(<Discography data={data} />);
    expect(years()).toEqual(["#2027", "#2026", "#2012"]);
  });

  test("2027年で絞り込むと2027年の作品だけになり、もう一度押すと戻る", () => {
    render(<Discography data={data} />);
    fireEvent.click(screen.getByText("#2027"));
    expect(works()).toEqual(["noir"]);
    expect(years()).toEqual(["#2027", "#2026", "#2012"]);
    fireEvent.click(screen.getByText("#2027"));
    expect(works()).toHaveLength(5);
  });
});
