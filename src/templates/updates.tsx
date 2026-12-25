/**
 * /updates/ — リリースノート(サイトの更新履歴。plan/87)。日本語版だけ(各言語のフッターからここへリンクする)。
 *
 * 1 ページに 1 か月分。/updates/ が一番新しい月で、前の月は /updates/YYYY-MM/。
 * 行と罫線で組み、枠で囲まない(plan/71)。名前の多い種類は畳んでおき、押すと全部出る。
 */
import React from "react";
import { HeadFC, Link, PageProps } from "gatsby";
import Layout from "../components/modules/layout";
import SEO from "../components/SEO";
import { Kicker } from "../components/redesign";
import { buildBreadcrumbList } from "../utils/jsonLd";
import type { SiteUpdateNote } from "../data/siteUpdateNotes";
import type { UpdateGroup, UpdateItem, UpdateKind } from "../utils/siteUpdates";

export type UpdatesPageDay = { date: string; notes: SiteUpdateNote[]; groups: UpdateGroup[] };
export type UpdatesPageContext = {
  month: string;
  days: UpdatesPageDay[];
  months: { month: string; path: string }[];
};

const TITLE = "リリースノート";
const KIND_LABEL: Record<UpdateKind, string> = {
  work: "作品",
  live: "LIVE",
  setlist: "セットリスト",
  report: "記事・資料",
  post: "関連ポスト",
  person: "人物",
  credit: "クレジット",
};
/** この数までは畳まずに出す */
const OPEN_MAX = 6;

const linkCls = "text-bx-ink underline decoration-bx-line underline-offset-4 transition-colors hover:text-bx-blueLight";

const monthLabel = (month: string) => `${Number(month.slice(0, 4))}年${Number(month.slice(5, 7))}月`;
const dayLabel = (date: string) => `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日`;

const Names: React.FC<{ items: UpdateItem[] }> = ({ items }) => (
  <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] leading-relaxed text-bx-ink2">
    {items.map((item) => (
      <li key={`${item.name}|${item.to}`} className="min-w-0 break-words">
        {item.to ? (
          <Link to={item.to} className={linkCls}>
            {item.name}
          </Link>
        ) : (
          item.name
        )}
        {item.count > 1 && <span className="ml-1 text-[11px] text-bx-ink3">{item.count}件</span>}
      </li>
    ))}
  </ul>
);

const Group: React.FC<{ group: UpdateGroup }> = ({ group }) => {
  const head = (
    <>
      <span className="w-24 flex-shrink-0 text-[13px] font-bold text-bx-ink">{KIND_LABEL[group.kind]}</span>
      <span className="text-[13px] text-bx-ink2">{group.total}件を追加</span>
    </>
  );
  return (
    <li className="border-b border-bx-line">
      {group.items.length <= OPEN_MAX ? (
        <div className="py-3">
          <p className="mb-1.5 flex items-baseline gap-2">{head}</p>
          <Names items={group.items} />
        </div>
      ) : (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-baseline gap-2 py-3 [&::-webkit-details-marker]:hidden">
            {head}
            <span className="ml-auto flex-shrink-0 text-[12px] text-bx-ink3 transition-colors group-hover:text-bx-blueLight">
              <span className="group-open:hidden">内訳を見る</span>
              <span className="hidden group-open:inline">閉じる</span>
            </span>
          </summary>
          <div className="pb-4">
            <Names items={group.items} />
          </div>
        </details>
      )}
    </li>
  );
};

const UpdatesPage: React.FC<PageProps<object, UpdatesPageContext>> = ({ pageContext: { month, days, months } }) => (
  <Layout title={TITLE}>
    <main className="container mx-auto w-full max-w-3xl px-3 py-6 text-bx-ink sm:px-4" lang="ja">
      <header className="mb-8">
        <Kicker color="text-bx-blue">RELEASE NOTES</Kicker>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{TITLE}</h1>
        <p className="mt-2 text-sm leading-relaxed text-bx-ink2">
          このサイト(!Legit)の更新履歴です。サイトの変更と、その日に追加した情報を日ごとにまとめています。
        </p>
        {months.length > 1 && (
          <nav aria-label="月を選ぶ" className="mt-4">
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[13px]">
              {months.map((m) => (
                <li key={m.month}>
                  {m.month === month ? (
                    <span aria-current="page" className="font-bold text-bx-ink">
                      {monthLabel(m.month)}
                    </span>
                  ) : (
                    <Link to={m.path} className={linkCls}>
                      {monthLabel(m.month)}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>
      <div className="space-y-10">
        {days.map((day) => (
          <section key={day.date} aria-labelledby={`d-${day.date}`}>
            <h2 id={`d-${day.date}`} className="border-b border-bx-line pb-2 text-lg font-bold">
              <time dateTime={day.date}>{dayLabel(day.date)}</time>
            </h2>
            {day.notes.length > 0 && (
              <ul className="space-y-2 border-b border-bx-line py-3 text-sm leading-relaxed text-bx-ink">
                {day.notes.map((note) => (
                  <li key={note.text}>
                    {note.text}
                    {note.to && (
                      <Link to={note.to} aria-label={`ページを見る: ${note.text}`} className={`ml-2 whitespace-nowrap text-[12px] ${linkCls}`}>
                        ページを見る
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {day.groups.length > 0 && (
              <ul>
                {day.groups.map((group) => (
                  <Group key={group.kind} group={group} />
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </main>
  </Layout>
);

export default UpdatesPage;

export const Head: HeadFC<object, UpdatesPageContext> = ({ location, pageContext: { month } }) => {
  const latest = location.pathname === "/updates/";
  const title = latest ? `${TITLE}(サイトの更新履歴)` : `${TITLE} ${monthLabel(month)}`;
  return (
    <SEO
      title={title}
      description={`Reol非公式ファンサイト !Legit の更新履歴。${monthLabel(month)}のサイトの変更と、追加した作品・LIVE・関連ポスト・人物・クレジットを日ごとにまとめています。`}
      path={location.pathname}
      lang="ja"
      jsonLd={buildBreadcrumbList([
        { name: "HOME", path: "/" },
        { name: TITLE, path: "/updates/" },
        ...(latest ? [] : [{ name: monthLabel(month), path: location.pathname }]),
      ])}
    />
  );
};
