import type { Post } from "./content";
export type VectorLink = {
  from: string;
  to: string;
  similarity: number;
  terms: string[];
  semantic?: boolean;
};
export type VectorMap = {
  graph: Record<string, string[]>;
  links: VectorLink[];
};

// Sparse TF-IDF supplies the shared terms and fallback edges for posts without MiniLM vectors.
const segmenter = new Intl.Segmenter("en", { granularity: "word" });
const stop = new Set(
  "the and for from how are you have has was were into with without your that this these those they their them what will when who why which our but too not can about just its his her him here there about would should could like than more most some any also out over one other new now only much all very first already almost even get got being make made through still away see using had been it's don't".split(
    " ",
  ),
);
// Only public post text is reusable. Copy before per-feed TF-IDF weighting.
const sparseFeatures = new Map<string, Map<string, number>>();
export function features(p: Pick<Post, "title" | "body" | "community">) {
  const title = p.title.slice(0, 400),
    body = p.body.slice(0, 1500);
  const key = JSON.stringify([title, body, p.community]);
  const cached = sparseFeatures.get(key);
  if (cached) return new Map(cached);
  const bag = new Map<string, number>();
  function add(key: string, value: number) {
    bag.set(key, Math.max(value, bag.get(key) ?? 0));
  }
  function scan(text: string, weight: number) {
    let prior = "";
    for (const token of segmenter.segment(
      text.normalize("NFKC").replace(/https?:\/\/\S+|@[\w]+/giu, " "),
    )) {
      const word = token.segment.toLowerCase();
      if (!token.isWordLike) {
        if (word.trim()) prior = "";
        continue;
      }
      if (
        word.length > 40 ||
        !/\p{L}/u.test(word) ||
        stop.has(word) ||
        (word.length < 3 && !/^[A-Z]{2}$|[^\x00-\x7F]/u.test(token.segment))
      ) {
        prior = "";
        continue;
      }
      add(word, weight);
      if (prior) add(prior + " " + word, weight * 1.4);
      prior = word;
    }
  }
  scan(title, 1.5);
  scan(body, 1);
  scan(p.community.replace(/^r\//, ""), 0.75);
  if (key.length <= 5000 && bag.size <= 512) {
    if (sparseFeatures.size >= 256)
      sparseFeatures.delete(sparseFeatures.keys().next().value!);
    sparseFeatures.set(key, new Map(bag));
  }
  return bag;
}

export function postGraph(
  posts: Post[],
  dense?: Map<string, number[]>,
): VectorMap {
  const graph: Record<string, string[]> = {},
    links: VectorLink[] = [];
  const items = posts.slice(0, 60);
  if (items.length < 2) return { graph, links };
  const vectors = items.map(features);
  const frequency = new Map<string, number>();
  for (const bag of vectors)
    for (const key of bag.keys())
      frequency.set(key, (frequency.get(key) ?? 0) + 1);
  for (const bag of vectors) {
    let sum = 0;
    for (const [key, value] of bag) {
      const weight =
        value * (1 + Math.log((1 + items.length) / (1 + frequency.get(key)!)));
      bag.set(key, weight);
      sum += weight * weight;
    }
    for (const [key, w] of bag) bag.set(key, w / Math.sqrt(sum));
  }
  const edges = items.map(() => [] as VectorLink[]);
  for (let i = 0; i < items.length; i++)
    for (let j = 0; j < i; j++) {
      const a = vectors[i],
        b = vectors[j];
      const u = dense?.get(items[i].id),
        v = dense?.get(items[j].id);
      const semantic = !!(u && v);
      const cosine =
        u && v
          ? Math.min(
              1,
              u.reduce((sum, x, k) => sum + x * v[k], 0),
            )
          : undefined;
      if (cosine !== undefined && cosine < 0.46) continue;
      const smaller = a.size < b.size ? a : b;
      const larger = smaller === a ? b : a;
      const shared = [...smaller.keys()].filter((k) => larger.has(k));
      if (!semantic && shared.length < 2) continue;
      const product = (t: string) => a.get(t)! * b.get(t)!;
      const similarity =
        cosine ??
        Math.min(
          1,
          shared.reduce((s, t) => s + product(t), 0),
        );
      const phrases = shared.filter((t) => t.includes(" "));
      if (!semantic && similarity < (phrases.length ? 0.045 : 0.095)) continue;
      const terms = shared
        .filter(
          (t) =>
            t.includes(" ") ||
            !phrases.some((pair) => pair.split(" ").includes(t)),
        )
        .sort((a, b) => product(b) - product(a) || a.localeCompare(b))
        .slice(0, 4);
      const from = items[i].id,
        to = items[j].id;
      edges[i].push({
        from,
        to,
        terms,
        similarity,
        ...(semantic ? { semantic } : {}),
      });
      edges[j].push({
        from: to,
        to: from,
        terms,
        similarity,
        ...(semantic ? { semantic } : {}),
      });
    }
  const seen = new Set<string>();
  for (const row of edges) {
    for (const edge of row
      .sort((a, b) => b.similarity - a.similarity || a.to.localeCompare(b.to))
      .slice(0, 3)) {
      (graph[edge.from] ??= []).push(edge.to);
      const pair = JSON.stringify([edge.from, edge.to].sort());
      if (!seen.has(pair)) links.push(edge);
      seen.add(pair);
    }
  }
  return { graph, links };
}
