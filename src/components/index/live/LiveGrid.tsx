import React from "react";
import { LangLink, useDict } from "../../../i18n/site/SiteLangContext";
import { LiveInfo } from "../../../types/live";
import { useCollectionOwned } from "../../../hooks/useCollectionOwned";
import { useTheme } from "../../../hooks/useTheme";
import { isUpcoming, tourTitleColor } from "../../../utils/liveTour";
import CheckToggle from "../../collection/CheckToggle";
import GridThumb from "../../common/GridThumb";

/**
 * LIVE のグリッド表示(plan/85)。1 年分の LIVE を 16:9 の画像で並べる。
 * 押すと、公演が 2 つ以上ならツアーのページ、1 つならその公演のページへ移る(どの LIVE にもページがある)。
 * 画像は LIVE の YouTube 動画、無ければ公式サイトの OGP 画像。どちらも無い・読めない時は、薄い面に題を出す。
 */

// youtube 列は動画 ID(11 文字)とプレイリスト ID が混ざる。画像にできるのは動画だけ
const videoIdOf = (id: string | null | undefined) => (id && id.length === 11 ? id : null);

const pagePathOf = (live: LiveInfo): string | null => {
  const items = live.items ?? [];
  if (items.length >= 2) return `/live/tour/${live.slug}/`;
  if (items.length === 1) return `/live/${items[0].slug}/`;
  return null;
};

const LiveTile: React.FC<{ live: LiveInfo }> = ({ live }) => {
  const t = useDict().live;
  const { theme } = useTheme();
  const { owned: attended, mounted, toggle } = useCollectionOwned("attended");
  // ワンマンは題を公演の色に(リストと同じ。色が地色に溶ける時は公式の青)
  const isOneman = live.type === "oneman";
  const onemanColor = isOneman ? tourTitleColor(live.themeColorPrimary, live.themeColorSecondary, theme) : null;
  const titleClass = isOneman ? (onemanColor ? "" : "text-bx-blue") : "text-bx-ink";
  const titleStyle = onemanColor ? { color: onemanColor } : undefined;
  const items = live.items ?? [];
  const onlyItem = items.length === 1 ? items[0] : null;
  const isPlanned = !!onlyItem && mounted && isUpcoming(onlyItem.date);
  const path = pagePathOf(live);

  const body = (
    <>
      <GridThumb
        shape="wide"
        youtubeId={videoIdOf(live.youtubeVideoId)}
        src={live.siteOgImage}
        fallback={
          <span className={`flex h-full w-full items-center justify-center p-2.5 text-center text-[13px] font-extrabold leading-snug ${titleClass}`} style={titleStyle}>
            <span className="line-clamp-3">{live.title}</span>
          </span>
        }
      />
      <span className="mt-2 block text-[11px] tabular-nums text-bx-ink3">{live.date?.trim().replaceAll("-", "/")}</span>
      <span
        className={`mt-0.5 line-clamp-2 text-sm font-bold leading-snug transition-opacity group-hover:opacity-80 ${titleClass}`}
        style={titleStyle}
      >
        {isOneman && <span className="sr-only">{t.onemanBadge} </span>}
        {live.title}
      </span>
      <span className="mt-0.5 flex min-w-0 gap-1.5 text-[11px] text-bx-ink3">
        <span className="flex-shrink-0">{t.showCount(items.length)}</span>
        {onlyItem?.place && (
          <>
            <span aria-hidden>·</span>
            <span className="truncate">{onlyItem.place}</span>
          </>
        )}
      </span>
    </>
  );

  return (
    // id と data-live-anchor は、詳細ページから戻った時に見ていた位置へ戻す目印(utils/liveListState)
    <li id={`live-${live.slug}`} data-live-anchor className="min-w-0 scroll-mt-24">
      {path ? (
        <LangLink
          to={path}
          className="group block rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-bx-yellow"
        >
          {body}
        </LangLink>
      ) : (
        <div className="group">{body}</div>
      )}
      {onlyItem && (
        <CheckToggle
          checked={mounted && attended.has(onlyItem.liveItemUuid)}
          onToggle={() => toggle(onlyItem.liveItemUuid)}
          label={isPlanned ? t.markPlanned : t.markAttended}
          checkedLabel={isPlanned ? t.planned : t.attended}
          uncheckTitle={isPlanned ? t.unmarkPlanned : t.unmarkAttended}
          itemName={live.title}
          className="mt-1.5"
        />
      )}
    </li>
  );
};

const LiveGrid: React.FC<{ lives: LiveInfo[] }> = ({ lives }) => (
  <ul className="grid grid-cols-2 gap-x-3 gap-y-6 pt-5 sm:grid-cols-3">
    {lives.map((live) => (
      <LiveTile key={live.liveUuid} live={live} />
    ))}
  </ul>
);

export default LiveGrid;
