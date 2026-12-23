import { isOngoing } from "./liveTour";

type Dated = { date?: string | null };
type Tour = Dated & { items?: Dated[] | null };

/**
 * 開催中かどうかを決める日付。公演に日付があれば公演の日付だけを使う。
 * ツアーの日付はフェスの会期(例: 2026-12-05~2026-12-08)のことがあり、
 * それを入れると Reol の出演が済んでも会期の終わりまで「開催中」になるため。
 * 公演に日付が無い時だけツアーの日付を使う。
 */
export const ongoingDates = (tourDate: string | null | undefined, itemDates: (string | null | undefined)[]) =>
  itemDates.some((date) => date?.trim()) ? itemDates : [tourDate];

export const tourDates = (tour?: Tour) =>
  ongoingDates(tour?.date, (tour?.items ?? []).map((item) => item.date));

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

/** 一覧の展開前に出す、公演の日付と会場。日付順。同じ日・同じ会場(1st / 2nd など)は 1 行にまとめる */
export const showDatesAndPlaces = (items?: { date?: string | null; place?: string | null }[] | null) => {
  const rows = new Map<string, { date: string; place: string }>();
  for (const item of items ?? []) {
    const date = item.date?.trim() ?? "";
    const place = item.place?.trim() ?? "";
    if (date || place) rows.set(`${date}|${place}`, { date, place });
  }
  return Array.from(rows.values()).sort((a, b) => a.date.localeCompare(b.date));
};
