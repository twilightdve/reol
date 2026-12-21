import { useCallback, useEffect, useState } from "react";
import { trackFilterChange } from "../utils/analytics";

/**
 * 一覧の「リスト／グリッド」の表示(plan/85)。ページごとにこの端末に覚える。
 *
 * ページの HTML はリストで書き出すので、最初の描画はいつもリスト。覚えた表示はマウントの後に戻す。
 * `#disc-…` などの行へのリンクで来た時は、その行を開いて見せるのが目的なので、その回はリストのまま。
 * 同じページの中でリンクを押した時(# だけが変わる時、LIVE の「直近の開催予定」の live-deep-link)もリストに戻す。
 * どちらも、覚えた表示は変えない。
 */
export type ListLayout = "list" | "grid";
export type ListLayoutPage = "discography" | "live" | "place";

const storageKey = (page: ListLayoutPage) => `reol-list-layout:${page}`;

export const useListLayout = (page: ListLayoutPage, deepLinkPrefix: string) => {
  const [layout, setLayoutState] = useState<ListLayout>("list");

  useEffect(() => {
    if (window.location.hash.replace("#", "").startsWith(deepLinkPrefix)) return;
    try {
      if (window.localStorage.getItem(storageKey(page)) === "grid") setLayoutState("grid");
    } catch {
      // 読めない時はリストのまま
    }
  }, [page, deepLinkPrefix]);

  useEffect(() => {
    const toList = (target: string) => {
      if (target.startsWith(deepLinkPrefix)) setLayoutState("list");
    };
    const onHash = () => toList(window.location.hash.replace("#", ""));
    const onLiveDeepLink = (e: Event) => toList((e as CustomEvent<string>).detail ?? "");
    window.addEventListener("hashchange", onHash);
    window.addEventListener("live-deep-link", onLiveDeepLink);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("live-deep-link", onLiveDeepLink);
    };
  }, [deepLinkPrefix]);

  const setLayout = useCallback(
    (next: ListLayout) => {
      setLayoutState(next);
      try {
        window.localStorage.setItem(storageKey(page), next);
      } catch {
        // 覚えられなくても、今の表示は切り替わる
      }
      trackFilterChange(page, "layout", next);
    },
    [page]
  );

  return [layout, setLayout] as const;
};
