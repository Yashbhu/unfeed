import { channelSubscriptions } from "./channels";
import type { Post } from "./content";
import { lowSignal } from "./post-quality";
import { relatedTerms } from "./topic-context";
import { expand, subject, tokens } from "./topics";
import { knownTerms, laneTerms } from "./twins";

const key = (s: string) =>
  s.trim().normalize("NFKC").toLowerCase().replace(/^#/, "");
const vocabulary = new Map(knownTerms.map((t) => [key(t), t]));
const label = (s: string) =>
  vocabulary.get(key(s)) ?? s.charAt(0).toUpperCase() + s.slice(1);
const calendar =
  /^(?:today|yesterday|january|february|march|april|may|june|july|august|september|october|november|december|open|show|new|first|update|post|video|watch|news|best|link|thread|more|learn|here|just)$/i;

// Index the reader's current snapshot once. No query leaves the device.
export function tagIndex(items: Post[], recipes: string[][]) {
  const posts = items
    .slice(0, 80)
    .filter((p) => !lowSignal(p.source, p.title + " " + p.body))
    .map((p) => ({ ...p, body: p.body.slice(0, 600) }));
  const families = [
    ...recipes.slice(0, 64).map((row) => row.slice(0, 8)),
    ...Object.values(channelSubscriptions),
  ];
  const labels = new Set([...knownTerms, ...families.flat()]);
  const rows = posts.map((p) => {
    const text = subject(p.title + " " + p.body + " " + p.community);
    const tags =
      (p.title + " " + p.body)
        .match(/#[\p{L}\p{N}_]{3,35}/gu)
        ?.slice(0, 6)
        .map((t) => t.slice(1)) ?? [];
    if (p.community) tags.push(p.community.replace(/^r\//i, ""));
    for (const tag of tags) labels.add(tag);
    return { text, tags, author: p.source + ":" + p.creator };
  });
  const terms = [...labels]
    .filter((t) => !calendar.test(t) && t.length <= 50 && /\p{L}/u.test(t))
    .map((t) => ({ t, phrase: " " + tokens(t).join(" ") + " " }));
  const counts = new Map<string, Set<string>>();
  for (const { author, text, tags } of rows) {
    for (const { t, phrase } of terms) {
      if (phrase.length <= 2 || !text.includes(phrase)) continue;
      const authors = counts.get(key(t)) ?? new Set<string>();
      authors.add(author);
      counts.set(key(t), authors);
      if (!tags.includes(t)) tags.push(t);
    }
  }
  return (seed: string, picked: string[], muted: string[]) => {
    const q = key(seed);
    if (q.length > 50) return [];
    const avoid = new Set(
      [seed, ...picked, ...muted].flatMap((s) => [key(s), ...expand([key(s)])]),
    );
    const scores = new Map<string, { term: string; score: number }>();
    const offer = (t: string, points: number) => {
      const k = key(t);
      if (
        !k ||
        avoid.has(k) ||
        k.length > 50 ||
        calendar.test(k) ||
        !/\p{L}/u.test(k)
      )
        return;
      const prior = scores.get(k);
      if (!prior || prior.score < points)
        scores.set(k, { term: label(t), score: points });
    };
    if (q) {
      const aliases = [q, ...expand([q])]
        .map((t) => " " + tokens(t).join(" ") + " ")
        .filter((s) => s.length > 2);
      const neighbours = new Map<string, Set<string>>();
      for (const { text, tags, author } of rows) {
        if (!aliases.some((s) => text.includes(s))) continue;
        for (const tag of tags) {
          const authors = neighbours.get(tag) ?? new Set<string>();
          authors.add(author);
          neighbours.set(tag, authors);
        }
      }
      for (const [t, authors] of neighbours)
        if (authors.size >= 2)
          offer(
            t,
            50 +
              (authors.size * authors.size) / (counts.get(key(t))?.size || 1),
          );
      if (q.length >= 2) {
        for (const t of relatedTerms(posts, [q]).get(q) ?? []) offer(t, 40);
        for (const row of families)
          if (row.some((t) => key(t) === q)) for (const t of row) offer(t, 30);
        const found = [q, ...expand([q])].find((s) => vocabulary.has(key(s)));
        // Prefer observed neighbours. Use nearby editorial terms only
        // when there is too little evidence to offer three suggestions.
        if (found && scores.size < 3) {
          const siblings = laneTerms(found);
          const at = siblings.findIndex((t) => key(t) === key(found));
          siblings.forEach((term, i) => {
            offer(
              term,
              10 +
                Math.min(4, counts.get(key(term))?.size ?? 0) +
                2 / (1 + Math.abs(at - i)),
            );
          });
        }
      }
    }
    for (const { t } of terms) {
      const n = counts.get(key(t))?.size ?? 0;
      if (!q && n) offer(t, n + (key(t).endsWith("s") ? 0.1 : 0));
      if (q && key(t).startsWith(q)) offer(t, 60 + n);
    }
    const ideas: string[] = [];
    for (const { term } of [...scores.values()].sort(
      (a, b) =>
        b.score - a.score ||
        a.term.length - b.term.length ||
        a.term.localeCompare(b.term, "en"),
    )) {
      if (avoid.has(key(term))) continue;
      ideas.push(term);
      for (const alias of expand([key(term)])) avoid.add(alias);
      if (ideas.length === 4) break;
    }
    return ideas;
  };
}
