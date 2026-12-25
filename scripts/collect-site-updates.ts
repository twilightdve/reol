/**
 * リリースノート(/updates/)のデータを作る(plan/87)。デプロイの前に predeploy から動く。
 *
 * gh-pages の、日本時間の各日の最後の版どうしを比べ、増えたものを .updates-local/updates.json に書く。
 * 終わった日の結果は .updates-local/state.json に残し、次からは続きだけを読む(消せば最初から作り直す)。
 * ここで失敗してもデプロイは止めない。ページは前回のファイルか、手書きの分だけで作られる。
 */
import { execFileSync } from "child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { addedOnDay, idsOf, resolveDays, UPDATE_KINDS, type DayCounts, type Seen, type Snapshot } from "../src/utils/siteUpdates";

const DIR = ".updates-local";
const STATE_FILE = `${DIR}/state.json`;
const OUT_FILE = `${DIR}/updates.json`;
/** この日から載せる。前の日の最後の版を出発点にする */
const START = "2026-10-01";
const REF = "origin/gh-pages";

type State = { start: string; through: string; seen: Record<string, string[]>; days: Record<string, DayCounts> };

const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 512 * 1024 * 1024, timeout: 120_000, stdio: ["ignore", "pipe", "ignore"] });

const readJson = (sha: string, name: string) => JSON.parse(git("show", `${sha}:static/data/${name}.json`));

const snapshotAt = (sha: string): Snapshot => ({
  live: readJson(sha, "live"),
  discography: readJson(sha, "discography"),
  // クレジットは途中から増えたデータなので、無い版がある
  credits: git("ls-tree", "--name-only", sha, "static/data/credits.json").trim() ? readJson(sha, "credits") : null,
});

const main = () => {
  try {
    git("fetch", "-q", "origin", "gh-pages");
  } catch {
    console.warn("[updates] gh-pages を取り直せなかったので、手元にある版までで作ります");
  }
  const lastOfDay = new Map<string, string>();
  for (const line of git("log", "--reverse", "--format=%H %ct", REF).trim().split("\n")) {
    const [sha, time] = line.split(" ");
    lastOfDay.set(new Date((Number(time) + 9 * 3600) * 1000).toISOString().slice(0, 10), sha);
  }
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const dates = Array.from(lastOfDay.keys()).sort();

  const saved: State | null = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf8")) : null;
  const usable = saved && saved.start === START ? saved : null;
  const seen: Seen = {};
  const days: Record<string, DayCounts> = usable?.days ?? {};
  let through = usable?.through ?? "";
  if (usable) {
    for (const kind of UPDATE_KINDS) if (usable.seen[kind]) seen[kind] = new Set(usable.seen[kind]);
  } else {
    through = dates.filter((d) => d < START).pop() ?? "";
    if (through) addedOnDay(seen, idsOf(snapshotAt(lastOfDay.get(through)!)));
  }

  mkdirSync(DIR, { recursive: true });
  const save = () => {
    const ids = Object.fromEntries(UPDATE_KINDS.flatMap((k) => (seen[k] ? [[k, Array.from(seen[k]!)]] : [])));
    writeFileSync(STATE_FILE, JSON.stringify({ start: START, through, seen: ids, days } satisfies State));
  };
  for (const date of dates.filter((d) => d > through && d < today)) {
    days[date] = addedOnDay(seen, idsOf(snapshotAt(lastOfDay.get(date)!)));
    through = date;
  }
  save();

  // 今日の分は、この後のデプロイでまだ増えるので、控えには残さない
  const latest = snapshotAt(lastOfDay.get(dates[dates.length - 1])!);
  const all = { ...days };
  if (lastOfDay.has(today)) all[today] = addedOnDay(seen, idsOf(latest));
  const result = resolveDays(all, latest);
  writeFileSync(OUT_FILE, JSON.stringify({ days: result }));
  console.log(`[updates] ${result.length} 日分を書きました(${result[0]?.date ?? "なし"} まで)`);
};

try {
  main();
} catch (e) {
  console.warn(`[updates] 作れなかったので、前回の分を使います: ${(e as Error).message.split("\n")[0]}`);
}
