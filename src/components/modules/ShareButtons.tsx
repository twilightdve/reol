import React, { useEffect, useRef, useState } from "react";
import { useDict } from "../../i18n/site/SiteLangContext";
import { ShareContentType, trackShare, xIntentUrl } from "../../utils/share";

/**
 * 共有ボタン(plan/82)。どのページでも同じ見た目・同じ動きにする。
 * - X に投稿: X の投稿画面へのリンク(押されるまで X には何も送らない)
 * - 共有: 端末の共有シート(navigator.share)。使えるブラウザでだけ出す
 * - リンクをコピー: URL をコピー。できない時は URL を選べる形で見せる
 * 共有はそのページの主な操作ではないので黄は使わず、無彩色にする(触れた時も青にしない)。
 * 形は文字だけ(2026-12-02 ユーザー選択。アイコンつきは一覧の狭い所で折り返すため)。
 * 一覧の行の中に置いても行が開閉しないよう、押した時の click は親へ伝えない。
 */
type Props = {
  /** 本番の URL(shareUrlFor で作る) */
  url: string;
  /** 投稿の文面(題 + サイト名) */
  text: string;
  contentType: ShareContentType;
  itemId: string;
  /** 一覧の中から押した時は true(記録の label を分ける) */
  fromList?: boolean;
  className?: string;
};

const buttonClass =
  "inline-flex items-center rounded-full border border-bx-line px-3 py-1.5 text-[12px] font-extrabold text-bx-ink3 transition-colors hover:border-bx-ink3 hover:text-bx-ink";

const ShareButtons: React.FC<Props> = ({ url, text, contentType, itemId, fromList = false, className = "" }) => {
  const t = useDict().share;
  // 静的 HTML には navigator が無いので、表示した後に調べる
  const [canNative, setCanNative] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const urlInput = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    setCanNative(typeof navigator !== "undefined" && typeof navigator.share === "function");
    return () => clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (copyFailed) urlInput.current?.select();
  }, [copyFailed]);

  const onNative = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.share({ text, url });
      trackShare(contentType, "native", itemId, fromList);
    } catch {
      // 共有シートを閉じた時(AbortError)も、送れなかった時も、何も出さない
    }
  };

  const onCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    trackShare(contentType, "copy", itemId, fromList);
    try {
      await navigator.clipboard.writeText(url);
      setCopyFailed(false);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyFailed(true);
    }
  };

  return (
    <div className={className} onClick={(e) => e.stopPropagation()}>
      <div role="group" aria-label={t.groupLabel} className="flex flex-wrap items-center gap-2">
        <a
          href={xIntentUrl(text, url)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.stopPropagation();
            trackShare(contentType, "x", itemId, fromList);
          }}
          className={buttonClass}
          title={t.xTitle}
        >
          {t.x}
        </a>
        <button type="button" onClick={onCopy} className={buttonClass}>
          {copied ? t.copied : t.copy}
        </button>
        {canNative && (
          <button type="button" onClick={onNative} className={buttonClass} title={t.nativeTitle}>
            {t.native}
          </button>
        )}
        <span className="sr-only" aria-live="polite">
          {copied ? t.copied : ""}
        </span>
      </div>
      {copyFailed && (
        <div className="mt-2">
          <p className="text-[12px] text-bx-ink2">{t.copyFailed}</p>
          <input
            ref={urlInput}
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-1 w-full rounded border border-bx-line bg-transparent px-2 py-1 text-[12px] text-bx-ink"
            aria-label={t.copy}
          />
        </div>
      )}
    </div>
  );
};

export default ShareButtons;
