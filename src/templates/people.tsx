/**
 * /people/ — 参加アーティスト・スタッフの一覧(plan/84)
 *
 * 人物ページのある人だけを、参加作の多い順に並べる(gatsby-node の buildPeopleIndex)。
 * 行と罫線で組み、枠で囲まない(plan/71)。絞り込みは曲・LIVE の種類と名前だけ。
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
import { roleLabel } from "../utils/credits/roles";
import type { PeopleIndexRow } from "../utils/credits/assemble";

type Context = { rows: PeopleIndexRow[] };
type Kind = "all" | "songs" | "lives";
const KINDS: Kind[] = ["all", "songs", "lives"];

const PeoplePage: React.FC<PageProps<object, Context>> = ({ pageContext }) => {
  const dict = useDict();
  const t = dict.person;
  const ti = t.index;
  const lang = useSiteLang();
  const [kind, setKind] = useState<Kind>("all");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pageContext.rows.filter((r) => {
      if (kind === "songs" && r.songCount === 0) return false;
      if (kind === "lives" && r.liveCount === 0) return false;
      return !q || [r.name, ...r.aliases].some((n) => n.toLowerCase().includes(q));
    });
  }, [pageContext.rows, kind, query]);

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
                onClick={() => setKind(k)}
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
                      {[t.types[r.type] ?? r.type, ti.works(r.songCount, r.liveCount)].join(" · ")}
                    </span>
                  </span>
                  <span className="text-left text-[12px] text-bx-ink2">
                    {r.roles.map((role, i) => (
                      <span key={role} className="inline-block">
                        {roleLabel(role, lang)}
                        {i < r.roles.length - 1 && "・"}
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
