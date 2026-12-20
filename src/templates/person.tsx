/**
 * /people/<slug>/ — 参加アーティスト・スタッフのページ(plan/84)
 *
 * 曲・LIVE のクレジットから逆引きした参加作を並べる。人物の側に参加作を書かない(gatsby-node の assembleCreditPages)。
 * 紹介文・公式リンクが無くても、確認済みの参加作だけで成り立つ。写真は使わない。
 * 開催中のツアーのネタバレになる担当は、ツアーが終わるまでここに出さない(ページのデータにも入れない)。
 */
import React from "react";
import { HeadFC, PageProps } from "gatsby";
import { GoLinkExternal } from "react-icons/go";
import Layout from "../components/modules/layout";
import SEO from "../components/SEO";
import { Kicker } from "../components/redesign";
import { LangLink, useDict, useSiteLang } from "../i18n/site/SiteLangContext";
import { getDict } from "../i18n/site/dict";
import { DEFAULT_LANG, isSiteLang } from "../i18n/site/langs";
import { localizePath } from "../utils/i18nRoutes";
import { buildBreadcrumbList } from "../utils/jsonLd";
import { roleLabel } from "../utils/credits/roles";
import type { PersonPageData, PersonRole } from "../utils/credits/assemble";
import type { CreditLink } from "../types/credits";

const Links: React.FC<{ links: CreditLink[] }> = ({ links }) => (
  <ul className="border-t border-bx-line">
    {links.map((l) => (
      <li key={l.url} className="border-b border-bx-line">
        <a
          href={l.url}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center justify-between gap-3 py-3"
        >
          <span className="min-w-0">
            <span className="block text-[15px] font-bold text-bx-ink transition-colors group-hover:text-bx-blueLight">
              {l.label}
            </span>
            <span className="mt-0.5 block truncate text-[12px] text-bx-ink3">{l.url.replace(/^https:\/\//, "")}</span>
          </span>
          <GoLinkExternal aria-hidden className="flex-shrink-0 text-bx-ink3 group-hover:text-bx-blueLight" />
        </a>
      </li>
    ))}
  </ul>
);

const PersonPage: React.FC<PageProps<object, PersonPageData>> = ({ pageContext }) => {
  const dict = useDict();
  const t = dict.person;
  const lang = useSiteLang();
  const { person, songs, lives } = pageContext;
  // 担当名の途中では折り返さず、担当と担当の間で折り返す
  const roles = (rs: PersonRole[]) => {
    const labels = [...new Set(rs.map((r) => roleLabel(r.role, lang)))];
    return labels.map((label, i) => (
      <span key={label} className="inline-block">
        {label}
        {i < labels.length - 1 && "・"}
      </span>
    ));
  };

  return (
    <Layout title={person.name}>
      <main className="container mx-auto max-w-3xl px-4 py-8 text-bx-ink sm:px-6">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-bx-ink3">
          <LangLink to="/" className="transition-colors hover:text-bx-blue">
            HOME
          </LangLink>
          <span aria-hidden>/</span>
          <LangLink to="/people/" className="transition-colors hover:text-bx-blue">
            {t.kicker}
          </LangLink>
          <span aria-hidden>/</span>
          <span className="text-bx-ink">{person.name}</span>
        </p>

        <header className="mb-10 mt-4">
          <Kicker color="text-bx-blue">
            {t.kicker} · {t.types[person.type] ?? person.type}
          </Kicker>
          <h1 className="mt-3 text-3xl font-extrabold leading-tight text-bx-ink sm:text-5xl">{person.name}</h1>
          {person.aliases.length > 0 && (
            <p className="mt-3 text-[13px] text-bx-ink3">
              {t.aliases}: {person.aliases.join(" / ")}
            </p>
          )}
          {person.headline && <p className="mt-2 text-[13px] font-bold text-bx-ink2">{person.headline}</p>}
          {person.summary && <p className="mt-4 text-[14px] leading-relaxed text-bx-ink2">{person.summary}</p>}
        </header>

        {songs.length > 0 && (
          <section className="mb-10">
            <h2 className="mb-4 text-[10.5px] font-extrabold tracking-[0.3em] text-bx-ink3">{t.songs}</h2>
            <ul className="border-t border-bx-line">
              {songs.map((s) => (
                <li key={s.path} className="border-b border-bx-line">
                  <LangLink to={s.path} className="group grid grid-cols-[minmax(0,1fr)_minmax(0,40%)_auto] items-center gap-3 py-3">
                    <span className="min-w-0">
                      <span className="block text-[15px] font-bold text-bx-ink transition-colors group-hover:text-bx-blueLight">
                        {s.title}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-bx-ink3">
                        {[s.workTitle, s.date?.replaceAll("-", "/")].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="text-left text-[12px] text-bx-ink2">{roles(s.roles)}</span>
                    <span aria-hidden className="flex-shrink-0 text-bx-ink3 group-hover:text-bx-blueLight">
                      →
                    </span>
                  </LangLink>
                </li>
              ))}
            </ul>
          </section>
        )}

        {lives.length > 0 && (
          <section className="mb-10">
            <h2 className="mb-4 text-[10.5px] font-extrabold tracking-[0.3em] text-bx-ink3">{t.lives}</h2>
            <ul className="border-t border-bx-line">
              {lives.map((l) => (
                <li key={l.path} className="border-b border-bx-line">
                  <LangLink to={l.path} className="group grid grid-cols-[minmax(0,1fr)_minmax(0,40%)_auto] items-center gap-3 py-3">
                    <span className="min-w-0">
                      <span className="block text-[15px] font-bold text-bx-ink transition-colors group-hover:text-bx-blueLight">
                        {l.title}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-bx-ink3">
                        {[l.date?.replaceAll("-", "/"), l.shows.length > 0 ? `${t.shows}: ${l.shows.join("・")}` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <span className="text-left text-[12px] text-bx-ink2">{roles(l.roles)}</span>
                    <span aria-hidden className="flex-shrink-0 text-bx-ink3 group-hover:text-bx-blueLight">
                      →
                    </span>
                  </LangLink>
                </li>
              ))}
            </ul>
          </section>
        )}

        {person.links.length > 0 && (
          <section className="mb-10">
            <h2 className="mb-4 text-[10.5px] font-extrabold tracking-[0.3em] text-bx-ink3">{t.links}</h2>
            <Links links={person.links} />
          </section>
        )}

        {person.sources.length > 0 && (
          <section className="mb-10">
            <h2 className="mb-4 text-[10.5px] font-extrabold tracking-[0.3em] text-bx-ink3">{t.sources}</h2>
            <Links links={person.sources} />
          </section>
        )}

        <p className="text-[11px] leading-relaxed text-bx-ink3">{t.note}</p>
      </main>
    </Layout>
  );
};

export default PersonPage;

export const Head: HeadFC<object, PersonPageData> = ({ pageContext }) => {
  const { person } = pageContext;
  const langCtx = (pageContext as { lang?: unknown }).lang;
  const lang = isSiteLang(langCtx) ? langCtx : DEFAULT_LANG;
  const dict = getDict(lang);
  const path = `/people/${person.slug}/`;
  return (
    <SEO
      title={person.name}
      description={dict.person.metaDescription(person.name)}
      path={path}
      lang={lang}
      jsonLd={[
        buildBreadcrumbList([
          { name: dict.site.breadcrumbHome, path: localizePath("/", lang) },
          { name: dict.person.index.title, path: localizePath("/people/", lang) },
          { name: person.name, path: localizePath(path, lang) },
        ]),
      ]}
    />
  );
};
