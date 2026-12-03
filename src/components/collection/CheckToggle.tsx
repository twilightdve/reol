import React from "react";
import { checkCircleClass } from "./checkCircle";

/**
 * 所有・参戦・巡礼の記録をつける、文字つきの丸いチェック(コレクション台帳)。
 * 丸だけでは何の印か伝わらないため、文字を添える(2026-12-03 ユーザー指摘)。
 * 付けていない時は押すと何が起きるか(「参戦済みにする」)、付けた時は状態(「参戦済み」)を出す。
 * 文字が状態で変わるので aria-pressed は付けない(読み上げで状態が二重になる)。
 * 一覧の行の中に置くので、押した時の click は親へ伝えない(行が開閉しないように)。
 */
type Props = {
  checked: boolean;
  onToggle: () => void;
  /** 付けていない時の文字(例: 参戦済みにする) */
  label: string;
  /** 付けた時の文字(例: 参戦済み) */
  checkedLabel: string;
  /** 付けた時に触れると出す説明(例: 参戦済みから外す) */
  uncheckTitle: string;
  /** 行から離れた所に置く時、読み上げで何の記録か分かるように前に添える名前 */
  itemName?: string;
  className?: string;
};

const CheckToggle: React.FC<Props> = ({ checked, onToggle, label, checkedLabel, uncheckTitle, itemName, className = "" }) => {
  const text = checked ? checkedLabel : label;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      title={checked ? uncheckTitle : undefined}
      aria-label={itemName ? `${itemName} ${text}` : undefined}
      className={`group/check inline-flex items-center gap-1.5 rounded-full py-0.5 pr-1 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-bx-yellow ${
        checked ? "text-bx-blue" : "text-bx-ink3 hover:text-bx-blue"
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 text-[9px] font-bold transition-colors ${checkCircleClass(checked)} group-hover/check:border-bx-blue`}
      >
        ✓
      </span>
      {text}
    </button>
  );
};

export default CheckToggle;
