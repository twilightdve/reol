import React, { useContext, useState, useCallback } from "react";
import { Tweet } from "react-twitter-widgets";
import { Spinner } from "flowbite-react";
import UtilityService from "../../services/UtilityService";
import LazyComponent from "./LazyComponent";
import { PostHeightContext } from "./PostStrip";
import { useTheme } from "../../hooks/useTheme";

/**
 * 関連ポストの X の 1 件。読み込みまでスケルトンを出し、画面に近づいてから埋め込みを読む。
 * 一覧(X と Instagram の混在・媒体の絞り込み・もっと見る)は RelatedPosts(plan/86)。
 */
interface XPostProps {
  parentId: string;
  id: string;
  /** 「公演2日前 · 本人」のような説明。無ければ出さない */
  label: string | null;
}

export const XPost: React.FC<XPostProps> = ({ parentId, id, label }) => {
  const { theme } = useTheme();
  const [loaded, setLoaded] = useState(false);
  // 横に並べた時は、読み込み中の枠を 1 件目の高さに合わせる
  const height = useContext(PostHeightContext);
  const fit = !loaded && height !== null;

  const handleTweetLoad = useCallback(() => setLoaded(true), []);

  const handlePostClick = useCallback(() => {
    UtilityService.gtag({
      category: "click",
      action: "post",
      label: id,
    });
  }, [id]);

  return (
    <div key={`post-area-${parentId}-${id}`} className={fit ? "relative flex flex-col" : "h-full"} style={fit ? { height } : undefined}>
      {label && (
        <p className="mb-1 text-[11px] font-bold text-bx-ink3">▸ {label}</p>
      )}
      <div
        key={`pre-post-${parentId}-${id}`}
        className={
          loaded
            ? "hidden"
            : `relative border border-bx-line rounded-lg p-5 bg-bx-surface/5 overflow-hidden ${fit ? "flex-1" : "mb-3"}`
        }
      >
        {/* スケルトン */}
        <div className="animate-pulse space-y-3">
          <div className="flex items-center space-x-3">
            <div className="rounded-full bg-bx-surface/10 h-12 w-12"></div>
            <div className="flex-1 space-y-2">
              <div className="h-3 bg-bx-surface/10 rounded w-1/4"></div>
              <div className="h-3 bg-bx-surface/10 rounded w-1/3"></div>
            </div>
          </div>
          <div className="space-y-2">
            <div className="h-3 bg-bx-surface/10 rounded"></div>
            <div className="h-3 bg-bx-surface/10 rounded w-5/6"></div>
            <div className="h-3 bg-bx-surface/10 rounded w-4/6"></div>
          </div>
        </div>
        {/* ローディングスピナー。枠が画面より高い時も見えるよう、高さを合わせている間は上に置く */}
        <div className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 ${fit ? "top-24" : "top-1/2"}`}>
          <Spinner aria-label="post" color="info" size="xl" />
        </div>
      </div>
      <article
        // 高さを合わせている間は、読み込み中の埋め込みで枠が伸びないよう、枠の上端に重ねて隠す。
        // 読み込みはここが画面に入った時に始まるので、枠が画面より高くても始まるよう、下ではなく上に置く
        className={fit ? "pointer-events-none absolute inset-x-0 top-0 h-10 overflow-hidden opacity-0" : ""}
        key={`post-${parentId}-${id}`}
        onClick={handlePostClick}
      >
        <LazyComponent>
          <Tweet
            tweetId={id}
            options={{ theme }}
            onLoad={handleTweetLoad}
          />
        </LazyComponent>
      </article>
    </div>
  );
};
