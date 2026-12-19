// person・credit タブの行を型にする(plan/84)。列の位置はシートの見出しと合わせる。
// 読めない行(UUID が無い、担当が無い、知らない値)は表示しない。推測で埋めない。

import {
  CREDIT_SCOPES,
  Credit,
  CreditLink,
  CreditScope,
  CreditTargetKind,
  PERSON_TYPES,
  Person,
  PersonType,
} from "../../types/credits";

/** person!A2:J。A は行番号の式 */
export const PERSON_COL = {
  range: "person!A2:J",
  name: 1,
  type: 2,
  aliases: 3,
  headline: 4,
  summary: 5,
  links: 6,
  sources: 7,
  uuid: 8,
  slug: 9,
} as const;

/** credit!A2:O。A は行番号の式。対象と人物の名前(C・D)は人が読むための列で、結び付けには UUID(M〜O)を使う */
export const CREDIT_COL = {
  range: "credit!A2:O",
  targetKind: 1,
  targetTitle: 2,
  personName: 3,
  role: 4,
  scope: 5,
  creditedAs: 6,
  itemSongTitle: 7,
  detail: 8,
  spoiler: 9,
  sources: 10,
  uuid: 11,
  personUuid: 12,
  targetUuid: 13,
  itemSongUuid: 14,
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TARGET_KINDS: CreditTargetKind[] = ["song", "live", "live_item"];

const text = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};

const uuidOf = (v: unknown): string | null => {
  const s = text(v)?.toLowerCase() ?? null;
  return s && UUID.test(s) ? s : null;
};

/** 1 行 1 件の「ラベル | URL」。URL は https だけ(http・javascript: などは出さない) */
export const parseLinks = (v: unknown): CreditLink[] => {
  const s = text(v);
  if (!s) return [];
  const links: CreditLink[] = [];
  for (const line of s.split(/\r?\n/)) {
    const m = line.trim().match(/^(.*?)\s*\|\s*(https:\/\/\S+)$/);
    if (!m) continue;
    try {
      const url = new URL(m[2]);
      if (url.protocol !== "https:") continue;
      // 書いてあるとおりの文字列を使う(new URL は確かめるだけ。日本語の入った URL を %xx に変えると、
      // 編集リポジトリの公開確認と食い違う)
      links.push({ label: m[1].trim() || url.hostname, url: m[2] });
    } catch {
      // 読めない URL は出さない
    }
  }
  return links;
};

const lines = (v: unknown): string[] =>
  (text(v) ?? "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

const isTrue = (v: unknown) => /^(true|1|yes)$/i.test(text(v) ?? "");

export const parsePeople = (rows: unknown[][]): Person[] => {
  const seen = new Set<string>();
  const people: Person[] = [];
  for (const row of rows) {
    const uuid = uuidOf(row[PERSON_COL.uuid]);
    const name = text(row[PERSON_COL.name]);
    const slug = text(row[PERSON_COL.slug]);
    const type = text(row[PERSON_COL.type]);
    if (!uuid || !name || !slug || !SLUG.test(slug) || seen.has(uuid)) continue;
    if (!type || !(PERSON_TYPES as readonly string[]).includes(type)) continue;
    seen.add(uuid);
    people.push({
      uuid,
      slug,
      name,
      type: type as PersonType,
      aliases: lines(row[PERSON_COL.aliases]),
      headline: text(row[PERSON_COL.headline]),
      summary: text(row[PERSON_COL.summary]),
      links: parseLinks(row[PERSON_COL.links]),
      sources: parseLinks(row[PERSON_COL.sources]),
    });
  }
  return people;
};

export const parseCredits = (rows: unknown[][]): Credit[] => {
  const seen = new Set<string>();
  const credits: Credit[] = [];
  rows.forEach((row, index) => {
    const uuid = uuidOf(row[CREDIT_COL.uuid]);
    const personUuid = uuidOf(row[CREDIT_COL.personUuid]);
    const targetUuid = uuidOf(row[CREDIT_COL.targetUuid]);
    const targetKind = text(row[CREDIT_COL.targetKind]);
    const role = text(row[CREDIT_COL.role]);
    const scope = text(row[CREDIT_COL.scope]);
    if (!uuid || !personUuid || !targetUuid || !role || seen.has(uuid)) return;
    if (!targetKind || !(TARGET_KINDS as string[]).includes(targetKind)) return;
    if (!scope || !(CREDIT_SCOPES as readonly string[]).includes(scope)) return;
    const itemSongRaw = text(row[CREDIT_COL.itemSongUuid]);
    const itemSongUuid = uuidOf(itemSongRaw);
    // 演目の UUID が書いてあるのに読めない行は、公演全体の担当と取り違えないよう出さない
    if (itemSongRaw && !itemSongUuid) return;
    if (itemSongUuid && targetKind !== "live_item") return;
    const sources = parseLinks(row[CREDIT_COL.sources]);
    // 出典の無い担当は載せない(推測で載せない。承認を通った行には必ずある)
    if (sources.length === 0) return;
    seen.add(uuid);
    credits.push({
      uuid,
      personUuid,
      targetKind: targetKind as CreditTargetKind,
      targetUuid,
      itemSongUuid,
      role,
      scope: scope as CreditScope,
      creditedAs: text(row[CREDIT_COL.creditedAs]),
      detail: text(row[CREDIT_COL.detail]),
      spoiler: isTrue(row[CREDIT_COL.spoiler]),
      sources,
      order: index,
    });
  });
  return credits;
};
