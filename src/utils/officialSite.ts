/**
 * Reol 公式サイト(reol.jp)の URL かどうか。
 * 公式サイトの記事は開催・発売の案内なので、媒体のレポートやインタビューとは別の「公式情報」の欄に出す。
 */
export const isOfficialSiteUrl = (url: string): boolean => {
  try {
    const host = new URL(url).hostname;
    return host === "reol.jp" || host.endsWith(".reol.jp");
  } catch {
    return false;
  }
};

/** 公式サイトの分と、それ以外(媒体のレポート・インタビュー)に分ける。並び順は保つ */
export const splitOfficial = <T>(items: readonly T[], urlOf: (item: T) => string): { official: T[]; others: T[] } => {
  const official: T[] = [];
  const others: T[] = [];
  for (const item of items) (isOfficialSiteUrl(urlOf(item)) ? official : others).push(item);
  return { official, others };
};
