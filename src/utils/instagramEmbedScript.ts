/**
 * Instagram の公式埋め込みのスクリプト(embed.js)を、ページの中で 1 回だけ読み込む(plan/86)。
 * 読者が「投稿を表示」を押した時にだけ呼ぶ。最初の表示では Instagram へ通信しない。
 * 読み込みに失敗した時は次の操作でやり直せるよう、控えを捨てる。
 */
declare global {
  interface Window {
    instgrm?: { Embeds?: { process: () => void } };
  }
}

export const INSTAGRAM_EMBED_SCRIPT = "https://www.instagram.com/embed.js";

let pending: Promise<void> | null = null;

export const loadInstagramEmbedScript = (): Promise<void> => {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.instgrm?.Embeds) return Promise.resolve();
  if (pending) return pending;
  pending = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = INSTAGRAM_EMBED_SCRIPT;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      pending = null;
      script.remove();
      reject(new Error("instagram embed.js failed"));
    };
    document.body.appendChild(script);
  });
  return pending;
};

/** 試験用: 控えを捨てる */
export const resetInstagramEmbedScriptForTest = () => {
  pending = null;
};
