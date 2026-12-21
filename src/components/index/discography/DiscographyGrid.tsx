import React from "react";
import { FaMusic } from "react-icons/fa6";
import { DiscographyWithSongs } from "../../../types/discography";
import { useCollectionOwned } from "../../../hooks/useCollectionOwned";
import { panelAfterIndex, useGridColumns } from "../../../hooks/useGridColumns";
import { useDict } from "../../../i18n/site/SiteLangContext";
import { formatLabel } from "../../../i18n/site/dict";
import CheckToggle from "../../collection/CheckToggle";
import GridThumb from "../../common/GridThumb";
import EnhancedTimelineItem, { getYouTubeVideoId } from "./enhanced-timeline-item";

/**
 * DISCOGRAPHY のグリッド表示(plan/85)。1 年分の作品を正方形の画像で並べる。
 * 作品ごとのページは無いので、押した升の段のすぐ下に、リストで開いた時と同じ中身を横幅いっぱいに開く。
 */
type Props = {
  items: DiscographyWithSongs[];
  openUuid: string | null;
  onOpen: (uuid: string | null) => void;
};

const DiscographyGrid: React.FC<Props> = ({ items, openUuid, onOpen }) => {
  const dict = useDict();
  const t = dict.discography;
  const { owned, mounted, toggle } = useCollectionOwned();
  const [gridRef, columns] = useGridColumns();
  const openIndex = items.findIndex((d) => d.discographyUuid === openUuid);
  const panelAfter = openIndex >= 0 ? panelAfterIndex(openIndex, columns, items.length) : -1;

  return (
    <ul ref={gridRef} className="grid grid-cols-2 gap-x-3 gap-y-6 pt-5 sm:grid-cols-3 md:grid-cols-4">
      {items.map((item, i) => {
        const isOpen = i === openIndex;
        const videoId =
          getYouTubeVideoId(item.xfdUrl) ?? item.songs.map((s) => getYouTubeVideoId(s.musicVideoUrl)).find(Boolean) ?? null;
        const panelId = `disc-panel-${item.discographyUuid}`;
        return (
          <React.Fragment key={item.discographyUuid}>
            <li className="min-w-0">
              <button
                type="button"
                onClick={() => onOpen(isOpen ? null : item.discographyUuid)}
                aria-expanded={isOpen}
                aria-controls={isOpen ? panelId : undefined}
                className="group block w-full rounded-md text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-bx-yellow"
              >
                <GridThumb
                  shape="square"
                  src={item.spotifyArtworkUrl}
                  preferSrc
                  youtubeId={videoId}
                  selected={isOpen}
                  fallback={
                    <span className="flex h-full w-full items-center justify-center text-2xl text-bx-ink3">
                      <FaMusic aria-hidden="true" />
                    </span>
                  }
                />
                <span className="mt-2 flex flex-wrap gap-x-1.5 text-[11px] tabular-nums text-bx-ink3">
                  <span>{item.releaseDate?.replaceAll("-", "/")}</span>
                  {item.format && (
                    <>
                      <span aria-hidden>·</span>
                      <span className="font-bold tracking-[0.08em]">{formatLabel(dict, item.format)}</span>
                    </>
                  )}
                </span>
                <span className="mt-0.5 line-clamp-2 text-sm font-bold leading-snug text-bx-ink transition-colors group-hover:text-bx-blueLight">
                  {item.title}
                </span>
              </button>
              <CheckToggle
                checked={mounted && owned.has(item.discographyUuid)}
                onToggle={() => toggle(item.discographyUuid)}
                label={t.markOwned}
                checkedLabel={t.owned}
                uncheckTitle={t.unmarkOwned}
                itemName={item.title}
                className="mt-1.5"
              />
            </li>
            {i === panelAfter && openIndex >= 0 && (
              <li id={`disc-panel-${items[openIndex].discographyUuid}`} className="col-span-full border-t border-bx-line">
                <EnhancedTimelineItem
                  key={items[openIndex].discographyUuid}
                  item={items[openIndex]}
                  defaultExpanded
                  onCollapse={() => onOpen(null)}
                />
              </li>
            )}
          </React.Fragment>
        );
      })}
    </ul>
  );
};

export default DiscographyGrid;
