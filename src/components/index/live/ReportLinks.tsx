import React, { useState } from "react";
import { GoLinkExternal } from "react-icons/go";
import { LiveReport } from "../../../types/live";
import { trackEvent } from "../../../utils/analytics";

/**
 * LIVE REPORT のリンクを、記事の OGP 画像つきのカードで並べる(plan/81)。
 * 画像は媒体のサーバーから直接読み込み、自サイトには保存しない。写真に入ったクレジットを
 * 隠さないよう、切り取らずに全体を見せる。画像が無い・読めない記事は文字だけのカードにする。
 * LIVE 一覧の公演と、公演ページの両方で使う。
 */
const hostLabel = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

const ReportCard: React.FC<{ report: LiveReport }> = ({ report }) => {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = !!report.ogImage && !imageFailed;
  return (
    <li>
      <a
        href={report.liveReportUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          e.stopPropagation();
          trackEvent("report_click", {
            category: "outbound",
            label: report.liveReportName,
          });
        }}
        className="group flex h-full flex-col overflow-hidden rounded-xl border border-bx-line transition-colors hover:border-bx-ink3"
      >
        {showImage && (
          <span className="flex justify-center bg-bx-surface/5">
            <img
              src={report.ogImage as string}
              width={report.ogImageWidth ?? undefined}
              height={report.ogImageHeight ?? undefined}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="block h-auto max-h-80 w-auto max-w-full"
            />
          </span>
        )}
        <span className="flex flex-1 items-start gap-2 px-3.5 py-3">
          <span className="flex-1">
            <span className="mb-1 block text-[11px] font-bold text-bx-ink2">
              {report.ogSiteName || hostLabel(report.liveReportUrl)}
            </span>
            <span className="block text-sm font-bold leading-relaxed text-bx-ink group-hover:opacity-80">
              {report.liveReportName}
            </span>
          </span>
          <GoLinkExternal className="mt-5 h-3 w-3 flex-shrink-0 text-bx-ink2" aria-hidden="true" />
        </span>
      </a>
    </li>
  );
};

const ReportLinks: React.FC<{ reports: LiveReport[] }> = ({ reports }) => (
  <ul className="grid gap-3 sm:grid-cols-2">
    {reports.map((report) => (
      <ReportCard key={report.liveReportUuid} report={report} />
    ))}
  </ul>
);

export default ReportLinks;
