import { createContext } from "react";
import { stripLangPrefix } from "./i18nRoutes";

/**
 * LIVE 一覧(/live/)の、開いていた LIVE・セトリ・絞り込み・見ていた位置を覚えておき、
 * 詳細ページから戻った時に元に戻す。
 *
 * - 覚える単位は履歴の 1 件(history.state.key)。ブラウザの「戻る」「進む」と再読み込みで戻る。
 * - 詳細ページ(/live/<…>/)のパンくず・「アーカイブへ」から一覧へ来た時も、最後の状態に戻す。
 * - ヘッダーのメニューなど、ほかのページから来た時は、閉じた状態の先頭から。
 * - #live-… 付きで来た時は、その LIVE を開くほうを優先する(元に戻さない)。
 */

export type LiveListSnapshot = {
  names: string[];
  years: string[];
  types: string[];
  /** 開いている LIVE の slug → 開いている公演の番号 */
  open: Record<string, number[]>;
  /** 画面のいちばん上に見えていた LIVE と、画面の上端からの位置 */
  anchor: { id: string; top: number } | null;
  scrollY: number;
};

const PREFIX = "live-list-state:";
const LATEST = `${PREFIX}latest`;
const INITIAL_KEY = "initial";

let prevPath: string | null = null;

/** gatsby-browser の onPreRouteUpdate から、ひとつ前のページのパスを受け取る */
export const setPrevPath = (path: string | null | undefined) => {
  prevPath = path ?? null;
};

const historyKey = (): string => {
  try {
    const key = (window.history.state as { key?: unknown } | null)?.key;
    return typeof key === "string" && key ? key : INITIAL_KEY;
  } catch {
    return INITIAL_KEY;
  }
};

export const isLiveListPath = (pathname: string) => stripLangPrefix(pathname).path === "/live/";

/** /live/ の下の詳細ページ(公演・ツアー)か */
export const isLiveDetailPath = (pathname: string | null | undefined) => {
  if (!pathname) return false;
  const { path } = stripLangPrefix(pathname);
  return path.startsWith("/live/") && path !== "/live/";
};

const read = (key: string): LiveListSnapshot | null => {
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as LiveListSnapshot) : null;
  } catch {
    return null;
  }
};

// 直接開いた最初の 1 件は history.state が空で、どれも "initial" になる。
// 別の日に同じタブで開き直した時に古い状態が戻らないよう、再読み込み・戻る以外で開いた時は捨てる
if (typeof window !== "undefined") {
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (nav && nav.type === "navigate") window.sessionStorage.removeItem(`${PREFIX}${INITIAL_KEY}`);
  } catch {
    // ignore
  }
}

/** 今の履歴で一覧へ来た時に、戻す状態。戻さない時は null */
export const snapshotForArrival = (hash: string): { storageKey: string; snapshot: LiveListSnapshot | null } => {
  const storageKey = `${PREFIX}${historyKey()}`;
  if (hash && hash !== "#") return { storageKey, snapshot: null };
  const own = read(storageKey);
  if (own) return { storageKey, snapshot: own };
  return { storageKey, snapshot: isLiveDetailPath(prevPath) ? read(LATEST) : null };
};

export const saveSnapshot = (storageKey: string, snapshot: LiveListSnapshot) => {
  try {
    const raw = JSON.stringify(snapshot);
    window.sessionStorage.setItem(storageKey, raw);
    window.sessionStorage.setItem(LATEST, raw);
  } catch {
    // ignore(容量オーバー・プライベートモード)
  }
};

/**
 * 見ていた位置の目印。画面の上端より上で始まる LIVE・公演・年の見出しのうち、いちばん近いもの
 * (先頭より上にいた時は最初の目印)。開いた LIVE の中の公演まで見るので、長いツアーの途中でも戻せる
 */
export const findAnchor = (root: ParentNode): LiveListSnapshot["anchor"] => {
  let best: LiveListSnapshot["anchor"] = null;
  let first: LiveListSnapshot["anchor"] = null;
  for (const el of Array.from(root.querySelectorAll<HTMLElement>("[data-live-anchor]"))) {
    // 閉じた LIVE の中の公演は hidden で大きさが無い(上端が 0 に見える)ので目印にしない
    if (!el.id || el.getClientRects().length === 0) continue;
    const top = el.getBoundingClientRect().top;
    if (!first) first = { id: el.id, top };
    if (top <= 0 && (!best || top > best.top)) best = { id: el.id, top };
  }
  return best ?? first;
};

type LiveListStateContextValue = {
  /** 戻す状態(戻さない時は null)。各 LIVE はマウント後にここから開き直す */
  restored: LiveListSnapshot | null;
  /** 各 LIVE が開閉を知らせる */
  report: (slug: string, sets: number[] | null) => void;
};

export const LiveListStateContext = createContext<LiveListStateContextValue | null>(null);
