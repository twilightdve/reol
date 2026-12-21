/**
 * /people/ — 参加アーティスト・スタッフの一覧(plan/84)
 *
 * 人物ページのある人だけを並べる(gatsby-node の buildPeopleIndex)。行と罫線で組み、枠で囲まない(plan/71)。
 * 絞り込みは曲・LIVE の種類、担当の見出し(クレジット欄と同じ分け方)、名前。並びは参加作の数・新しさ・名前。
 */
import React, { useMemo, useState } from "react";
import { HeadFC, PageProps } from "gatsby";
import Layout from "../components/modules/layout";
import SEO from "../components/SEO";
import { Kicker } from "../components/redesign";
import { LangLink, useDict, useSiteLang } from "../i18n/site/SiteLangContext";
import { getDict } from "../i18n/site/dict";
import { DEFAULT_LANG, isSiteLang } from "../i18n/site/langs";
import { localizePath } from "../utils/i18nRoutes";
import { buildBreadcrumbList } from "../utils/jsonLd";
import { LIVE_GROUPS, SONG_GROUPS, roleLabel, type CreditGroup } from "../utils/credits/roles";
import type { PeopleIndexRow } from "../utils/credits/assemble";

type Context = { rows: PeopleIndexRow[] };
type Kind = "all" | "songs" | "lives";
const KINDS: Kind[] = ["all", "songs", "lives"];
type Sort = "many" | "latest" | "name";
const SORTS: Sort[] = ["many", "latest", "name"];
/** 担当の見出しの並び。曲の見出しのあとに LIVE の見出し、「その他」は最後に 1 つ */
const GROUP_ORDER: CreditGroup[] = [
  ...SONG_GROUPS.filter((g) => g !== "other"),
  ...LIVE_GROUPS.filter((g) => g !== "other"),
  "other",
];
const ROLES_LIMIT = 3;
const selectClass = "rounded-md border border-bx-line bg-bx-surface/5 px-2 py-1.5 text-xs text-bx-ink";

