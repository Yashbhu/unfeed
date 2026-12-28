import { knownTerms, lane } from "./twins";
import { freshness } from "./freshness";
import { z } from "zod";
import { subject, tokens, suggestible } from "./topics";
import { defaultHomeHours, base, type Algo, type Config } from "./model";
import type { Source } from "./platforms";
import type { Entry } from "./discovery";
const knob = z.number().int().min(0).max(100);
export const mixSchema = z.object({
  freshness: knob,
  quality: knob,
  variety: knob,
  topics: z.array(z.string().trim().min(1).max(50)).max(8),
});
export type Mix = z.infer<typeof mixSchema>;
export const initialMix: Mix = {
  freshness: base.weights[1],
  quality: base.weights[3],
  variety: base.diversity,
  topics: [],
};

// Use the same server clock on first render and hydration. Discovery keeps
// the complete directory. Only topic prompts follow the target date range.
export function recentExamples(
  entries: Entry[],
  asOf?: number,
  hours = defaultHomeHours,
) {
  if (!hours || asOf === undefined) return entries;
  return entries.filter(
    (p) => p.date && Date.parse(p.date) >= asOf - hours * 36e5,
  );
}

export function mixRule(mix: Mix, platforms: Source[]): Config {
  const weights: Config["weights"] = [...base.weights];
  weights[1] = mix.freshness;
  weights[3] = mix.quality;
  return {
    ...base,
    windowHours: defaultHomeHours,
    topics: mix.topics,
    weights,
    diversity: mix.variety,
    name: mix.topics.join(" + ").slice(0, 55) || "My mix",
    sources: platforms.length ? platforms : base.sources,
  };
}

export function addTopics(current: string[], input: string) {
  const next = new Map(current.map((t) => [t.toLowerCase(), t]));
  for (const topic of input
    .split(/[,，]/)
    .map((t) => t.trim())
    .filter(Boolean)) {
    if (topic.length > 50)
      return { error: "Keep each topic under 51 characters." } as const;
    if (!next.has(topic.toLowerCase())) next.set(topic.toLowerCase(), topic);
  }
  if (next.size > 8)
    return {
      error: "Choose up to eight topics. Remove one to make room.",
    } as const;
  return { topics: [...next.values()] };
}

