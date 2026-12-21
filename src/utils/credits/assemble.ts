// クレジットを、曲・LIVE・人物のページごとのデータに組み立てる(plan/84)。ビルド時に gatsby-node から使う。
//
// - 対象(曲・公演・開催回・演目)が見つからない担当、人物が見つからない担当は出さない。
// - 開催中のツアーのネタバレになる担当(spoiler)は、LIVE のページではセットリストと同じく同意するまで隠す
//   (ページのデータには入る)。人物ページ・ほかの参加作・公開用の JSON には、ツアーが終わるまで入れない。
// - 人物ページの参加作は、ここで担当から逆引きして作る。人物の側に参加作を書かない。

import type { Credit, CreditLink, CreditScope, CreditTargetKind, Person, PersonType } from "../../types/credits";
import { isOngoing, tokyoDate } from "../liveTour";
import { CreditGroup, creditGroup } from "./roles";

export type CreditCatalog = {
  /** 収録行。pagePath は曲ページ(同じ名前の曲は代表のページを共有する) */
  songs: { uuid: string; title: string; workTitle: string | null; date: string | null; pagePath: string | null }[];
  /** pagePath はツアーのページ(公演が 2 つ以上)か、1 公演だけの LIVE の公演ページ */
  lives: {
    uuid: string;
    title: string;
    date: string;
    pagePath: string;
    items: { uuid: string; date: string; label: string; pagePath: string }[];
  }[];
  itemSongs: { uuid: string; liveItemUuid: string; order: number; title: string }[];
};

export type CreditWork = { kind: "song" | "live"; title: string; path: string; date: string | null };

export type CreditEntry = {
  uuid: string;
  personUuid: string;
  name: string;
  /** 別の表記(ローマ字など)。名前の横に小さく出す */
  subName: string | null;
  personType: PersonType;
  /** 人物ページ。ネタバレを除いた参加作が 1 件も無い人は null */
  personPath: string | null;
  personLinks: CreditLink[];
  role: string;
  scope: CreditScope;
  group: CreditGroup;
  creditedAs: string | null;
  detail: string | null;
  spoiler: boolean;
  sources: CreditLink[];
  /** LIVE: 参加した開催回の UUID。null は公演全体(ツアー共通) */
  shows: string[] | null;
  /** LIVE: 特定の演目だけへの参加 */
  itemSong: { order: number; title: string } | null;
  /** 曲: 1 つの曲ページに複数の収録版の担当がある時の、収録作 */
  workTitle: string | null;
  /** 人物のほかの参加作(このページの対象を除く。ネタバレは除く) */
  others: CreditWork[];
  order: number;
};

export type PersonRole = { role: string; scope: CreditScope };

export type PersonPageData = {
  person: Person;
  songs: (CreditWork & { workTitle: string | null; roles: PersonRole[] })[];
  lives: (CreditWork & { shows: string[]; roles: PersonRole[] })[];
};

/** 一覧ページ /people/ の 1 行 */
export type PeopleIndexRow = {
  slug: string;
  name: string;
  aliases: string[];
  type: PersonType;
  songCount: number;
  liveCount: number;
  /** 担当ごとの参加作の数。kind ごとに数え、多い順(同じ数なら新しい参加作の担当が先) */
  roles: { role: string; group: CreditGroup; kind: "song" | "live"; works: number }[];
  /**
   * 担当の見出しごとの参加作の数と、いちばん新しい参加作の日付(YYYY-MM-DD)。一覧で見出しを絞った時の並べ替えに使う。
   * 日付はこれからの公演の日付を使わず、日付の分かる参加作が無ければ null
   */
  groups: { group: CreditGroup; kind: "song" | "live"; works: number; latest: string | null }[];
};

export type AssembledCredits = {
  /** 曲ページのパス → 担当 */
  bySongPage: Map<string, CreditEntry[]>;
  /** LIVE の UUID → ツアーのページに出す担当(公演全体と各開催回) */
  byLive: Map<string, CreditEntry[]>;
  /** 開催回の UUID → 公演ページに出す担当(その回と、公演全体) */
  byLiveItem: Map<string, CreditEntry[]>;
  people: PersonPageData[];
  /** 公開用の JSON(public/static/data/credits.json)に出す担当。ネタバレは除く */
  publicCredits: Credit[];
};

