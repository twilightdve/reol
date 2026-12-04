import React from "react";
import { GoLinkExternal } from "react-icons/go";
import { trackEvent } from "../../../utils/analytics";

/**
 * 作品のインタビュー・公式情報のリンクを、点つきの文字の並びで出す。
 * DISCOGRAPHY 一覧と楽曲ページの両方で使う。
 */
type Report = {
  discographyRepoUuid: string;
  discographyReportName: string;
  discographyReportUrl: string;
};

const ReportList: React.FC<{ reports: Report[] }> = ({ reports }) => (
  <ul className="list-disc pl-5 text-xs space-y-1">
    {reports.map((report) => (
      <li key={report.discographyRepoUuid} className="leading-relaxed">
        <a
          href={report.discographyReportUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.stopPropagation();
            trackEvent("report_click", {
              category: "outbound",
              label: report.discographyReportName,
            });
          }}
          className="hover:opacity-80 transition-opacity inline-flex items-center gap-1 text-bx-ink"
        >
          {report.discographyReportName}
          <GoLinkExternal className="w-3 h-3" />
        </a>
      </li>
    ))}
  </ul>
);

export default ReportList;
