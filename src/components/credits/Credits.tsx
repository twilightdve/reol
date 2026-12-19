import React, { useMemo, useState } from "react";
import { GoLinkExternal } from "react-icons/go";
import { LangLink, useDict, useSiteLang } from "../../i18n/site/SiteLangContext";
import { trackEvent } from "../../utils/analytics";
import type { CreditEntry, CreditWork } from "../../utils/credits/assemble";
import { LIVE_GROUPS, SONG_GROUPS, roleLabel } from "../../utils/credits/roles";
import type { CreditLink } from "../../types/credits";

/**
 * クレジット(参加アーティスト・スタッフ。plan/84)。曲・ツアー・公演のページに置く。
 * 見出しごとに、人を 1 行にまとめ、右に担当を並べる。行を開くと、担当ごとの詳しい内容・ほかの参加作・公式リンク・出典が出る。
 * カードにせず、行と罫線で組む(plan/71)。一覧は最初から開いておき、セクションごとは畳まない。
 */

export type CreditShow = { uuid: string; label: string };

type Props = {
  mode: "song" | "live";
  entries: CreditEntry[];
  /** ツアーのページ: 開催回で絞り込み、各行に参加した回を出す(2 回以上ある時だけ) */
  shows?: CreditShow[];
  /** 公演ページ: ツアー共通の担当に印を付ける(ツアーが 2 回以上ある時) */
  markTourWide?: boolean;
  /** 開催中のツアーで、ネタバレを隠している間 */
  hideSpoilers?: boolean;
};

export const CREDITS_ANCHOR = "credits";

/** 曲・LIVE のページの上部に置く、クレジットへの移動リンク */
export const CreditsJumpLink: React.FC<{ className?: string }> = ({ className = "" }) => {
  const t = useDict().credits;
  return (
    <a
      href={`#${CREDITS_ANCHOR}`}
      className={`inline-flex items-center gap-1 text-[12px] font-extrabold tracking-wide text-bx-blue hover:text-bx-blueLight ${className}`}
    >
      {t.jump}
      <span aria-hidden>↓</span>
    </a>
  );
};

