import React from "react";
import type { HeadFC } from "gatsby";
import SEO from "../components/SEO";
import { LinkRow, LinkRows } from "../components/redesign";
import { lineBlogPosts } from "../data/lineBlogPosts";
import { buildBreadcrumbList } from "../utils/jsonLd";

const title = "Reol 公式LINE BLOG アーカイヴ";
const description =
  "2019年から2021年にかけて、Reolが公式LINE BLOGに綴った記事。記事名を選ぶとWayback Machineの保存版で本文を読めます。";
const years = Array.from(new Set(lineBlogPosts.map((post) => post.postedAt.slice(0, 4))));

const LineBlogPage: React.FC = () => (
  <main className="container mx-auto w-full max-w-3xl px-3 py-6 text-bx-ink sm:px-4">
    <header className="mb-8">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      <p className="mt-3 text-sm leading-relaxed text-bx-ink2">{description}</p>
    </header>
    {years.map((year) => (
      <section key={year} aria-labelledby={`year-${year}`} className="mb-8">
        <h2 id={`year-${year}`} className="mb-2 text-lg font-bold">{year}年</h2>
        <LinkRows twoColumns={false}>
          {lineBlogPosts.filter((post) => post.postedAt.startsWith(year)).map((post) => (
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
    <a
      href="https://web.archive.org/web/20230202212559/https://lineblog.me/rrreol/"
      target="_blank"
      rel="noopener noreferrer"
      className="text-sm font-bold text-bx-blue underline underline-offset-4"
    >
      当時のブログトップを見る（Wayback Machine）
    </a>
  </main>
);

export default LineBlogPage;

export const Head: HeadFC = () => (
  <SEO
    title={title}
    description={description}
    path="/line-blog/"
    jsonLd={buildBreadcrumbList([
      { name: "HOME", path: "/" },
      { name: "機能一覧", path: "/features/" },
      { name: title, path: "/line-blog/" },
    ])}
  />
);
