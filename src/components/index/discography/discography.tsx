import React, { Component } from "react";
import { Button, FlowbiteTimelineTheme, Timeline } from "flowbite-react";
import { DiscographyWithSongs } from "../../../types/discography";
import { FlowbiteTimelinePointTheme } from "flowbite-react/lib/esm/components/Timeline/TimelinePoint";
import { FlowbiteTimelineContentTheme } from "flowbite-react/lib/esm/components/Timeline/TimelineContent";
import { FlowbiteTimelineItemTheme } from "flowbite-react/lib/esm/components/Timeline/TimelineItem";
import EnhancedTimelineItem from "./enhanced-timeline-item";
import DiscographyGrid from "./DiscographyGrid";
import LayoutToggle from "../../common/LayoutToggle";
import { ListLayout, useListLayout } from "../../../hooks/useListLayout";
import { useDict } from "../../../i18n/site/SiteLangContext";
import { formatLabel, SiteDict } from "../../../i18n/site/dict";

type Props = {
  data: DiscographyWithSongs[];
  /** 表示言語の辞書(クラスコンポーネントのためラッパーから渡す) */
  dict: SiteDict;
  /** リスト／グリッド(plan/85。覚える仕組みはフックなのでラッパーから渡す) */
  layout: ListLayout;
  onLayoutChange: (v: ListLayout) => void;
};

type State = {
  expand: boolean[];
  currentList: DiscographyWithSongs[];
  currentNames: string[];
  currentYears: string[];
  currentFormats: string[];
  /** グリッドで開いている作品 */
  openUuid: string | null;
};

