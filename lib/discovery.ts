import { postQuality, lowSignal } from "./post-quality";
import { wordQuery, subject, tokens, withoutTags } from "./topics";
import type { Post } from "./content";
import type { Algo } from "./model";
import { marketFeeds } from "./market";

export type Entry = Pick<
  Post,
  "id" | "source" | "author" | "creator" | "url" | "community"
> & {
  excerpt: string;
  thumbnail?: string;
  date?: string;
  kind?: import("./media").MediaKind;
};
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
  entries = entries.filter((p) => !lowSignal(p.source, p.excerpt));
  const matches = wordQuery(search);
  const composite = tokens(search).length > 1;
  const posts = entries.filter(
    (p) =>
      matches(
        subject(p.excerpt + " " + p.community) +
          (composite ? [p.author, p.creator, p.source].join(" ") : ""),
      ) ||
      (matches([p.source, p.creator, p.author].join(" ")) &&
        (search.trim().startsWith("@") ||
          [p.source, p.creator, p.author].some(
            (t) => t?.toLowerCase() === search.trim().toLowerCase(),
          ))),
  );
  if (search.trim()) {
    const phrase = " " + tokens(search).join(" ") + " ";
    const score = new Map(
      posts.map((p) => {
        const prose = subject(withoutTags(p.excerpt));
        const exact = prose.includes(phrase);
        const tagOnly = !matches(prose) && matches(subject(p.excerpt));
        const q = postQuality("", p.excerpt);
        return [p, (exact ? 0.25 : tagOnly ? -0.35 : 0) + q.quality] as const;
      }),
    );
    posts.sort(
      (a, b) =>
        score.get(b)! - score.get(a)! ||
        (b.date ?? "").localeCompare(a.date ?? "") ||
        a.id.localeCompare(b.id),
    );
  }
  const matched = new Set(posts);
  return {
    Feeds: marketFeeds(feeds, search, "All", "Community first").sort(
      (a, b) => Number(b.collection) - Number(a.collection),
    ),
    Communities: group(posts, "community"),
    Creators: group(
      entries.filter(
        (p) => matches([p.author, p.creator].join(" ")) || matched.has(p),
      ),
      "creator",
    ),
    Posts: posts,
  };
}
