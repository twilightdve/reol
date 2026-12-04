/**
 * /line-blog/ — Reol 公式 LINE BLOG アーカイヴ
 *
 * 旧 LINE BLOG(サービス終了)の 13 記事の索引。原題が「激」「園」のように一字が多いので、
 * 各行に公開日と短い紹介を添える。本文は載せず、Wayback Machine の保存版へリンクする。
 * 記事は日本語だけなので、ページも日本語だけ(各言語の機能一覧からはこの URL に来る)。
 */
import React from "react";
import type { HeadFC } from "gatsby";
import SEO from "../components/SEO";
import { Kicker, LinkRow, LinkRows } from "../components/redesign";
import { lineBlogPosts } from "../data/lineBlogPosts";
import { buildBreadcrumbList } from "../utils/jsonLd";
import { getDict } from "../i18n/site/dict";

const title = "Reol 公式LINE BLOG アーカイヴ";
const description =
  "2019年から2021年にかけて、Reolが公式LINE BLOGに綴った記事。記事名を選ぶとWayback Machineの保存版で本文を読めます。";
// 当時のブログトップ(2023年2月2日の保存版)
const blogTopUrl = "https://web.archive.org/web/20230202212559/https://lineblog.me/rrreol/";
const years = Array.from(new Set(lineBlogPosts.map((post) => post.postedAt.slice(0, 4))));

const LineBlogPage: React.FC = () => (
  <main className="container mx-auto w-full max-w-3xl px-3 py-6 text-bx-ink sm:px-4">
    <header className="mb-8">
      <Kicker color="text-bx-blue">LINE BLOG</Kicker>
      <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-bx-ink2">{description}</p>
    </header>
    <div className="space-y-8">
      {years.map((year) => (
        <section key={year} aria-labelledby={`year-${year}`}>
          <h2 id={`year-${year}`} className="mb-2 text-lg font-bold">{year}年</h2>
          <LinkRows twoColumns={false}>
            {lineBlogPosts
              .filter((post) => post.postedAt.startsWith(year))
              .map((post) => (
                <LinkRow
                  key={post.archiveUrl}
                  href={post.archiveUrl}
                  title={post.title}
                  kicker={<time dateTime={post.postedAt}>{post.postedAt.slice(0, 10)}</time>}
                  desc={post.description}
                />
              ))}
          </LinkRows>
        </section>
      ))}
      <LinkRows twoColumns={false}>
        <LinkRow href={blogTopUrl} kicker="Wayback Machine" title="当時のブログトップを見る" />
      </LinkRows>
    </div>
  </main>
);

export default LineBlogPage;

export const Head: HeadFC = () => (
  <SEO
    title={title}
    description={description}
    path="/line-blog/"
    jsonLd={buildBreadcrumbList([
      { name: getDict("ja").site.breadcrumbHome, path: "/" },
      { name: "機能一覧", path: "/features/" },
      { name: title, path: "/line-blog/" },
    ])}
  />
);
