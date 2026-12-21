import React, { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { Timeline, FlowbiteTimelineTheme } from "flowbite-react";
import { FlowbiteTimelinePointTheme } from "flowbite-react/lib/esm/components/Timeline/TimelinePoint";
import { FlowbiteTimelineContentTheme } from "flowbite-react/lib/esm/components/Timeline/TimelineContent";
import { FlowbiteTimelineItemTheme } from "flowbite-react/lib/esm/components/Timeline/TimelineItem";
import { LiveInfo } from "../../../types/live";
import EnhancedLiveTimelineItem from "./enhanced-timeline-item";
import LiveGrid from "./LiveGrid";
import LayoutToggle from "../../common/LayoutToggle";
import { useListLayout } from "../../../hooks/useListLayout";
import { useDict } from "../../../i18n/site/SiteLangContext";
import { useCollectionOwned } from "../../../hooks/useCollectionOwned";
import {
  LiveListStateContext,
  findAnchor,
  saveSnapshot,
  snapshotForArrival,
} from "../../../utils/liveListState";

interface LiveProps {
  data: LiveInfo[];
}

const timelinePointTheme: FlowbiteTimelinePointTheme = {
  horizontal: "flex items-center",
  line: "hidden h-0.5 w-full bg-bx-line sm:flex",
  marker: {
    base: {
      horizontal:
        "absolute -left-1.5 h-3 w-3 rounded-full border border-bx-line bg-bx-line",
      vertical:
        "absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border border-bx-line bg-bx-line",
    },
    icon: {
      base: "h-3 w-3 text-bx-blue",
      wrapper:
        "absolute -left-3 flex h-6 w-6 items-center justify-center rounded-full bg-bx-blueDeep ring-8 ring-bx-bg",
    },
  },
  vertical: "",
};

const timelineContentTheme: FlowbiteTimelineContentTheme = {
  root: {
    base: "mt-3 sm:pr-8",
  },
  body: "mb-2 text-sm font-normal text-bx-ink",
  time: "mb-1 text-xs font-normal leading-none text-bx-ink2",
  title: "text-base font-semibold text-bx-ink",
};

const timelineItemTheme: FlowbiteTimelineItemTheme = {
  root: {
    horizontal: "relative mb-6 sm:mb-0",
    vertical: "mb-4 ml-6",
  },
  content: timelineContentTheme,
  point: timelinePointTheme,
};

const timelineRootTheme: FlowbiteTimelineTheme = {
  root: {
    direction: {
      horizontal: "items-base sm:flex",
      vertical: "relative",
    },
  },
  item: timelineItemTheme,
};

const tags = {
  name: ["Reol", "REOL", "れをる"],
  year: [
    "2026",
    "2025",
    "2024",
    "2023",
    "2022",
    "2021",
    "2020",
    "2019",
    "2018",
    "2017",
    "2016",
    "2015",
    "2014",
  ],
  type: ["event", "oneman"],
};

const Live: React.FC<LiveProps> = ({ data }) => {
  const t = useDict().live;
  // リスト／グリッド(plan/85)。#live-… のリンクで来た時はリストで開く
  const [layout, setLayout] = useListLayout("live", "live-");
  const [currentList, setCurrentList] = useState<LiveInfo[]>(data);
  const [currentNames, setCurrentNames] = useState<string[]>([]);
  const [currentYears, setCurrentYears] = useState<string[]>([]);
  const [currentTypes, setCurrentTypes] = useState<string[]>([]);

  const toggleTag = useCallback(
    (currentList: string[], target: string): string[] => {
      if (currentList.includes(target)) {
        return currentList.filter((item) => item !== target);
      } else {
        return [...currentList, target];
      }
    },
    []
  );

  const filterNextList = useCallback(
    (
      nextNames?: string[],
      nextYears?: string[],
      nextTypes?: string[]
    ): LiveInfo[] => {
      let list = data;
      if (nextNames && nextNames.length > 0) {
        list = list.filter((item) => nextNames.includes(item?.name ?? ""));
      }
      if (nextYears && nextYears.length > 0) {
        list = list.filter(
          (item) =>
            (
              item?.date
                .match(/[0-9]{4}/g)
                ?.filter((year) => nextYears.includes(year)) ?? []
            ).length > 0
        );
      }
      if (nextTypes && nextTypes.length > 0) {
        list = list.filter((item) => nextTypes.includes(item?.type ?? ""));
      }

      return list;
    },
    [data]
  );

  const handleNameTagClick = useCallback(
    (tag: string) => {
      const nextNames = toggleTag(currentNames, tag);
      setCurrentNames(nextNames);
      setCurrentList(filterNextList(nextNames, currentYears, currentTypes));
    },
    [currentNames, currentYears, currentTypes, toggleTag, filterNextList]
  );

  const handleYearTagClick = useCallback(
    (tag: string) => {
      const nextYears = toggleTag(currentYears, tag);
      setCurrentYears(nextYears);
      setCurrentList(filterNextList(currentNames, nextYears, currentTypes));
    },
    [currentNames, currentYears, currentTypes, toggleTag, filterNextList]
  );

  const handleTypeTagClick = useCallback(
    (tag: string) => {
      const nextTypes = toggleTag(currentTypes, tag);
      setCurrentTypes(nextTypes);
      setCurrentList(filterNextList(currentNames, currentYears, nextTypes));
    },
    [currentNames, currentYears, currentTypes, toggleTag, filterNextList]
  );

  // 詳細ページから戻った時に、絞り込み・開いていた LIVE・見ていた位置を戻す(utils/liveListState)。
  // どの履歴で来たかは最初の描画で決める(離れる時には history.state がもう次のページになっている)
  const [arrival] = useState(() =>
    typeof window === "undefined" ? null : snapshotForArrival(window.location.hash)
  );
  const openRef = useRef<Record<string, number[]>>({ ...(arrival?.snapshot?.open ?? {}) });
  const filtersRef = useRef({ names: currentNames, years: currentYears, types: currentTypes });
  filtersRef.current = { names: currentNames, years: currentYears, types: currentTypes };
  const listRef = useRef<HTMLDivElement>(null);

  const listState = useMemo(
    () => ({
      restored: arrival?.snapshot ?? null,
      report: (slug: string, sets: number[] | null) => {
        if (sets) openRef.current[slug] = sets;
        else delete openRef.current[slug];
      },
    }),
    [arrival]
  );

  const save = useCallback(() => {
    const root = listRef.current;
    if (!arrival || !root?.isConnected) return;
    saveSnapshot(arrival.storageKey, {
      ...filtersRef.current,
      open: openRef.current,
      anchor: findAnchor(root),
      scrollY: Math.round(window.scrollY),
    });
  }, [arrival]);

  // 離れる時に覚える。リンクを押した時(押した瞬間の位置)、ブラウザの戻る・進む(一覧が消える前)、
  // タブを閉じる・再読み込みの時。外れた後(unmount)では、もう次のページの位置になっているので覚えない
  useEffect(() => {
    document.addEventListener("click", save, true);
    window.addEventListener("popstate", save);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("click", save, true);
      window.removeEventListener("popstate", save);
      window.removeEventListener("pagehide", save);
    };
  }, [save]);

  useEffect(() => {
    const snap = arrival?.snapshot;
    if (!snap) return;
    if (snap.names.length || snap.years.length || snap.types.length) {
      setCurrentNames(snap.names);
      setCurrentYears(snap.years);
      setCurrentTypes(snap.types);
      setCurrentList(filterNextList(snap.names, snap.years, snap.types));
    }
    // 開き直した LIVE が描かれてから位置を合わせる。上の動画・画像・ポストが後から伸びても
    // 目印がずれないよう、少しの間は合わせ直す(触ったらやめる)
    let stopped = false;
    const apply = () => {
      if (stopped) return;
      const el = snap.anchor && document.getElementById(snap.anchor.id);
      const y = el && snap.anchor ? el.getBoundingClientRect().top + window.scrollY - snap.anchor.top : snap.scrollY;
      if (Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(apply);
    const stop = () => {
      stopped = true;
      observer?.disconnect();
      window.clearTimeout(timer);
      for (const type of userInputs) window.removeEventListener(type, stop);
    };
    const userInputs = ["wheel", "touchstart", "keydown", "mousedown"] as const;
    for (const type of userInputs) window.addEventListener(type, stop, { passive: true });
    const timer = window.setTimeout(stop, 2500);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        apply();
        if (listRef.current) observer?.observe(listRef.current);
      })
    );
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 年ごとにグループ化(降順)。開催日は範囲表記("2026-03-14〜2026-07-18")の
  // こともあるため、文字列中の最初の4桁を開始年として使う
  const groupedByYear = React.useMemo(() => {
    const grouped = new Map<string, LiveInfo[]>();
    for (const live of currentList) {
      const year = live.date?.match(/\d{4}/)?.[0] || t.unknownYear;
      if (!grouped.has(year)) grouped.set(year, []);
      grouped.get(year)!.push(live);
    }
    const sortedYears = Array.from(grouped.keys()).sort((a, b) =>
      b.localeCompare(a)
    );
    return sortedYears.map((year) => ({ year, items: grouped.get(year)! }));
  }, [currentList, t.unknownYear]);

  return (
    <LiveListStateContext.Provider value={listState}>
      <div className="w-full pt-2">
        <div className="flex flex-wrap gap-1 text-xs font-bold pb-4">
          {tags.name.map((tag) => {
            return (
              <span
                key={`live-tag-${tag}`}
                className={`px-2 py-1 tracking-wide rounded-md border cursor-pointer transition-colors ${
                  currentNames.includes(tag)
                    ? "bg-bx-yellow text-bx-bg border-bx-yellow"
                    : "border-bx-line text-bx-ink hover:border-bx-blue"
                }`}
                onClick={() => handleNameTagClick(tag)}
              >
                #{tag}
              </span>
            );
          })}
          <br />
          {tags.year.map((tag) => {
            return (
              <span
                key={`live-tag-${tag}`}
                className={`px-2 py-1 tracking-wide rounded-md border cursor-pointer transition-colors ${
                  currentYears.includes(tag)
                    ? "bg-bx-yellow text-bx-bg border-bx-yellow"
                    : "border-bx-line text-bx-ink hover:border-bx-blue"
                }`}
                onClick={() => handleYearTagClick(tag)}
              >
                #{tag}
              </span>
            );
          })}
          <br />
          {tags.type.map((tag) => {
            return (
              <span
                key={`live-tag-${tag}`}
                className={`px-2 py-1 tracking-wide rounded-md border cursor-pointer transition-colors ${
                  currentTypes.includes(tag)
                    ? "bg-bx-yellow text-bx-bg border-bx-yellow"
                    : "border-bx-line text-bx-ink hover:border-bx-blue"
                }`}
                onClick={() => handleTypeTagClick(tag)}
              >
                #{tag === "event" ? t.tagEvent : t.tagOneman}
              </span>
            );
          })}
        </div>
        {/* 公演の数(年見出しと同じ数え方。ツアー・イベントの数ではない) */}
        <div className="flex items-center justify-end gap-3">
          <p className="text-xs text-bx-ink2">
            {t.showCount(currentList.reduce((sum, live) => sum + (live.items?.length ?? 0), 0))}
          </p>
          <LayoutToggle value={layout} onChange={setLayout} />
        </div>

        <div ref={listRef} style={{ isolation: "isolate" }}>
          {groupedByYear.map(({ year, items }) => (
            <div key={`live-year-${year}`}>
              <h2
                id={`live-year-${year}`}
                data-live-anchor
                className="scroll-mt-24 border-b border-bx-line pt-10 pb-3 text-2xl sm:text-3xl font-extrabold text-bx-ink"
              >
                {year}
                {/* 公演の数(参戦回数と同じ数え方。ツアー・イベントの数ではない) */}
                <span className="ml-2 text-xs sm:text-sm font-normal align-middle text-bx-ink3">
                  {t.showCount(items.reduce((sum, live) => sum + (live.items?.length ?? 0), 0))}
                </span>
                <AttendedInYear lives={items} />
              </h2>
              {layout === "grid" ? (
                <LiveGrid lives={items} />
              ) : (
                <Timeline theme={timelineRootTheme}>
                  {items.map((live) => (
                    <EnhancedLiveTimelineItem key={`timeline-item-${live.liveUuid}`} live={live} />
                  ))}
                </Timeline>
              )}
            </div>
          ))}
        </div>
      </div>
    </LiveListStateContext.Provider>
  );
};

/** 年見出しの横の参戦回数(この年のライヴのうち参戦済みにした公演の数。0回の年は出さない) */
const AttendedInYear: React.FC<{ lives: LiveInfo[] }> = ({ lives }) => {
  const t = useDict().live;
  const { owned: attended, mounted } = useCollectionOwned("attended");
  if (!mounted) return null;
  const n = lives.reduce((sum, live) => sum + (live.items ?? []).filter((it) => attended.has(it.liveItemUuid)).length, 0);
  if (n === 0) return null;
  return (
    <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-bx-blue/15 px-2 py-0.5 align-middle text-xs font-bold text-bx-blue sm:text-sm">
      <span aria-hidden>✓</span>
      {t.attendedInYear(n)}
    </span>
  );
};

export default Live;
