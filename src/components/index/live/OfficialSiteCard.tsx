import React from "react";
import { GoLinkExternal } from "react-icons/go";
import { useDict } from "../../../i18n/site/SiteLangContext";
import { trackEvent } from "../../../utils/analytics";

/**
 * LIVE の公式サイト(シートの siteUrl)へのカード。LIVE 一覧の開いた中・ツアーのページ・公演のページの上の方に置く。
 * 公演の詳しい案内(日程・チケット・グッズ)は公式サイトにあるので、目立つ所に置く(2026-12-09 ユーザー指定)。
 * 枠を付けるのは押すものだから(plan/71)。黄は主な操作の色。
 */
type Props = {
  url: string;
  /** 計測のラベル(LIVE の名前) */
  label: string;
  className?: string;
};

/** カードに出す行き先。www. と末尾の / を外し、長い時は切る */
export const displayUrl = (url: string) => {
  try {
    const u = new URL(url);
    const s = `${u.hostname.replace(/^www\./, "")}${u.pathname === "/" ? "" : u.pathname.replace(/\/$/, "")}`;
    return s.length > 48 ? `${s.slice(0, 47)}…` : s;
  } catch {
    return url;
  }
};

const OfficialSiteCard: React.FC<Props> = ({ url, label, className = "" }) => {
  const t = useDict().tour;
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
      className={`group/official flex items-center justify-between gap-4 rounded-lg border border-bx-yellow px-4 py-3 transition-colors hover:bg-bx-yellow/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-bx-yellow ${className}`}
    >
      <span className="min-w-0">
        <span className="block text-[11px] font-extrabold tracking-[0.14em] text-bx-yellow">OFFICIAL SITE</span>
        <span className="mt-0.5 block text-sm font-bold text-bx-ink">{t.official}</span>
        <span className="mt-0.5 block truncate text-xs text-bx-ink3">{displayUrl(url)}</span>
      </span>
      <GoLinkExternal className="h-4 w-4 flex-shrink-0 text-bx-yellow" aria-hidden />
    </a>
  );
};

export default OfficialSiteCard;
