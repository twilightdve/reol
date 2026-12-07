import { useEffect, useState } from "react";
import { isOngoing, spoilerStorageKey } from "../utils/liveTour";

/** LIVE 一覧と同じ同意を使う。別の公演へ移った直後も前のツアーの同意を引き継がない。 */
export const useTourSpoilers = (liveUuid: string, dates: (string | null | undefined)[]) => {
  const [acceptedTour, setAcceptedTour] = useState<string | null>(null);
  useEffect(() => {
    try {
      setAcceptedTour(window.sessionStorage.getItem(spoilerStorageKey(liveUuid)) === "1" ? liveUuid : null);
    } catch {
      setAcceptedTour(null);
    }
  }, [liveUuid]);

  const acceptSpoilers = () => {
    setAcceptedTour(liveUuid);
    try {
      window.sessionStorage.setItem(spoilerStorageKey(liveUuid), "1");
    } catch {
      // ストレージを使えない場合も、このページでは表示する。
    }
  };
  return { hideSpoilers: isOngoing(dates) && acceptedTour !== liveUuid, acceptSpoilers };
};
