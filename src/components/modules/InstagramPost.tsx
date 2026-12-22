import React, { useContext, useEffect, useCallback, useId, useRef, useState } from "react";
import { useDict } from "../../i18n/site/SiteLangContext";
import { instagramEmbeddable, type InstagramRelatedPost } from "../../utils/relatedPost";
import { loadInstagramEmbedScript } from "../../utils/instagramEmbedScript";
import UtilityService from "../../services/UtilityService";
import LazyComponent from "./LazyComponent";
import { PostHeightContext } from "./PostStrip";

/**
 * 関連ポストの Instagram の 1 件(plan/86)。
 *
 * 投稿者・日付・リンクの行の下に、公式の埋め込みを出す(登録の mode が link でも出す)。写真・本文・サムネイルは自前で出さない。
 * 各ページの関連ポスト(autoOpen)は、X と同じく枠が画面に入った時に埋め込みを読み込む。LIVE・作品の一覧では
 * 行を展開した時に関連ポストが出るので、展開した時が読み込む時になる(展開した=見るつもりがある。2026-12-21 運営者の決定)。
 * 関連ポストの一覧(/posts/)は X と同じく、押した時だけ読み込む。
 * 原投稿へのリンクは、埋め込みの外にいつも残す(読み込めない・ログインを求められる時も開ける)。
 */

/** 公式の埋め込みが収まる最小の幅(これより狭い時はリンクで見てもらう) */
const MIN_EMBED_WIDTH = 326;
/** 読み込みを待つ上限 */
const EMBED_TIMEOUT_MS = 10000;

type EmbedStatus = "loading" | "ready" | "error" | "narrow";

const InstagramEmbed: React.FC<{ id: string; url: string; onSettled?: () => void }> = ({ id, url, onSettled }) => {
  const dict = useDict();
  const t = dict.common.instagram;
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<EmbedStatus>("loading");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (host.clientWidth > 0 && host.clientWidth < MIN_EMBED_WIDTH) {
      setStatus("narrow");
      return;
    }
    let cancelled = false;
    setStatus("loading");
    // 公式の埋め込みコードの形(blockquote.instagram-media)を DOM で組む。外の HTML は入れない
    const quote = document.createElement("blockquote");
    quote.className = "instagram-media";
    quote.setAttribute("data-instgrm-permalink", url);
    quote.setAttribute("data-instgrm-version", "14");
    quote.style.margin = "0";
    quote.style.width = "100%";
    quote.style.maxWidth = "540px";
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = url;
    quote.appendChild(link);
    host.appendChild(quote);

    const finish = (next: EmbedStatus) => {
      if (cancelled) return;
      window.clearTimeout(timer);
      observer.disconnect();
      setStatus((prev) => (prev === "loading" ? next : prev));
    };
    // iframe ができたら待ちの表示を消す(中身が見られたかまでは決めつけない。リンクは残す)
    const observer = new MutationObserver(() => {
      if (host.querySelector("iframe")) finish("ready");
    });
    observer.observe(host, { childList: true, subtree: true });
    const timer = window.setTimeout(() => finish("error"), EMBED_TIMEOUT_MS);

    loadInstagramEmbedScript()
      .then(() => {
        if (!cancelled) window.instgrm?.Embeds?.process();
      })
      .catch(() => finish("error"));

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      observer.disconnect();
      // 閉じた投稿は、embed.js が次に探す対象に残さない
      host.replaceChildren();
    };
  }, [url]);

  // 待ちが終わった(出た・読めなかった・幅が足りない)ことを、枠の側へ伝える
  useEffect(() => {
    if (status !== "loading") onSettled?.();
  }, [status, onSettled]);

  return (
    <div id={id} className="mt-2">
      {status === "loading" && (
        <p role="status" className="mb-2 text-[12px] text-bx-ink3">
          {t.loading}
        </p>
      )}
      {(status === "error" || status === "narrow") && (
        <p role="alert" className="mb-2 text-[12px] text-bx-ink2">
          {status === "error" ? t.error : t.narrow}
        </p>
      )}
      <div ref={hostRef} className={status === "narrow" ? "hidden" : "max-w-[540px]"} />
    </div>
  );
};

type Props = {
  post: InstagramRelatedPost;
  /** 投稿日・本人などの説明(X の行と同じ作り)。無ければ出さない */
  label: string | null;
  /** 開閉の状態を、表示元ごとに分けるためのキー */
  stateKey: string;
  /** 罫線と上下の余白を付けない(/posts/ の 1 件の中に置く時) */
  bare?: boolean;
  /** 埋め込みを開いた状態で始める(枠が画面に入った時に読み込む) */
  autoOpen?: boolean;
};

const InstagramPost: React.FC<Props> = ({ post, label, stateKey, bare = false, autoOpen = false }) => {
  const dict = useDict();
  const t = dict.common.instagram;
  const [open, setOpen] = useState(autoOpen);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelId = `ig-${useId().replace(/:/g, "")}`;
  const embeddable = instagramEmbeddable(post);

  // 横に並べた時は、読み込み中の枠を 1 件目の高さに合わせる
  const height = useContext(PostHeightContext);
  const [settled, setSettled] = useState(false);
  const handleSettled = useCallback(() => setSettled(true), []);
  const fit = autoOpen && open && !settled && height !== null;

  const toggle = () => {
    setSettled(false);
    setOpen((v) => !v);
    if (!open) {
      UtilityService.gtag({ category: "click", action: "post", label: post.id });
    }
  };
  // 閉じた後は、開閉のボタンにフォーカスを戻す
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) toggleRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  return (
    // LIVE・作品の一覧では行全体を押すと開閉するので、この中の操作は行に伝えない
    <div
      className={`${bare ? "" : "border-b border-bx-line py-3"} ${fit ? "flex flex-col" : ""}`}
      style={fit ? { minHeight: height } : undefined}
      data-post-key={stateKey}
      onClick={(e) => e.stopPropagation()}
    >
      {label && <p className="mb-1 text-[11px] font-bold text-bx-ink3">▸ {label}</p>}
      <p className="text-sm text-bx-ink">
        <span className="mr-2 text-[11px] font-extrabold tracking-[0.12em] text-bx-ink3">{t.label}</span>
        <span className="font-bold">@{post.handle}</span>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        {embeddable && (
          <button
            ref={toggleRef}
            type="button"
            onClick={toggle}
            aria-expanded={open}
            aria-controls={open ? panelId : undefined}
            className="rounded-full border border-bx-line px-3 py-1 text-[12px] font-bold text-bx-ink transition-colors hover:border-bx-ink3 focus:outline-none focus-visible:ring-2 focus-visible:ring-bx-yellow"
          >
            {open ? t.close : t.show}
          </button>
        )}
        <a
          href={post.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[12px] font-bold text-bx-ink underline underline-offset-4 hover:text-bx-blueLight"
        >
          {t.open} ↗
        </a>
      </div>
      {embeddable &&
        open &&
        (autoOpen ? (
          <div className={fit ? "mt-2 flex-1 rounded-lg bg-bx-surface/5 py-3" : ""}>
            <LazyComponent>
              <InstagramEmbed id={panelId} url={post.url} onSettled={handleSettled} />
            </LazyComponent>
          </div>
        ) : (
          <InstagramEmbed id={panelId} url={post.url} />
        ))}
    </div>
  );
};

export default InstagramPost;
