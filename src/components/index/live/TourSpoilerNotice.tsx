import React from "react";
import { useDict } from "../../../i18n/site/SiteLangContext";

const TourSpoilerNotice = ({ onAccept }: { onAccept: () => void }) => {
  const tLive = useDict().live;
  return (
    <div className="border-y border-bx-line py-5">
      <p className="text-sm font-bold text-bx-ink">{tLive.spoilerNoticeTitle}</p>
      <p className="mt-2 text-xs leading-relaxed text-bx-ink2">
        {tLive.spoilerNotice1}
        <br />
        {tLive.spoilerNotice2}
        <br />
        {tLive.spoilerNotice3}
      </p>
      <button
        type="button"
        onClick={onAccept}
        className="mt-4 rounded-full border border-bx-yellow px-4 py-2 text-xs font-bold text-bx-yellow transition-colors hover:bg-bx-yellow hover:text-bx-bg"
      >
        {tLive.showSpoiler}
      </button>
    </div>
  );
};

export default TourSpoilerNotice;
