import { showDatesAndPlaces } from "../tourSetlists";

it("日付順に並べ、同じ日・同じ会場は 1 行にまとめる", () => {
  expect(
    showDatesAndPlaces([
      { date: "2027-01-20", place: "会場B" },
      { date: "2027-01-13", place: "会場A" },
      { date: "2027-01-13", place: "会場A" },
    ])
  ).toEqual([
    { date: "2027-01-13", place: "会場A" },
    { date: "2027-01-20", place: "会場B" },
  ]);
});

it("公演が無い時は空", () => {
  expect(showDatesAndPlaces(null)).toEqual([]);
});
