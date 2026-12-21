import React from "react";
import { TbLayoutGrid, TbList } from "react-icons/tb";
import { useDict } from "../../i18n/site/SiteLangContext";
import type { ListLayout } from "../../hooks/useListLayout";

/**
 * 一覧の「リスト／グリッド」の切り替え(plan/85)。
 * PLACE の「種類別／都道府県別」と同じ無彩色の組にする(黄は絞り込みの選択に使っているため)。
 * スマホは絵だけにして、名前は読み上げ用に残す。
 */
const LayoutToggle: React.FC<{ value: ListLayout; onChange: (v: ListLayout) => void; className?: string }> = ({
  value,
  onChange,
  className = "",
}) => {
  const t = useDict().common.layout;
  const options: { key: ListLayout; label: string; icon: React.ReactNode }[] = [
    { key: "list", label: t.list, icon: <TbList aria-hidden="true" /> },
    { key: "grid", label: t.grid, icon: <TbLayoutGrid aria-hidden="true" /> },
  ];
  return (
    <div
      role="radiogroup"
      aria-label={t.aria}
      className={`inline-flex flex-shrink-0 rounded-lg border border-bx-line bg-bx-bg/40 p-1 ${className}`}
    >
      {options.map(({ key, label, icon }) => {
        const active = value === key;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(key)}
            className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded px-2.5 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-bx-yellow ${
              active ? "bg-bx-surface/10 text-bx-ink" : "text-bx-ink3 hover:text-bx-ink"
            }`}
          >
            <span className="text-sm">{icon}</span>
            <span className="sr-only sm:not-sr-only">{label}</span>
          </button>
        );
      })}
    </div>
  );
};

export default LayoutToggle;
