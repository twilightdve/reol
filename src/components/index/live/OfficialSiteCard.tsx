import React, { useState } from "react";
import { GoLinkExternal } from "react-icons/go";
import { useDict } from "../../../i18n/site/SiteLangContext";
import { trackEvent } from "../../../utils/analytics";

/**
 * LIVE の公式サイト(シートの siteUrl)へのカード。LIVE 一覧の開いた中・ツアーのページ・公演のページの上の方に置く。
 * 公演の詳しい案内(日程・チケット・グッズ)は公式サイトにあるので、目立つ所に置く(2026-12-09 ユーザー指定)。
 * 枠を付けるのは押すものだから(plan/71)。黄は主な操作の色。
 * 公式サイトに OGP 画像があれば上に出し、無い・読めない時は文字だけにする(2026-12-09 ユーザー指定)。
 * 画像は LIVE REPORT のカード(ReportLinks)と同じく、リンク先のサーバーから直接読み込み、切り取らない。
 */
type Props = {
  url: string;
  /** 計測のラベル(LIVE の名前) */
  label: string;
  /** 公式サイトの OGP 画像(gatsby-node でビルド時に読む) */
  image?: string | null;
  imageWidth?: number | null;
  imageHeight?: number | null;
  className?: string;
};

/** カードに出す行き先。www. と末尾の / を外し、長い時は切る */
export const displayUrl = (url: string) => {
  try {
    const u = new URL(url);
    const s = `${u.hostname.replace(/^www\./, "")}${
      u.pathname === "/" ? "" : u.pathname.replace(/\/$/, "")
    }`;
    return s.length > 48 ? `${s.slice(0, 47)}…` : s;
  } catch {
    return url;
  }
};

const OfficialSiteCard: React.FC<Props> = ({
  url,
  label,
  image,
  imageWidth,
  imageHeight,
  className = "",
}) => {
  const t = useDict().tour;
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = !!image && !imageFailed;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => {
        // LIVE 一覧の行の中に置くので、押しても行は開閉させない
        e.stopPropagation();
        trackEvent("live_official_click", { category: "outbound", label });
      }}
      className={`group/official block overflow-hidden rounded-lg border border-bx-yellow transition-colors hover:bg-bx-yellow/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-bx-yellow ${className}`}
    >
      {showImage && (
        <span className="flex justify-center border-b border-bx-yellow/40 bg-bx-surface/5">
          <img
            src={image as string}
            width={imageWidth ?? undefined}
            height={imageHeight ?? undefined}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="block h-auto max-h-64 w-auto max-w-full"
          />
        </span>
      )}
      <span className="flex items-center justify-between gap-4 px-4 py-3">
        <span className="min-w-0">
          <span className="block text-[11px] font-extrabold tracking-[0.14em] text-bx-yellow">
            OFFICIAL SITE
          </span>
          <span className="mt-0.5 block text-sm font-bold text-bx-ink">
            {t.official}
          </span>
          <span className="mt-0.5 block truncate text-xs text-bx-ink3">
            {displayUrl(url)}
          </span>
        </span>
        <GoLinkExternal
          className="h-4 w-4 flex-shrink-0 text-bx-yellow"
          aria-hidden
        />
      </span>
    </a>
  );
};

export default OfficialSiteCard;
