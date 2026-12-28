import { markAvailable, recentEntries } from "./directory-evidence";
import { lowSignal } from "./post-quality";
import type { Entry } from "./discovery";
import { sources } from "./platforms";
import type { Metadata } from "next";
import type { Algo } from "./model";
import { db } from "./db";
import { feedPath, publicFeed } from "./public-pages";
function configuredOrigin() {
  // Never build canonical links from a request Host or a preview deployment.
  try {
    const u = new URL(process.env.APP_ORIGIN ?? "");
    if (u.protocol === "https:" && u.href === u.origin + "/") return u.origin;
  } catch {}
  return "https://unfeed.yaxh.tech";
}
export const origin = configuredOrigin();
export const absolute = (path: string) => new URL(path, origin).href;
export const shareArt = {
  twins: "Are we internet twins?",
  home: "Build your own social feed.",
  explore: "Find a feed to remix.",
  feed: "Follow it. Remix it. Make it yours.",
  guides: "How Unfeed works.",
  build: "Build your first feed.",
  rank: "What comes first, and why?",
  remix: "Follow or remix?",
};
export type ArtKey = keyof typeof shareArt;
export function meta(
  path: string,
  title: string,
  description: string,
  art: ArtKey = "home",
  article = false,
): Metadata {
  const url = absolute(path);
  const image = {
    url: absolute("/share/" + art),
    width: 1200,
    height: 630,
    alt: "Unfeed. " + shareArt[art],
  };
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index: true, follow: true, "max-image-preview": "large" },
    openGraph: {
      title,
      description,
      url,
      type: article ? "article" : "website",
      siteName: "Unfeed",
      locale: "en_US",
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
export const hidden = (title: string): Metadata => ({
  title,
  robots: { index: false, follow: false, nosnippet: true },
});
export type PublicLink = { name: string; path: string };
export function crumbTrail(links: PublicLink[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: links.map(({ name, path }, i) => ({
      "@type": "ListItem",
      name,
      position: i + 1,
      item: absolute(path),
    })),
  };
}
export function structured(nodes: object[]) {
  // Embedded script text can include community-supplied feed titles.
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": nodes,
  }).replace(/</g, "\\u003c");
}
export function faq(entries: { q: string; a: string }[]) {
  return {
    "@type": "FAQPage",
    mainEntity: entries.map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    })),
  };
}
export async function publicFeedPaths() {
  // Match the anonymous directory, including its visibility and size limits.
  // Only paths leave the server. A public recipe may have no readable posts.
  const result = await db.query<
    Pick<
      Algo,
      | "id"
      | "public"
      | "collection"
      | "catalogRank"
      | "config"
      | "matchingSources"
    >
  >(
    `select a.id,a.public,a.config,a.owner='system' as collection,a.catalog_rank as "catalogRank"
    from algorithms a left join accounts u on a.owner=u.id::text
    where a.public and (a.owner<>'system' or a.catalog_rank is not null)
    and not exists(select from removed where target=a.id or target='@'||u.handle)
    order by (a.owner='system') asc,a.catalog_rank nulls last,a.updated desc,a.id limit 250`,
  );
  const feeds = result.rows.filter(publicFeed);
  if (!feeds.length) return [];
  const { rows } = await db.query<Entry>(recentEntries("$1"), [sources]);
  await markAvailable(
    feeds,
    rows.filter((p) => !lowSignal(p.source, p.excerpt)),
    { interests: [], muted: [] },
    Date.now(),
  );
  return feeds
    .filter((a) => a.matchingSources?.length)
    .map((a) => feedPath(a.id));
}

// Only the links in the initially visible list belong in public markup.
export function catalogItems(feeds: Algo[]) {
  const visible = feeds.filter(publicFeed);
  if (!visible.length) return;
  return {
    "@type": "ItemList",
    numberOfItems: visible.length,
    itemListElement: visible.map((a, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: a.config.name,
      url: absolute(feedPath(a.id)),
    })),
  };
}