const OTHERS_LIMIT = 6;

export const assembleCredits = (
  people: Person[],
  credits: Credit[],
  catalog: CreditCatalog,
  now: Date = new Date()
): AssembledCredits => {
  const personByUuid = new Map(people.map((p) => [p.uuid, p]));
  const songByUuid = new Map(catalog.songs.map((s) => [s.uuid, s]));
  const liveByUuid = new Map(catalog.lives.map((l) => [l.uuid, l]));
  const itemByUuid = new Map(
    catalog.lives.flatMap((l) => l.items.map((it) => [it.uuid, { ...it, live: l }] as const))
  );
  const itemSongByUuid = new Map(catalog.itemSongs.map((s) => [s.uuid, s]));
  const ongoing = new Map(catalog.lives.map((l) => [l.uuid, isOngoing(l.items.map((it) => it.date), now)]));

  // 同じ slug の人物が 2 人いると URL が決まらないので、どちらも人物ページを作らない
  const slugCount = new Map<string, number>();
  for (const p of people) slugCount.set(p.slug, (slugCount.get(p.slug) ?? 0) + 1);

  type Resolved = {
    credit: Credit;
    person: Person;
    kind: CreditTargetKind;
    /** この担当が載るページ(ほかの参加作の重複を除くため) */
    path: string;
    work: CreditWork;
    liveUuid: string | null;
    shows: string[] | null;
    itemSong: { order: number; title: string } | null;
    workTitle: string | null;
    hidden: boolean;
  };

  const resolved: Resolved[] = [];
  for (const credit of credits) {
    const person = personByUuid.get(credit.personUuid);
    if (!person) continue;
    if (credit.targetKind === "song") {
      const song = songByUuid.get(credit.targetUuid);
      if (!song?.pagePath) continue;
      resolved.push({
        credit,
        person,
        kind: "song",
        path: song.pagePath,
        work: { kind: "song", title: song.title, path: song.pagePath, date: song.date },
        liveUuid: null,
        shows: null,
        itemSong: null,
        workTitle: song.workTitle,
        hidden: false,
      });
    } else if (credit.targetKind === "live") {
      const live = liveByUuid.get(credit.targetUuid);
      if (!live) continue;
      resolved.push({
        credit,
        person,
        kind: "live",
        path: live.pagePath,
        work: { kind: "live", title: live.title, path: live.pagePath, date: live.date },
        liveUuid: live.uuid,
        shows: null,
        itemSong: null,
        workTitle: null,
        hidden: credit.spoiler && !!ongoing.get(live.uuid),
      });
    } else {
      const item = itemByUuid.get(credit.targetUuid);
      if (!item) continue;
      let itemSong: Resolved["itemSong"] = null;
      if (credit.itemSongUuid) {
        const s = itemSongByUuid.get(credit.itemSongUuid);
        // 演目が別の開催回のものなら、取り違えなので出さない
        if (!s || s.liveItemUuid !== item.uuid) continue;
        itemSong = { order: s.order, title: s.title };
      }
      resolved.push({
        credit,
        person,
        kind: "live_item",
        path: item.pagePath,
        work: { kind: "live", title: item.live.title, path: item.live.pagePath, date: item.date },
        liveUuid: item.live.uuid,
        shows: [item.uuid],
        itemSong,
        workTitle: null,
        hidden: credit.spoiler && !!ongoing.get(item.live.uuid),
      });
    }
  }

  // 人物ごとの参加作(ネタバレを除く)。LIVE は公演単位にまとめる
  const visible = resolved.filter((r) => !r.hidden);
  const worksByPerson = new Map<string, CreditWork[]>();
  for (const r of visible) {
    const list = worksByPerson.get(r.person.uuid) ?? [];
    if (!list.some((w) => w.path === r.work.path)) list.push(r.work);
    worksByPerson.set(r.person.uuid, list);
  }
  const personPath = (p: Person) =>
    (worksByPerson.get(p.uuid)?.length ?? 0) > 0 && slugCount.get(p.slug) === 1 ? `/people/${p.slug}/` : null;
  const byDateDesc = (a: CreditWork, b: CreditWork) => (b.date ?? "").localeCompare(a.date ?? "");

  const entryOf = (r: Resolved, excludePaths: string[]): CreditEntry => ({
    uuid: r.credit.uuid,
    personUuid: r.person.uuid,
    name: r.person.name,
    subName: r.person.aliases.find((a) => a !== r.person.name) ?? null,
    personType: r.person.type,
    personPath: personPath(r.person),
    personLinks: r.person.links,
    role: r.credit.role,
    scope: r.credit.scope,
    group: creditGroup(r.kind, r.credit.scope, r.credit.role),
    creditedAs: r.credit.creditedAs && r.credit.creditedAs !== r.person.name ? r.credit.creditedAs : null,
    detail: r.credit.detail,
    spoiler: r.credit.spoiler,
    sources: r.credit.sources,
    shows: r.shows,
    itemSong: r.itemSong,
    workTitle: r.workTitle,
    others: (worksByPerson.get(r.person.uuid) ?? [])
      .filter((w) => !excludePaths.includes(w.path))
      .sort(byDateDesc)
      .slice(0, OTHERS_LIMIT),
    order: r.credit.order,
  });
  const byOrder = (a: CreditEntry, b: CreditEntry) => a.order - b.order;

  // 曲ページ。1 つのページに複数の収録版の担当がある時だけ、収録作を添える
  const bySongPage = new Map<string, CreditEntry[]>();
  const songGroups = new Map<string, Resolved[]>();
  for (const r of resolved.filter((r) => r.kind === "song")) {
    songGroups.set(r.path, [...(songGroups.get(r.path) ?? []), r]);
  }
  for (const [path, rs] of songGroups) {
    const versions = new Set(rs.map((r) => r.credit.targetUuid));
    bySongPage.set(
      path,
      rs
        .map((r) => ({ ...entryOf(r, [path]), workTitle: versions.size > 1 ? r.workTitle : null }))
        .sort(byOrder)
    );
  }

  // LIVE。ツアーのページは公演全体と全開催回、公演ページはその回と公演全体
  const byLive = new Map<string, CreditEntry[]>();
  const byLiveItem = new Map<string, CreditEntry[]>();
  for (const live of catalog.lives) {
    const rs = resolved.filter((r) => r.liveUuid === live.uuid);
    if (rs.length === 0) continue;
    const paths = [live.pagePath, ...live.items.map((it) => it.pagePath)];
    byLive.set(live.uuid, rs.map((r) => entryOf(r, paths)).sort(byOrder));
    for (const item of live.items) {
      const forItem = rs.filter((r) => r.kind === "live" || r.shows?.includes(item.uuid));
      if (forItem.length > 0) byLiveItem.set(item.uuid, forItem.map((r) => entryOf(r, paths)).sort(byOrder));
    }
  }

  // 人物ページ
  const pages: PersonPageData[] = [];
  for (const person of people) {
    if (!personPath(person)) continue;
    const mine = visible.filter((r) => r.person.uuid === person.uuid);
    const songs = new Map<string, PersonPageData["songs"][number]>();
    const lives = new Map<string, PersonPageData["lives"][number]>();
    for (const r of mine) {
      const role = { role: r.credit.role, scope: r.credit.scope };
      if (r.kind === "song") {
        const s = songs.get(r.work.path) ?? { ...r.work, workTitle: r.workTitle, roles: [] };
        if (!s.roles.some((x) => x.role === role.role && x.scope === role.scope)) s.roles.push(role);
        songs.set(r.work.path, s);
      } else {
        const l = lives.get(r.work.path) ?? { ...r.work, shows: [], roles: [] };
        if (!l.roles.some((x) => x.role === role.role && x.scope === role.scope)) l.roles.push(role);
        if (r.kind === "live_item") {
          const item = itemByUuid.get(r.credit.targetUuid);
          if (item && !l.shows.includes(item.label)) l.shows.push(item.label);
          if (item && (l.date ?? "") < item.date) l.date = item.date;
        }
        lives.set(r.work.path, l);
      }
    }
    pages.push({
      person,
      songs: [...songs.values()].sort(byDateDesc),
      lives: [...lives.values()].sort(byDateDesc),
    });
  }

  // 公開用の JSON(編集リポジトリが公開を確かめる)。ページの有無に関わらず、対象・人物・演目が正本にあって、
  // ネタバレで隠す間でない担当は全部載せる(曲ページの無い曲の担当も、承認・書き込みの後に確かめられるように)
  const liveOf = (c: Credit) =>
    c.targetKind === "live" ? c.targetUuid : c.targetKind === "live_item" ? itemByUuid.get(c.targetUuid)?.live.uuid : undefined;
  const publicCredits = credits.filter((c) => {
    if (!personByUuid.has(c.personUuid)) return false;
    const exists =
      c.targetKind === "song" ? songByUuid.has(c.targetUuid) : c.targetKind === "live" ? liveByUuid.has(c.targetUuid) : itemByUuid.has(c.targetUuid);
    if (!exists) return false;
    if (c.itemSongUuid && itemSongByUuid.get(c.itemSongUuid)?.liveItemUuid !== c.targetUuid) return false;
    const live = liveOf(c);
    return !(c.spoiler && live && ongoing.get(live));
  });

  return {
    bySongPage,
    byLive,
    byLiveItem,
    people: pages,
    publicCredits,
  };
};

