import React, { useState } from "react";

/**
 * グリッドの升の画像(plan/85)。枠で囲むのは画像だけで、題や日付は画像の下に置く(plan/71)。
 *
 * YouTube の画像は hqdefault(480×360)を使う。16:9 の中身の上下に黒い帯があるので、
 * 16:9 の升はそのまま切ると帯が消え、正方形の升は 4/3 倍にして帯を外す。
 * 読めない画像(公式サイトの OGP など)は、代わりの中身(fallback)を出す。
 * 縦横比は style で指定する(このサイトは Tailwind の aspect-* を切って @tailwindcss/aspect-ratio を使っているため)。
 */
type Props = {
  shape: "square" | "wide";
  youtubeId?: string | null;
  src?: string | null;
  fallback: React.ReactNode;
  /** 開いている升の印(黄=選択) */
  selected?: boolean;
};

const GridThumb: React.FC<Props> = ({ shape, youtubeId, src, fallback, selected = false }) => {
  const [failed, setFailed] = useState(false);
  const url = youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` : src && !failed ? src : null;
  return (
    <span
      className={`relative block overflow-hidden rounded-md bg-bx-surface/5 ${
        selected ? "ring-2 ring-bx-yellow ring-offset-2 ring-offset-bx-bg" : ""
      }`}
      style={{ aspectRatio: shape === "square" ? "1 / 1" : "16 / 9" }}
    >
      {url ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          referrerPolicy={youtubeId ? undefined : "no-referrer"}
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover transition-opacity group-hover:opacity-90 ${
            youtubeId && shape === "square" ? "scale-[1.34]" : ""
          }`}
        />
      ) : (
        fallback
      )}
    </span>
  );
};

export default GridThumb;
