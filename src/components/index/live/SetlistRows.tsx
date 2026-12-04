import React from "react";
import { LangLink, useDict } from "../../../i18n/site/SiteLangContext";
import PlayButton from "../../player/PlayButton";

/**
 * セットリストを、DISCOGRAPHY の収録曲と同じ行で組む(番号 01・曲名・右に映像と「詳細」)。
 * LIVE 一覧の公演と、公演ページの両方で使う。MC などの区切りは番号を振らず小さく挟む。
 */
export type SetlistRow = {
  key: string;
  name: string;
  isSegment: boolean;
  /** 楽曲ページ、無ければ演奏統計 */
  href?: string;
  hrefIsStats?: boolean;
  videoId?: string | null;
};

type Props = {
  rows: SetlistRow[];
  /** 映像の小窓に出す題に添える公演名 */
  showTitle: string;
  onVideoStart?: (row: SetlistRow) => void;
  /** LIVE 一覧の中では点線にする(ライヴ同士の実線の仕切りと見分けるため)。公演ページは実線のまま */
  dashed?: boolean;
};

const SetlistRows: React.FC<Props> = ({ rows, showTitle, onVideoStart, dashed = false }) => {
  const t = useDict().live;
  const line = dashed ? "border-dashed border-bx-line" : "border-bx-line";
  let songIndex = 0;
  return (
    <ol className={`border-t ${line}`}>
      {rows.map((row) => {
        const name = row.name.replace(/<br\s*\/?>/gi, "\n").replace(/\n\n+/g, "\n");
        if (row.isSegment) {
          return (
            <li key={row.key} className={`border-b ${line} py-1.5 pl-9 text-xs italic text-bx-ink3`}>
              {name}
            </li>
          );
        }
        songIndex += 1;
        return (
          <li key={row.key} className={`border-b ${line}`}>
            <div className="flex min-h-[46px] items-center gap-3 py-2.5 text-sm">
              <span className="min-w-[1.5rem] text-xs font-bold tabular-nums text-bx-ink3">
                {String(songIndex).padStart(2, "0")}
              </span>
              <span className="flex-1 font-medium text-bx-ink" style={{ whiteSpace: "pre-line" }}>
                {name}
              </span>
              {row.videoId && (
                <PlayButton
                  videoId={row.videoId}
                  title={`${name.replace(/\n/g, " / ")}(${showTitle})`}
                  label={t.songVideo}
                  onStart={() => onVideoStart?.(row)}
                />
              )}
              {row.href && (
                <LangLink
                  to={row.href}
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 text-xs font-extrabold flex-shrink-0 rounded-full px-2.5 py-1 border border-bx-yellow text-bx-yellow hover:bg-bx-yellow hover:text-bx-bg transition-colors"
                  title={row.hrefIsStats ? t.songStatsTitle : t.songPageTitle}
                >
                  {t.detail}
                </LangLink>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
};

export default SetlistRows;
