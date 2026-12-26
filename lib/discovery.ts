import type { Post } from "./content";
import type { Algo } from "./model";
import { marketFeeds } from "./market";

export type Entry = Pick<
  Post,
  "id" | "source" | "author" | "creator" | "url" | "community"
> & { excerpt: string; date?: string; kind?: import("./media").MediaKind };
export type Group = {
  id: string;
  label: string;
  source: Post["source"];
  posts: Entry[];
};
export const sections = ["Feeds", "Communities", "Creators", "Posts"] as const;
export type Section = (typeof sections)[number];

function group(entries: Entry[], by: "creator" | "community") {
  const groups = new Map<string, Group>();
  for (const post of entries) {
    const key = post[by]?.trim();
    if (!key || key === "u/[deleted]" || key === "[deleted]") continue;
    const id = JSON.stringify([
      post.source,
      by === "community" ? key.toLowerCase() : key,
    ]);
    const label = by === "community" ? key : post.author || key;
    const row = groups.get(id) ?? { id, label, source: post.source, posts: [] };
    row.posts.push(post);
    groups.set(id, row);
  }
  return [...groups.values()].sort(
    (a, b) =>
      b.posts.length - a.posts.length || a.label.localeCompare(b.label, "en"),
  );
}

export function discover(feeds: Algo[], entries: Entry[], search: string) {
  const words = search.trim().toLowerCase().split(/\s+/);
  const matches = (parts: string[]) => {
    const text = parts.join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  };
  const posts = entries.filter((p) =>
    matches([p.excerpt, p.source, p.author, p.community, p.creator]),
  );
  return {
    Feeds: marketFeeds(feeds, search, "All", "Community first").sort(
      (a, b) => Number(b.collection) - Number(a.collection),
    ),
    Communities: group(posts, "community"),
    Creators: group(posts, "creator"),
    Posts: posts,
  };
}
