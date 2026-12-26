import type { Algo, Pref } from "./model";
import type { Ranked } from "./rank";

// Keep the same vocabulary as the visible library. Prefer terms found in
// multiple posts, with one suggestion per feed before filling extra slots.
export function suggestions(
  data: { prefs: Pref; algos: Algo[]; items: Ranked[] },
  limit = 8,
) {
  const known = new Map<string, string>();
  const text = data.items.map(({ post }) =>
    [post.title, post.body, post.community].join(" ").toLowerCase(),
  );
  const count = (t: string) =>
    text.filter((x) => x.includes(t.toLowerCase())).length;
  const add = (t: string) => {
    const key = t.toLowerCase().trim();
    if (
      key &&
      key.length <= 50 &&
      !known.has(key) &&
      !data.prefs.muted.some((m) => m.toLowerCase() === key)
    )
      known.set(key, t);
  };
  if (!data.prefs.paused) data.prefs.interests.forEach(add);
  const pool = data.algos
    .slice(0, 32)
    .map((a) => a.config.topics.filter((t) => !text.length || count(t) > 0));
  for (const terms of pool) if (terms.length) add(terms[0]);
  const other = data.items
    .flatMap(({ post }) => [
      post.community?.replace(/^r\//, ""),
      ...(
        [post.title, post.body].join(" ").match(/#[\p{L}\p{N}_]{3,35}/gu) ?? []
      )
        .slice(0, 3)
        .map((s) => s.slice(1)),
    ])
    .filter(Boolean);
  const rest = [...new Set([...other, ...pool.flat()])].map((t) => ({
    t,
    n: count(t),
  }));
  rest
    .sort((a, b) => b.n - a.n)
    .forEach(({ t, n }) => {
      if (n > 1 || !text.length) add(t);
    });
  return [...known.values()].slice(0, limit);
}
