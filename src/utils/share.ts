// 共有ボタン(plan/82)の URL・文面・記録。
//
// - 共有する URL は本番の正規の URL(言語つきのパス)。開発中の画面で押しても本番の URL になる。
// - utm などの追跡用の文字は付けない(no-utm の決まり)。
// - 記録は GA4 が勧める `share` イベントにまとめる。label は登録済みの event_label から読めるよう
//   `content_type/method`(一覧の中から押した時は `content_type@list/method`)にする。

import type { SiteLang } from "../i18n/site/langs";
import { localizePath } from "./i18nRoutes";
import { trackEvent } from "./analytics";

export const SITE_ORIGIN = "https://reol.twilightea.com";

/** 日本語側のパス(`#…` を付けてもよい)から、その言語の本番の URL を作る */
export const shareUrlFor = (path: string, lang: SiteLang): string => `${SITE_ORIGIN}${localizePath(path, lang)}`;

/** X の投稿画面。アドレスはここだけで決める */
export const xIntentUrl = (text: string, url: string): string =>
  `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;

export type ShareMethod = "x" | "native" | "copy";

export type ShareContentType =
  | "article"
  | "guide"
  | "tour"
  | "on_this_day"
  | "song"
  | "live"
  | "live_item"
  | "release"
  | "quiz"
  | "heard_card"
  | "sorter"
  | "profile_card";

export const shareLabel = (contentType: ShareContentType, method: ShareMethod, fromList = false): string =>
  `${contentType}${fromList ? "@list" : ""}/${method}`;

export const trackShare = (
  contentType: ShareContentType,
  method: ShareMethod,
  itemId: string,
  fromList = false
): void => {
  trackEvent("share", {
    category: "share",
    label: shareLabel(contentType, method, fromList),
    method,
    content_type: contentType,
    item_id: itemId,
  });
};
