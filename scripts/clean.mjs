// gatsby clean の代わり(plan/47 の 2b)。消すものは gatsby clean と同じ。
// gatsby clean は fs.rm を1回だけ呼ぶので、消している間に別のプロセス(Finder など)が .DS_Store を書くと
// ENOTEMPTY で止まり、その時間の自動デプロイが失敗していた。ここでは同じ種類の失敗なら少し待って、全体を消し直す。
//   node scripts/clean.mjs
import fs from "node:fs";
import path from "node:path";

const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
// gatsby-cli の commands/clean.js と同じ(babel-loader・terser の置き場は find-cache-dir と同じ node_modules/.cache/<name>)
const DIRS = [".cache", "public", "node_modules/.cache/babel-loader", "node_modules/.cache/terser-webpack-plugin"];
const RETRYABLE = new Set(["ENOTEMPTY", "EBUSY", "EPERM"]);
const ATTEMPTS = 10;
const DELAY_MS = 500;

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

const remove = (dir) => {
  for (let attempt = 1; ; attempt++) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
      return attempt;
    } catch (err) {
      if (!RETRYABLE.has(err.code) || attempt >= ATTEMPTS) throw err;
      console.log(`[clean] ${path.relative(repo, err.path || dir)}: ${err.code}。${DELAY_MS * attempt}ms 後に消し直します(${attempt}/${ATTEMPTS})`);
      sleep(DELAY_MS * attempt);
    }
  }
};

console.log(`[clean] Deleting ${DIRS.join(", ")}`);
for (const dir of DIRS) remove(path.join(repo, dir));
console.log("[clean] Successfully deleted directories");