const ExternalLinks: React.FC<{ links: CreditLink[] }> = ({ links }) => (
  <span className="flex flex-wrap gap-x-4 gap-y-1">
    {links.map((l) => (
      <a
        key={l.url}
        href={l.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-bx-blue hover:text-bx-blueLight underline underline-offset-2"
      >
        {l.label}
        <GoLinkExternal aria-hidden className="text-[11px]" />
      </a>
    ))}
  </span>
);

const WorkLinks: React.FC<{ works: CreditWork[] }> = ({ works }) => (
  <span className="flex flex-wrap gap-x-4 gap-y-1">
    {works.map((w) => (
      <LangLink key={w.path} to={w.path} className="text-bx-blue hover:text-bx-blueLight underline underline-offset-2">
        {w.title}
      </LangLink>
    ))}
  </span>
);

type Row = { personUuid: string; entries: CreditEntry[] };

const Credits: React.FC<Props> = ({ mode, entries, shows = [], markTourWide = false, hideSpoilers = false }) => {
  const t = useDict().credits;
  const lang = useSiteLang();
  // 絞り込みのボタンは、担当が記録された回だけ(26 公演のツアーで 26 個並べない)。
  // ネタバレで隠している担当の回は数えない(ボタンから、どの回に隠れた出演があるか分からないように)
  const shown = entries.filter((e) => !(hideSpoilers && e.spoiler));
  const usedShows = shows.filter((s) => shown.some((e) => e.shows?.includes(s.uuid)));
  const multiShow = mode === "live" && shows.length >= 2 && usedShows.length > 0;
  const [selected, setSelected] = useState<string | null>(null);
  const showLabel = useMemo(() => new Map(shows.map((s) => [s.uuid, s.label])), [shows]);

  const visible = entries.filter(
    (e) =>
      !(hideSpoilers && e.spoiler) &&
      (!selected || e.shows === null || e.shows.includes(selected))
  );
  const hiddenSpoilers = hideSpoilers && entries.some((e) => e.spoiler);
  if (entries.length === 0) return null;

  const order = mode === "song" ? SONG_GROUPS : LIVE_GROUPS;
  const groups = (order as readonly string[])
    .map((group) => {
      const rows: Row[] = [];
      for (const e of visible.filter((v) => v.group === group)) {
        const row = rows.find((r) => r.personUuid === e.personUuid);
        if (row) row.entries.push(e);
        else rows.push({ personUuid: e.personUuid, entries: [e] });
      }
      return { group, rows };
    })
    .filter((g) => g.rows.length > 0);

  const rowShows = (row: Row): string | null => {
    if (multiShow) {
      if (row.entries.some((e) => e.shows === null)) return t.tourWide;
      const labels = [...new Set(row.entries.flatMap((e) => e.shows ?? []))].map((u) => showLabel.get(u) ?? "");
      return labels.filter(Boolean).join("・") || null;
    }
    if (markTourWide && row.entries.some((e) => e.shows === null)) return t.tourWide;
    return null;
  };

  return (
    <section id={CREDITS_ANCHOR} className="mb-10 scroll-mt-24" aria-labelledby="credits-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="credits-title" className="text-[10.5px] font-extrabold tracking-[0.3em] text-bx-ink3">
          {t.kicker} — {t.title}
        </h2>
        {multiShow && (
          <div className="flex flex-wrap gap-2" role="group" aria-label={t.title}>
            {[{ uuid: null as string | null, label: t.allShows }, ...usedShows].map((s) => {
              const active = selected === s.uuid;
              return (
                <button
                  key={s.uuid ?? "all"}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelected(s.uuid);
                    trackEvent("credits_show_filter", { category: "engagement", label: s.label });
                  }}
                  className={`rounded-full border px-3 py-1 text-[12px] font-extrabold transition-colors ${
                    active
                      ? "border-bx-yellow bg-bx-yellow text-bx-bg"
                      : "border-bx-line text-bx-ink2 hover:border-bx-blue"
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {groups.map(({ group, rows }) => (
        <div key={group} className="mb-6">
          <h3 className="mb-1 text-sm font-bold text-bx-ink">{t.groups[group] ?? group}</h3>
          <ul className="border-t border-bx-line">
            {rows.map((row) => {
              const first = row.entries[0];
              const roles = [...new Set(row.entries.map((e) => roleLabel(e.role, lang)))].join("・");
              const where = rowShows(row);
              const sources = [...new Map(row.entries.flatMap((e) => e.sources).map((s) => [s.url, s])).values()];
              return (
                <li key={row.personUuid} className="border-b border-bx-line">
                  <details className="group/credit">
                    <summary
                      className="flex cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden"
                      onClick={(e) => {
                        if (!(e.currentTarget.parentElement as HTMLDetailsElement).open) {
                          trackEvent("credits_open", { category: "engagement", label: first.personUuid });
                        }
                      }}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="text-[15px] font-bold text-bx-ink">{first.name}</span>
                        {first.subName && <span className="ml-2 text-[11px] text-bx-ink3">{first.subName}</span>}
                      </span>
                      <span className="text-right text-[12px] leading-snug text-bx-ink2">{roles}</span>
                      {where && (
                        <span className="w-20 flex-shrink-0 text-right text-[11px] font-bold leading-snug text-bx-blue sm:w-28">
                          {where}
                        </span>
                      )}
                      <span
                        aria-hidden
                        className="flex-shrink-0 text-lg leading-none text-bx-ink3 transition-transform group-open/credit:rotate-45"
                      >
                        +
                      </span>
                    </summary>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 pb-4 text-[12px] leading-relaxed text-bx-ink2">
                      <dt className="font-bold text-bx-ink3">{t.role}</dt>
                      <dd>
                        <ul className="space-y-1">
                          {row.entries.map((e) => (
                            <li key={e.uuid}>
                              <span className="font-bold text-bx-ink">{roleLabel(e.role, lang)}</span>
                              {e.itemSong && <span className="ml-2">{t.onSong(e.itemSong.title)}</span>}
                              {e.workTitle && (
                                <span className="ml-2 text-bx-ink3">
                                  {t.work}: {e.workTitle}
                                </span>
                              )}
                              {e.creditedAs && (
                                <span className="ml-2 text-bx-ink3">
                                  {t.creditedAs}: {e.creditedAs}
                                </span>
                              )}
                              {multiShow && e.shows && (
                                <span className="ml-2 text-bx-blue">
                                  {e.shows.map((u) => showLabel.get(u)).filter(Boolean).join("・")}
                                </span>
                              )}
                              {e.detail && <span className="block text-bx-ink3">{e.detail}</span>}
                            </li>
                          ))}
                        </ul>
                      </dd>
                      {first.others.length > 0 && (
                        <>
                          <dt className="font-bold text-bx-ink3">{t.others}</dt>
                          <dd>
                            <WorkLinks works={first.others} />
                          </dd>
                        </>
                      )}
                      {first.personLinks.length > 0 && (
                        <>
                          <dt className="font-bold text-bx-ink3">{t.links}</dt>
                          <dd>
                            <ExternalLinks links={first.personLinks} />
                          </dd>
                        </>
                      )}
                      <dt className="font-bold text-bx-ink3">{t.sources}</dt>
                      <dd>
                        <ExternalLinks links={sources} />
                      </dd>
                      {first.personPath && (
                        <dd className="col-span-2">
                          <LangLink
                            to={first.personPath}
                            className="font-bold text-bx-blue hover:text-bx-blueLight"
                          >
                            {t.personPage(first.name)} →
                          </LangLink>
                        </dd>
                      )}
                    </dl>
                  </details>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      <p className="text-[11px] leading-relaxed text-bx-ink3">
        {t.partialNote}
        {multiShow && <> {t.showsNote}</>}
        {hiddenSpoilers && <> {t.spoilerHidden}</>}
      </p>
    </section>
  );
};

export default Credits;
