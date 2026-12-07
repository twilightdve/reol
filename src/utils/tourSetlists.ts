import { isOngoing } from "./liveTour";

type Dated = { date?: string | null };
type Tour = Dated & { items?: Dated[] | null };

export const tourDates = (tour?: Tour) =>
  [tour?.date, ...(tour?.items ?? []).map((item) => item.date)];

/** 開催中の公演は参加者向けの表示に残し、一般の演奏履歴・集計からだけ外す。 */
export const ongoingItemIds = (
  lives: (Dated & { liveUuid: string })[],
  items: (Dated & { liveUuid: string; liveItemUuid: string })[],
  now: Date,
): Set<string> => {
  const byTour = new Map<string, typeof items>();
  for (const item of items) {
    const group = byTour.get(item.liveUuid);
    if (group) group.push(item);
    else byTour.set(item.liveUuid, [item]);
  }
  const ongoing = new Set<string>();
  for (const live of lives) {
    const group = byTour.get(live.liveUuid) ?? [];
    if (isOngoing(tourDates({ date: live.date, items: group }), now)) {
      for (const item of group) ongoing.add(item.liveItemUuid);
    }
  }
  return ongoing;
};
