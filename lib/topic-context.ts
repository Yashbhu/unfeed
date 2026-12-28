import type { Post } from "./content";
import { subject, tokens, expand } from "./topics";
import { features } from "./vectors";

// Infer short, specific related terms from matching public titles. Use the
// current candidate pool only. Repetition by one author is not corroboration.
export type TopicEvidence = Pick<
  Post,
  "source" | "creator" | "title" | "body" | "community"
>;
export function relatedTerms(posts: TopicEvidence[], topics: string[]) {
  const out = new Map<string, string[]>();
  if (!topics.length || posts.length < 3) return out;
  const seeds = topics.map((t) => ({
    t,
    phrases: [t, ...expand([t])].map((w) => " " + tokens(w).join(" ") + " "),
  }));
  const counts = new Map<string, number>();
  const support = new Map<string, Map<string, Set<string>>>();
  const total = new Map<string, number>();
  const used = new Set(tokens(topics.join(" ")));
  for (const p of posts) {
    const text = subject(
      p.title + " " + p.body.slice(0, 180) + " " + p.community,
    );
    const hit = seeds.filter(({ phrases }) =>
      phrases.some((k) => k.length > 2 && text.includes(k)),
    );
    const keys = new Set(
      tokens(text).filter(
        (t) => t.length >= 4 && t.length <= 30 && !used.has(t),
      ),
    );
    for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
    if (!hit.length) continue;
    const prominent = features({
      title: p.title || p.body.slice(0, 100),
      community: p.community,
      body: "",
    });
    for (const { t } of hit) {
      total.set(t, (total.get(t) ?? 0) + 1);
      const terms = support.get(t) ?? new Map<string, Set<string>>();
      for (const k of keys) {
        if (!prominent.has(k) || !/^\p{L}+$/u.test(k)) continue;
        const authors = terms.get(k) ?? new Set<string>();
        authors.add(p.source + ":" + p.creator);
        terms.set(k, authors);
      }
      support.set(t, terms);
    }
  }
  for (const [t, terms] of support) {
    const size = total.get(t)!;
    const score = (k: string, n: number) => (n * n) / (counts.get(k) ?? 1);
    const good = [...terms]
      .filter(([key, authors]) => {
        const n = authors.size,
          frequency = counts.get(key)!;
        return (
          n >= 2 &&
          n >= size * 0.15 &&
          n * 2 >= frequency &&
          frequency < posts.length * 0.35
        );
      })
      .sort(
        ([a, x], [b, y]) =>
          score(b, y.size) - score(a, x.size) || a.localeCompare(b),
      )
      .slice(0, 3);
    if (good.length)
      out.set(
        t,
        good.map(([word]) => word),
      );
  }
  return out;
}
