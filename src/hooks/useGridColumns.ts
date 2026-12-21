import { useEffect, useState } from "react";

/**
 * CSS grid の今の列の数(plan/85)。列の数は画面の幅で変わるので、描かれた grid から読む。
 * 押した升の段のすぐ下に中身を開くために使う。grid が後から描かれても読めるよう、ref は関数で受け取る。
 */
export const useGridColumns = (fallback = 2) => {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [columns, setColumns] = useState(fallback);
  useEffect(() => {
    if (!el) return;
    const read = () => {
      const n = getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length;
      if (n > 0) setColumns(n);
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  return [setEl, columns] as const;
};

/** 開いた升(openIndex)の中身を、何番目の升の後ろに置くか。その段のいちばん右(最後の段は最後の升) */
export const panelAfterIndex = (openIndex: number, columns: number, total: number): number =>
  Math.min(Math.floor(openIndex / columns) * columns + columns - 1, total - 1);
