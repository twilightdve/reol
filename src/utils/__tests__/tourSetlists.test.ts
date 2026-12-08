import { ongoingItemIds, tourDates } from "../tourSetlists";
import { isOngoing } from "../liveTour";
import { tallyLiveSongs } from "../heardSongs";

const lives = [
  { liveUuid: "active", date: "2026-11-29" },
  { liveUuid: "ended", date: "2026-10-01" },
];
const items = [
  { liveUuid: "active", liveItemUuid: "first", date: "2026-11-29" },
  { liveUuid: "active", liveItemUuid: "last", date: "2026-12-15" },
  { liveUuid: "ended", liveItemUuid: "previous", date: "2026-10-01" },
];
const during = new Date("2026-12-07T10:00:00+09:00");
const after = new Date("2026-12-16T10:00:00+09:00");

test("all dates in an active tour are excluded from reverse lookups until its final day ends", () => {
  expect([...ongoingItemIds(lives, items, during)].sort()).toEqual(["first", "last"]);
  expect([...ongoingItemIds(lives, items, after)]).toEqual([]);
});

test("attendance is preserved while a protected performance is absent from song histories", () => {
  const history = lives.map((live) => ({
    ...live,
    title: live.liveUuid,
    items: items.filter((item) => item.liveUuid === live.liveUuid).map((item) => ({
      ...item, setList: item.liveItemUuid === "last" ? [] : [{ songUuid: "sample", liveItemSongName: "Sample" }],
    })),
  }));
  const active = tallyLiveSongs(history, during);
  expect(active.keysByItem.get("first")).toEqual(new Set());
  expect(active.songs.get("song:sample")?.last?.liveTitle).toBe("ended");
  const ended = tallyLiveSongs(history, after);
  expect(ended.songs.get("song:sample")?.plays).toBe(2);
  expect(ended.songs.get("song:sample")?.last?.liveTitle).toBe("active");
});

test("a festival's period does not keep the tour ongoing after its own shows end", () => {
  const festival = { date: " 2026-12-05~2026-12-08", items: [{ date: "2026-12-06" }, { date: "2026-12-07" }] };
  expect(isOngoing(tourDates(festival), new Date("2026-12-07T20:00:00+09:00"))).toBe(true);
  expect(isOngoing(tourDates(festival), new Date("2026-12-08T10:00:00+09:00"))).toBe(false);
  expect(isOngoing(tourDates({ date: "2026-12-05~2026-12-08", items: [{ date: "" }] }), new Date("2026-12-08T10:00:00+09:00"))).toBe(true);
});