const PeoplePage: React.FC<PageProps<object, Context>> = ({ pageContext }) => {
  const dict = useDict();
  const t = dict.person;
  const ti = t.index;
  const lang = useSiteLang();
  const [kind, setKind] = useState<Kind>("all");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<CreditGroup | "all">("all");
  const [sort, setSort] = useState<Sort>("many");

  // 曲・LIVE の切り替えに合う担当だけを見る
  const rolesOf = (r: PeopleIndexRow, k: Kind) =>
    r.roles.filter((x) => k === "all" || (k === "songs" ? x.kind === "song" : x.kind === "live"));
  // 並べ替えに使う、今の絞り込みに合う参加作の数と、いちばん新しい日付
  const matchedGroups = (r: PeopleIndexRow) =>
    r.groups.filter(
      (g) => (kind === "all" || (kind === "songs" ? g.kind === "song" : g.kind === "live")) && (group === "all" || g.group === group)
    );
  const worksOf = (r: PeopleIndexRow) =>
    group !== "all"
      ? matchedGroups(r).reduce((n, g) => n + g.works, 0)
      : kind === "songs"
        ? r.songCount
        : kind === "lives"
          ? r.liveCount
          : r.songCount + r.liveCount;
  const latestOf = (r: PeopleIndexRow) =>
    matchedGroups(r).reduce<string | null>((d, g) => (g.latest && (!d || d < g.latest) ? g.latest : d), null);

  // 今の種類で選べる担当の見出しと、その人数
  const groups = useMemo(() => {
    const count = new Map<CreditGroup, number>();
    for (const r of pageContext.rows) {
      for (const g of new Set(rolesOf(r, kind).map((x) => x.group))) count.set(g, (count.get(g) ?? 0) + 1);
    }
    return GROUP_ORDER.filter((g) => count.has(g)).map((g) => ({ group: g, people: count.get(g)! }));
  }, [pageContext.rows, kind]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = pageContext.rows.filter((r) => {
      if (kind === "songs" && r.songCount === 0) return false;
      if (kind === "lives" && r.liveCount === 0) return false;
      if (group !== "all" && !rolesOf(r, kind).some((x) => x.group === group)) return false;
      return !q || [r.name, ...r.aliases].some((n) => n.toLowerCase().includes(q));
    });
    const byName = (a: PeopleIndexRow, b: PeopleIndexRow) => a.name.localeCompare(b.name, lang);
    return filtered.sort((a, b) => {
      if (sort === "name") return byName(a, b);
      if (sort === "latest") return (latestOf(b) ?? "").localeCompare(latestOf(a) ?? "") || worksOf(b) - worksOf(a) || byName(a, b);
      return worksOf(b) - worksOf(a) || byName(a, b);
    });
  }, [pageContext.rows, kind, group, query, sort, lang]);

  // 行に出す担当。担当の見出しで絞っている時は、その見出しの担当だけ
  const shownRoles = (r: PeopleIndexRow) => [
    ...new Set(
      rolesOf(r, kind)
        .filter((x) => group === "all" || x.group === group)
        .map((x) => roleLabel(x.role, lang))
    ),
  ].slice(0, ROLES_LIMIT);

  const changeKind = (k: Kind) => {
    setKind(k);
    // 切り替えた先に無い見出しを選んだままにしない
    if (group !== "all" && !pageContext.rows.some((r) => rolesOf(r, k).some((x) => x.group === group))) setGroup("all");
  };

  return (
    <Layout title={ti.title}>
      <main className="container mx-auto max-w-3xl px-4 py-8 text-bx-ink sm:px-6">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-bx-ink3">
          <LangLink to="/" className="transition-colors hover:text-bx-blue">
            HOME
          </LangLink>
          <span aria-hidden>/</span>
          <span className="text-bx-ink">{t.kicker}</span>
        </p>

        <header className="mb-8 mt-4">
          <Kicker color="text-bx-blue">{t.kicker}</Kicker>
          <h1 className="mt-3 text-3xl font-extrabold leading-tight text-bx-ink sm:text-5xl">{ti.title}</h1>
          <p className="mt-4 text-[14px] leading-relaxed text-bx-ink2">{ti.lead}</p>
        </header>

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={ti.filterAria}>
            {KINDS.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => changeKind(k)}
                className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                  kind === k
                    ? "border-bx-yellow bg-bx-yellow text-bx-bg"
                    : "border-bx-line bg-bx-surface/5 text-bx-ink hover:border-bx-blue"
                }`}
              >
                {ti[k]}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={ti.search}
            aria-label={ti.search}
            className="min-w-0 flex-1 rounded-full border border-bx-line bg-bx-surface/5 px-3 py-1.5 text-[13px] text-bx-ink placeholder:text-bx-ink3 focus:border-bx-blue focus:outline-none"
          />
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <select
            value={group}
            onChange={(e) => setGroup(e.target.value as CreditGroup | "all")}
            aria-label={ti.role}
            className={selectClass}
          >
            <option value="all">{ti.roleAll}</option>
            {groups.map(({ group: g, people }) => (
              <option key={g} value={g}>
                {dict.credits.groups[g] ?? g} ({people})
              </option>
            ))}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label={ti.sort} className={selectClass}>
            {SORTS.map((k) => (
              <option key={k} value={k}>
                {ti.sorts[k]}
              </option>
            ))}
          </select>
        </div>
        <p className="mb-2 text-[11px] text-bx-ink3" aria-live="polite">
          {ti.count(rows.length)}
        </p>

        {rows.length > 0 ? (
          <ul className="mb-10 border-t border-bx-line">
            {rows.map((r) => (
              <li key={r.slug} className="border-b border-bx-line">
                <LangLink
                  to={`/people/${r.slug}/`}
                  className="group grid grid-cols-[minmax(0,1fr)_minmax(0,40%)_auto] items-center gap-3 py-3"
                >
                  <span className="min-w-0">
                    <span className="block text-[15px] font-bold text-bx-ink transition-colors group-hover:text-bx-blueLight">
                      {r.name}
                    </span>
                    <span className="mt-0.5 block text-[12px] text-bx-ink3">
                      {[
                        t.types[r.type] ?? r.type,
                        ti.works(r.songCount, r.liveCount),
                        sort === "latest" && latestOf(r) ? ti.latest(latestOf(r)!.replaceAll("-", "/")) : null,
                      ]
                        .filter(Boolean)
                        .map((part, i, all) => (
                          // 「最近 2026/12/15」などの途中では折り返さない。区切りは行末に残す
                          <span key={i} className="inline-block">
                            {part}
                            {i < all.length - 1 && <span className="px-1">·</span>}
                          </span>
                        ))}
                    </span>
                  </span>
                  <span className="text-left text-[12px] text-bx-ink2">
                    {shownRoles(r).map((label, i, all) => (
                      <span key={label} className="inline-block">
                        {label}
                        {i < all.length - 1 && "・"}
                      </span>
                    ))}
                  </span>
                  <span aria-hidden className="flex-shrink-0 text-bx-ink3 group-hover:text-bx-blueLight">
                    →
                  </span>
                </LangLink>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-10 border-y border-bx-line py-6 text-[13px] text-bx-ink3">{ti.empty}</p>
        )}

        <p className="text-[11px] leading-relaxed text-bx-ink3">{t.note}</p>
      </main>
    </Layout>
  );
};

export default PeoplePage;

export const Head: HeadFC<object, Context> = ({ pageContext }) => {
  const langCtx = (pageContext as { lang?: unknown }).lang;
  const lang = isSiteLang(langCtx) ? langCtx : DEFAULT_LANG;
  const dict = getDict(lang);
  return (
    <SEO
      title={dict.person.index.title}
      description={dict.person.index.metaDescription}
      path="/people/"
      lang={lang}
      jsonLd={[
        buildBreadcrumbList([
          { name: dict.site.breadcrumbHome, path: localizePath("/", lang) },
          { name: dict.person.index.title, path: localizePath("/people/", lang) },
        ]),
      ]}
    />
  );
};
