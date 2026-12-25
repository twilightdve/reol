import { addedOnDay, idsOf, resolveDays, type Seen, type Snapshot } from "../siteUpdates";

const snap = (over: Partial<Snapshot> = {}): Snapshot => ({ live: [], discography: [], credits: null, ...over });
const live = (over: object = {}) => ({ liveUuid: "l1", slug: "tour", title: "ツアー", posts: [], reports: [], items: [], ...over });
const item = (id: string, over: object = {}) => ({ liveItemUuid: id, slug: `show-${id}`, setList: [], posts: [], ...over });

it("前の日までに無かった ID だけを数え、LIVE から公演へ移した投稿は数えない", () => {
  const seen: Seen = {};
  addedOnDay(seen, idsOf(snap({ live: [live({ posts: [{ livePostId: "1" }], items: [item("a")] })] })));
  const day = addedOnDay(seen, idsOf(snap({ live: [live({ items: [item("a", { posts: [{ liveItemPostId: "1" }, { liveItemPostId: "2" }] })] })] })));
  expect(day).toEqual({ post: { "live:l1": 1 } });
});

it("クレジットのファイルができた日は出発点にし、次の日から数える。伏せている担当は数えない", () => {
  const seen: Seen = {};
  addedOnDay(seen, idsOf(snap()));
  expect(addedOnDay(seen, idsOf(snap({ credits: { people: [], credits: [] } })))).toEqual({});
  const credits = {
    people: [{ uuid: "p1", slug: "p", name: "人" }],
    credits: [
      { uuid: "c1", personUuid: "p1", targetKind: "live", targetUuid: "l1", spoiler: false },
      { uuid: "c2", personUuid: "p1", targetKind: "live", targetUuid: "l1", spoiler: true },
    ],
  };
  expect(addedOnDay(seen, idsOf(snap({ credits })))).toEqual({ person: { "person:p1": 1 }, credit: { "live:l1": 1 } });
});

it("名前とリンクは今のデータから引き、今は無いものは落とす。同じ LIVE の公演は 1 つにまとめる", () => {
  const now = snap({ live: [live({ items: [item("a"), item("b")] })] });
  const days = resolveDays({ "2026-12-01": { credit: { "live_item:a": 2, "live_item:b": 1, "live_item:gone": 5 } }, "2026-12-02": { work: { "work:gone": 1 } } }, now);
  expect(days).toEqual([
    { date: "2026-12-01", groups: [{ kind: "credit", total: 3, items: [{ name: "ツアー", to: "/live/tour/tour/", count: 3 }] }] },
  ]);
});
