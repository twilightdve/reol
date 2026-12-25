/**
 * リリースノート(/updates/)の、データの追加分の数え方(plan/87)。
 *
 * 本番に出した公開データ(gh-pages の static/data)を日ごとに比べ、前の日までに無かった ID を「追加」と数える。
 * 公開済みのデータだけを読むので、出していない内容は入らない。行の書き直し・移し替え・削除は数えない。
 */
export const UPDATE_KINDS = ["work", "live", "setlist", "report", "post", "person", "credit"] as const;
export type UpdateKind = (typeof UPDATE_KINDS)[number];

export type Snapshot = { live: any[]; discography: any[]; credits: { people: any[]; credits: any[] } | null };

/** 種類ごとの、ID → その行が属するもの(作品・LIVE・人物・曲)のキー */
export type SnapshotIds = Partial<Record<UpdateKind, Map<string, string>>>;

export type DayCounts = Partial<Record<UpdateKind, Record<string, number>>>;
export type Seen = Partial<Record<UpdateKind, Set<string>>>;

export type UpdateItem = { name: string; to: string | null; count: number };
export type UpdateGroup = { kind: UpdateKind; total: number; items: UpdateItem[] };
export type UpdateDay = { date: string; groups: UpdateGroup[] };

export const idsOf = (s: Snapshot): SnapshotIds => {
  const ids = Object.fromEntries(UPDATE_KINDS.map((k) => [k, new Map()])) as Record<UpdateKind, Map<string, string>>;
  const add = (kind: UpdateKind, id: unknown, owner: string) => {
    if (id && !ids[kind].has(String(id))) ids[kind].set(String(id), owner);
  };
  for (const d of s.discography) {
    const owner = `work:${d.discographyUuid}`;
    add("work", d.discographyUuid, owner);
    (d.posts ?? []).forEach((p: any) => add("post", p.discographyPostId, owner));
    (d.reports ?? []).forEach((r: any) => add("report", r.discographyRepoUuid, owner));
  }
  for (const l of s.live) {
    const owner = `live:${l.liveUuid}`;
    add("live", l.liveUuid, owner);
    (l.posts ?? []).forEach((p: any) => add("post", p.livePostId, owner));
    (l.reports ?? []).forEach((r: any) => add("report", r.liveReportUuid, owner));
    for (const i of l.items ?? []) {
      (i.posts ?? []).forEach((p: any) => add("post", p.liveItemPostId, owner));
      if ((i.setList ?? []).length > 0) add("setlist", i.liveItemUuid, owner);
    }
  }
  for (const p of s.credits?.people ?? []) add("person", p.uuid, `person:${p.uuid}`);
  for (const c of s.credits?.credits ?? []) {
    // 開催中のツアーで伏せている担当は、数にも入れない
    if (!c.spoiler) add("credit", c.uuid, `${c.targetKind}:${c.targetUuid}`);
  }
  if (s.credits) return ids;
  // クレジットのファイルが無い版では、人物とクレジットは「0 件」ではなく「まだ無い」
  const { person: _person, credit: _credit, ...rest } = ids;
  return rest;
};

/**
 * その日に初めて出た ID を数え、seen に足す。
 * 初めて出てきた種類は、データの形が増えた日なので、全部を追加とは数えず出発点にする(空で始まった種類は、次の日から数える)。
 */
export const addedOnDay = (seen: Seen, ids: SnapshotIds): DayCounts => {
  const day: DayCounts = {};
  for (const kind of UPDATE_KINDS) {
    const rows = ids[kind];
    if (!rows) continue;
    const known = seen[kind];
    if (!known) {
      seen[kind] = new Set(rows.keys());
      continue;
    }
    rows.forEach((owner, id) => {
      if (known.has(id)) return;
      known.add(id);
      const counts = (day[kind] ??= {});
      counts[owner] = (counts[owner] ?? 0) + 1;
    });
  }
  return day;
};

/** 名前とリンクは、いつも今のデータから引く(後で名前や URL が変わっても切れないように)。今は無いものは落とす */
export const resolveDays = (days: Record<string, DayCounts>, now: Snapshot): UpdateDay[] => {
  const owners = new Map<string, { name: string; to: string | null }>();
  for (const d of now.discography) {
    const to = `/discography/#disc-${d.slug}`;
    owners.set(`work:${d.discographyUuid}`, { name: d.title, to });
    for (const s of d.songs ?? []) owners.set(`song:${s.songUuid}`, { name: s.songName, to });
  }
  for (const l of now.live) {
    const items = l.items ?? [];
    const to = items.length >= 2 ? `/live/tour/${l.slug}/` : items[0]?.slug ? `/live/${items[0].slug}/` : null;
    owners.set(`live:${l.liveUuid}`, { name: l.title, to });
    for (const i of items) owners.set(`live_item:${i.liveItemUuid}`, { name: l.title, to });
  }
  const credited = new Set((now.credits?.credits ?? []).map((c) => c.personUuid));
  for (const p of now.credits?.people ?? []) {
    owners.set(`person:${p.uuid}`, { name: p.name, to: credited.has(p.uuid) ? `/people/${p.slug}/` : null });
  }
  return Object.keys(days)
    .sort()
    .reverse()
    .map((date) => ({
      date,
      groups: UPDATE_KINDS.flatMap((kind) => {
        // 同じ LIVE の公演どうしなど、同じ名前・同じ行き先は 1 つにまとめる
        const items = new Map<string, UpdateItem>();
        for (const [owner, count] of Object.entries(days[date][kind] ?? {})) {
          const found = owners.get(owner);
          if (!found) continue;
          const key = `${found.name}|${found.to}`;
          const item = items.get(key) ?? { ...found, count: 0 };
          item.count += count;
          items.set(key, item);
        }
        const list = Array.from(items.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ja"));
        return list.length ? [{ kind, total: list.reduce((n, i) => n + i.count, 0), items: list }] : [];
      }),
    }))
    .filter((d) => d.groups.length > 0);
};