// Deterministic daily rotation. The day comes from the same server snapshot on
// first paint and hydration. Avoid keeping the most frequent subjects first.
export function dailyOrder<T>(rows: readonly T[], day: number, salt: number) {
  const result = rows.slice();
  let seed = (day + salt * 0x9e3779b9) >>> 0;
  for (let i = result.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((seed / 0x100000000) * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Cycle through communities, authored rules and tags as separate pools. A
// community keeps its searchable spelling instead of inventing a category.
export function orbitTopics(feeds: Algo[], entries: Entry[], day = 0) {
  const forums = [
    ...new Set(
      entries
        .map((p) => (p.community || "").replace(/^r\//, ""))
        .filter(Boolean),
    ),
  ];
  const tags = [
    ...new Set(
      entries.flatMap((p) =>
        [...p.excerpt.matchAll(/(?:^|\s)#([\p{L}\p{N}_]{3,18})/gu)].map(
          (m) => m[1],
        ),
      ),
    ),
  ];
  const subjects = feeds
    .filter((f) => f.public)
    .flatMap((f) => f.config.topics);
  const queues = [forums, subjects, tags].map((q, i) =>
    dailyOrder(
      q.filter((s) => s.length >= 2 && s.length <= 18 && !/[,，]/.test(s)),
      day,
      i + 1,
    ),
  );
  const result = new Map<string, string>();
  for (let i = 0; i < Math.max(...queues.map((q) => q.length)); i++) {
    for (const q of queues) {
      const term = q[i];
      if (!term) continue;
      const key = term.toLowerCase().replace(/[\s_]/g, "");
      if (!result.has(key)) result.set(key, term);
    }
  }
  // Prefer labels from different posts, so several tags on one post do
  // not consume an entire globe. Retain the rest for subsequent shuffles.
  const covered = new Set<string>();
  const distinct: string[] = [];
  const documents = entries.map((p) =>
    ((p.community || "") + " " + p.excerpt).toLowerCase(),
  );
  for (const term of result.values()) {
    const key = term.toLowerCase();
    const hits = documents.flatMap((doc, i) =>
      doc.includes(key) ? [entries[i].id] : [],
    );
    if (!hits.length || hits.some((id) => !covered.has(id))) {
      distinct.push(term);
      hits.forEach((id) => covered.add(id));
    }
    if (distinct.length === 6) break;
  }
  return [...new Set([...distinct, ...result.values()])];
}

export function spreadPosts(entries: Entry[]) {
  const buckets = new Map<string, Entry[]>();
  for (const p of entries) {
    const bucket = buckets.get(p.source) ?? [];
    bucket.push(p);
    buckets.set(p.source, bucket);
  }
  const posts: Entry[] = [];
  for (
    let i = 0;
    i < Math.max(0, ...[...buckets.values()].map((b) => b.length));
    i++
  )
    for (const b of buckets.values()) if (b[i]) posts.push(b[i]);
  return posts;
}

// Preserve punctuation (C++, C#) and Unicode word boundaries without
// compiling a new Unicode regular expression per label on every page load.
export function containsLabel(text: string, term: string) {
  for (
    let at = text.indexOf(term);
    at !== -1;
    at = text.indexOf(term, at + 1)
  ) {
    if (
      !/[\p{L}\p{N}]$/u.test(text.slice(0, at)) &&
      !/^[\p{L}\p{N}]/u.test(text.slice(at + term.length))
    )
      return true;
  }
  return false;
}

// The topic picker uses only the public directory already on the page.
// Match whole words so a short topic can't get credit for a substring.
export function starterTopics(
  terms: string[],
  entries: Entry[],
  mutes: string[] = [],
  day?: number,
) {
  const muted = mutes.map((m) => tokens(m).join(" ")).filter(Boolean);
  const docs = entries.flatMap(
    ({ community, excerpt, source, author, creator }) => {
      const text = ((community || "") + " " + excerpt)
        .normalize("NFKC")
        .toLowerCase();
      if (muted.length) {
        const words =
          " " + tokens([text, author, creator].join(" ")).join(" ") + " ";
        if (muted.some((m) => words.includes(" " + m + " "))) return [];
      }
      return [
        {
          text,
          content: subject(text),
          source,
          author: source + ":" + (creator || author),
        },
      ];
    },
  );
  // Invert each document once. A topic only needs its first word's postings,
  // and repeated words in one post must not inflate the match count.
  const byWord = new Map<string, number[]>();
  for (const [i, doc] of docs.entries()) {
    for (const word of new Set(doc.content.split(" "))) {
      if (!word) continue;
      const ids = byWord.get(word);
      if (ids) ids.push(i);
      else byWord.set(word, [i]);
    }
  }
  const used = new Set<string>();
  const rows: { term: string; hits: number[]; sources: number }[] = [];
  for (const term of terms) {
    const key = term.trim().normalize("NFKC").toLowerCase();
    if (used.has(key) || !suggestible(key) || /[,，]/.test(key)) continue;
    used.add(key);
    const words = tokens(key);
    if (!words[0]) continue;
    const candidates = byWord.get(words[0]);
    if (!candidates) continue;
    const phrase = " " + words.join(" ") + " ";
    const hits = candidates.filter(
      (i) =>
        docs[i].content.includes(phrase) && containsLabel(docs[i].text, key),
    );
    if (hits.length)
      rows.push({
        term,
        hits,
        sources: new Set(hits.map((i) => docs[i].source)).size,
      });
  }
  const covered = new Set<number>();
  const out: string[] = [];
  // Use a different well-supported subject from each interest area before
  // repeating an area. Count independent creators, with diminishing returns
  // so hundreds of posts on one subject cannot drown out smaller groups.
  if (day !== undefined) {
    const groups = new Map<
      string,
      { term: string; score: number; hits: number[] }[]
    >();
    const vocabulary = new Set(knownTerms.map((t) => t.toLowerCase()));
    for (const { term, sources, hits } of rows) {
      if (!vocabulary.has(term.toLowerCase())) continue;
      const area = lane(term)?.label;
      if (!area) continue;
      const authors = new Set(hits.map((i) => docs[i].author)).size;
      const score =
        Math.min(5, authors) +
        Math.min(4, sources) * 2 +
        Math.min(10, hits.length) / 10;
      if (!groups.has(area)) groups.set(area, []);
      groups.get(area)!.push({ term, score, hits });
    }
    const candidates = dailyOrder([...groups.values()], day, 31)
      .map(
        (group) =>
          dailyOrder(group, day, 32).sort((a, b) => b.score - a.score)[0],
      )
      .sort(
        (a, b) =>
          Math.min(9, Math.floor(b.score)) - Math.min(9, Math.floor(a.score)),
      );
    for (const { term, hits } of candidates) {
      if (hits.length < 2 || !hits.some((i) => !covered.has(i))) continue;
      out.push(term);
      hits.forEach((i) => covered.add(i));
    }
    if (out.length) {
      const promoted = new Set(out);
      const rest = rows.filter((row) => !promoted.has(row.term));
      return out.concat(
        dailyOrder(rest, day, 33)
          .sort(
            (a, b) => Math.min(b.hits.length, 4) - Math.min(a.hits.length, 4),
          )
          .map((r) => r.term),
      );
    }
  }
  // Pick a broad first row, then keep the deterministic rotation.
  for (let i = 0; i < 3 && rows.length; i++) {
    const score = (row: (typeof rows)[number]) =>
      row.hits.filter((n) => !covered.has(n)).length + row.sources * 2;
    const best = rows.reduce((a, b) => (score(b) > score(a) ? b : a));
    out.push(best.term);
    best.hits.forEach((n) => covered.add(n));
    rows.splice(rows.indexOf(best), 1);
  }
  return out.concat(rows.map((r) => r.term));
}

// The same verified evidence drives the landing page, Tune and new drafts.
export function libraryTopics(
  entries: Entry[],
  feeds: Algo[],
  day: number,
  muted: string[],
) {
  if (!entries.length) return [];
  const terms = [
    ...knownTerms,
    ...orbitTopics(
      feeds.filter((a) => a.public),
      entries,
      day,
    ),
  ];
  return starterTopics(terms, entries, muted, day);
}

// A fixed, labeled example for visitors who haven't entered a topic.
// Real previews always use the reader's ranking endpoint.
export function travelOrder(
  mix: Pick<Mix, "quality" | "freshness" | "variety">,
) {
  const rows = [
    { title: "A weekend in Lisbon", hours: 2, quality: 0.32, kind: "rail" },
    { title: "Japan by rail", hours: 24, quality: 0.65, kind: "rail" },
    {
      title: "Island hopping in Greece",
      hours: 72,
      quality: 0.94,
      kind: "sea",
    },
  ].map((item, i) => ({
    ...item,
    i,
    score: freshness(item.hours) * mix.freshness + item.quality * mix.quality,
  }));
  const ranked: typeof rows = [];
  while (rows.length) {
    const score = (r: (typeof rows)[number]) =>
      r.score - (ranked.at(-1)?.kind === r.kind ? mix.variety * 0.03 : 0);
    rows.sort((a, b) => score(b) - score(a) || a.i - b.i);
    ranked.push(rows.shift()!);
  }
  return ranked;
}