/** 一覧の行を作る。並びは参加作の多い順、同じ数なら名前順(画面で並べ替えられる) */
export const buildPeopleIndex = (pages: PersonPageData[], now: Date = new Date()): PeopleIndexRow[] => {
  const today = tokyoDate(now);
  // LIVE の日付は「2026-11-29〜2026-12-15」の形もあるので、中の日付のうち今日までのいちばん新しいものを取る
  const latestOf = (date: string | null) =>
    (date?.match(/\d{4}-\d{2}-\d{2}/g) ?? []).filter((d) => d <= today).sort().at(-1) ?? null;
  return pages
    .map(({ person, songs, lives }) => {
      const roles = new Map<string, PeopleIndexRow["roles"][number]>();
      const groups = new Map<string, PeopleIndexRow["groups"][number]>();
      const count = (kind: "song" | "live", work: CreditWork, rs: PersonRole[]) => {
        const date = latestOf(work.date);
        // 同じ参加作で同じ担当・見出しが範囲違いで 2 つあっても 1 作と数える
        const seen = new Set<string>();
        for (const r of rs) {
          const group = creditGroup(kind, r.scope, r.role);
          const roleKey = `${kind}|${group}|${r.role}`;
          if (!seen.has(roleKey)) {
            seen.add(roleKey);
            const row = roles.get(roleKey) ?? { role: r.role, group, kind, works: 0 };
            row.works += 1;
            roles.set(roleKey, row);
          }
          const groupKey = `${kind}|${group}`;
          if (!seen.has(groupKey)) {
            seen.add(groupKey);
            const g = groups.get(groupKey) ?? { group, kind, works: 0, latest: null };
            g.works += 1;
            if (date && (!g.latest || g.latest < date)) g.latest = date;
            groups.set(groupKey, g);
          }
        }
      };
      for (const s of songs) count("song", s, s.roles);
      for (const l of lives) count("live", l, l.roles);
      return {
        slug: person.slug,
        name: person.name,
        aliases: person.aliases,
        type: person.type,
        songCount: songs.length,
        liveCount: lives.length,
        roles: [...roles.values()].sort((a, b) => b.works - a.works),
        groups: [...groups.values()],
      };
    })
    .sort((a, b) => b.songCount + b.liveCount - (a.songCount + a.liveCount) || a.name.localeCompare(b.name, "ja"));
};
