import React, { useState } from "react";

/**
 * グリッドの升の画像(plan/85)。枠で囲むのは画像だけで、題や日付は画像の下に置く(plan/71)。
 *
 * YouTube の画像は hqdefault(480×360)を使う。16:9 の中身の上下に黒い帯があるので、
 * 16:9 の升はそのまま切ると帯が消え、正方形の升は 4/3 倍にして帯を外す。
 * 既定は YouTube → src の順。preferSrc では src(Spotify のジャケットなど)→ YouTube の順。
 * 読めない画像は次の候補に替え、どれも読めない時は代わりの中身(fallback)を出す。
 * 縦横比は style で指定する(このサイトは Tailwind の aspect-* を切って @tailwindcss/aspect-ratio を使っているため)。
 */
type Props = {
  shape: "square" | "wide";
  youtubeId?: string | null;
  src?: string | null;
  fallback: React.ReactNode;
  /** 開いている升の印(黄=選択) */
  selected?: boolean;
  /** src を YouTube より先に使う */
  preferSrc?: boolean;
};

const GridThumb: React.FC<Props> = ({ shape, youtubeId, src, fallback, selected = false, preferSrc = false }) => {
  const [failedCount, setFailedCount] = useState(0);
  const youtube = youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` : null;
  const candidates = (preferSrc ? [src, youtube] : [youtube, src]).filter((u): u is string => !!u);
  const url = candidates[failedCount] ?? null;
  const isYoutube = url !== null && url === youtube;
  return (
    <span
      className={`relative block overflow-hidden rounded-md bg-bx-surface/5 ${
        selected ? "ring-2 ring-bx-yellow ring-offset-2 ring-offset-bx-bg" : ""
      }`}
      style={{ aspectRatio: shape === "square" ? "1 / 1" : "16 / 9" }}
    >
      {url ? (
        <img
          key={url}
          src={url}
          alt=""
          loading="lazy"
          referrerPolicy={isYoutube ? undefined : "no-referrer"}
          onError={() => setFailedCount((n) => n + 1)}
          className={`h-full w-full object-cover transition-opacity group-hover:opacity-90 ${
            isYoutube && shape === "square" ? "scale-[1.34]" : ""
          }`}
        />
      ) : (
        fallback
      )}
    </span>
  );
};

export default GridThumb;