const timelinePointTheme: FlowbiteTimelinePointTheme = {
  horizontal: "flex items-center",
  line: "hidden h-0.5 w-full bg-bx-line sm:flex",
  marker: {
    base: {
      horizontal:
        "absolute -left-1.5 h-3 w-3 rounded-full border border-bx-bg bg-bx-line",
      vertical:
        "absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border border-bx-bg bg-bx-line",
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
  name: ["Reol", "REOL", "れをる", "あにょすぺにょすゃゃ", "FZMZ(icy)"],
  type: [
    "SG",
    "配信SG",
    "EP",
    "miniAL",
    "fullAL",
    "DVD/BD",
    "MV",
    "歌ってみた",
    "LP"
  ],
};

/** 絞り込みの年。作品データにある年だけを新しい順に出す(翌年発売の作品が登録されたら自動で増える) */
const releaseYears = (data: DiscographyWithSongs[]): string[] =>
  Array.from(
    new Set(data.map((item) => item.releaseDate?.split("-")[0] ?? ""))
  )
    .filter((year) => year !== "")
    .sort((a, b) => b.localeCompare(a));

class Discography extends Component<Props, State> {
  constructor(props: Props) {
    super(props);

    this.state = {
      expand: this.props.data.map((v, i) => false),
      currentList: this.props.data,
      currentNames: [],
      currentYears: [],
      currentFormats: [],
      openUuid: null,
    };
  }

  toggleTag(currentList: string[], target: string) {
    let list = currentList;
    if (list.includes(target)) {
      list = currentList.filter((item) => item !== target);
    } else {
      list.push(target);
    }
    return list;
  }

  filterNextList(
    nextNames?: string[],
    nextYears?: string[],
    nextFormats?: string[]
  ) {
    let list = this.props.data;
    if (nextNames && nextNames.length > 0) {
      list = list.filter((item) => nextNames?.includes(item?.name ?? ""));
    }
    if (nextYears && nextYears.length > 0) {
      list = list.filter((item) =>
        nextYears?.includes(item?.releaseDate?.split("-")[0] ?? "")
      );
    }
    if (nextFormats && nextFormats.length > 0) {
      list = list.filter((item) => nextFormats?.includes(item?.format ?? ""));
    }

    return list;
  }

  // 年ごとにグループ化(降順)。フィルタ後のlistに対して行う
  groupByYear(list: DiscographyWithSongs[]) {
    const grouped = new Map<string, DiscographyWithSongs[]>();
    for (const item of list) {
      const year = item.releaseDate?.split("-")[0] || this.props.dict.discography.unknownYear;
      if (!grouped.has(year)) grouped.set(year, []);
      grouped.get(year)!.push(item);
    }
    const sortedYears = Array.from(grouped.keys()).sort((a, b) =>
      b.localeCompare(a)
    );
    return sortedYears.map((year) => ({ year, items: grouped.get(year)! }));
  }

  render() {
    const list = this.state.currentList;
    const groupedByYear = this.groupByYear(list);
    return (
      <div className="w-full pt-2">
        <div className="flex flex-wrap gap-1 text-xs font-bold">
          {tags.name.map((tag) => {
            return (
              <span
                key={`discography-tag-${tag}`}
                className={`px-2 py-1 tracking-wide rounded-md border transition-colors cursor-pointer ${
                  this.state.currentNames.includes(tag)
                    ? "border-bx-yellow text-bx-yellow bg-bx-surface/5"
                    : "border-bx-line text-bx-ink3 bg-bx-surface/5 hover:border-bx-blue"
                }`}
                onClick={(event) => {
                  const nextNames = this.toggleTag(
                    this.state.currentNames,
                    tag
                  );
                  this.setState({
                    ...this.state,
                    currentNames: nextNames,
                    currentList: this.filterNextList(
                      nextNames,
                      this.state.currentYears,
                      this.state.currentFormats,
                    ),
                  });
                }}
              >
                #{tag}
              </span>
            );
          })}
          <br />
          {releaseYears(this.props.data).map((tag) => {
            return (
              <span
                key={`discography-tag-${tag}`}
                className={`px-2 py-1 tracking-wide rounded-md border transition-colors cursor-pointer ${
                  this.state.currentYears.includes(tag)
                    ? "border-bx-yellow text-bx-yellow bg-bx-surface/5"
                    : "border-bx-line text-bx-ink3 bg-bx-surface/5 hover:border-bx-blue"
                }`}
                onClick={(event) => {
                  const nextYears = this.toggleTag(
                    this.state.currentYears,
                    tag
                  );
                  this.setState({
                    ...this.state,
                    currentYears: nextYears,
                    currentList: this.filterNextList(
                      this.state.currentNames,
                      nextYears,
                      this.state.currentFormats,
                    ),
                  });
                }}
              >
                #{tag}
              </span>
            );
          })}
          <br />
          {tags.type.map((tag) => {
            return (
              <span
                key={`discography-tag-${tag}`}
                className={`px-2 py-1 tracking-wide rounded-md border transition-colors cursor-pointer ${
                  this.state.currentFormats.includes(tag)
                    ? "border-bx-yellow text-bx-yellow bg-bx-surface/5"
                    : "border-bx-line text-bx-ink3 bg-bx-surface/5 hover:border-bx-blue"
                }`}
                onClick={(event) => {
                  const nextFormats = this.toggleTag(
                    this.state.currentFormats,
                    tag
                  );
                  this.setState({
                    ...this.state,
                    currentFormats: nextFormats,
                    currentList: this.filterNextList(
                      this.state.currentNames,
                      this.state.currentYears,
                      nextFormats,
                    ),
                  });
                }}
              >
                #{formatLabel(this.props.dict, tag)}
              </span>
            );
          })}
        </div>
        <div className="flex items-center justify-end gap-3 pt-2">
          <p className="text-xs text-bx-ink2">{this.props.dict.discography.count(list.length)}</p>
          <LayoutToggle value={this.props.layout} onChange={this.props.onLayoutChange} />
        </div>

        {/* 年ジャンプ索引(スティッキー) */}
        {groupedByYear.length > 1 && (
          <div className="sticky top-0 z-20 py-2 bg-bx-bg border-b border-bx-line overflow-x-auto whitespace-nowrap">
            {groupedByYear.map(({ year }) => (
              <a
                key={`year-jump-${year}`}
                href={`#disc-year-${year}`}
                className="inline-block px-2 py-1 mr-1 text-xs font-bold rounded-md text-bx-ink3 hover:text-bx-blue hover:bg-bx-surface/5 transition-colors"
              >
                {year}
              </a>
            ))}
          </div>
        )}

        <div style={{ isolation: "isolate" }}>
          {groupedByYear.map(({ year, items }) => (
            <div key={`disco-year-${year}`}>
              <h2
                id={`disc-year-${year}`}
                className="scroll-mt-24 border-b border-bx-line pt-10 pb-3 text-2xl sm:text-3xl font-extrabold text-bx-ink"
              >
                {year}
                <span className="ml-2 text-xs sm:text-sm font-normal align-middle text-bx-ink3">
                  {this.props.dict.discography.count(items.length)}
                </span>
              </h2>
              {this.props.layout === "grid" ? (
                <DiscographyGrid
                  items={items}
                  openUuid={this.state.openUuid}
                  onOpen={(openUuid) => this.setState({ openUuid })}
                />
              ) : (
                <Timeline theme={timelineRootTheme}>
                  {items.map((item) => (
                    <div
                      key={`disco-timeline-${item.discographyUuid}`}
                      id={item.slug ? `disc-${item.slug}` : undefined}
                      className="scroll-mt-24"
                    >
                      <EnhancedTimelineItem item={item} />
                    </div>
                  ))}
                </Timeline>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }
}

// クラスコンポーネントでは useDict を使えないため、辞書をラッパーから props で渡す
const DiscographyWithDict: React.FC<{ data: DiscographyWithSongs[] }> = ({ data }) => {
  const [layout, setLayout] = useListLayout("discography", "disc-");
  return <Discography data={data} dict={useDict()} layout={layout} onLayoutChange={setLayout} />;
};

export default DiscographyWithDict;
