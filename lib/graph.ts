import { feedbackWeight, type Tuning } from "./tuning";
import { Store, literal, namedNode, quad, type Term } from "oxigraph";
import type { Post } from "./content";
import { topicKeys } from "./rank";

export type Feedback = {
  kind: "liked" | "saved" | "less";
  data: Post;
  updated: Date;
};
type Path = { topic: string; strength: number };
export type Affinities = Map<string, Path[]>;

// PostgreSQL owns the event edges. Only this reader's current scope enters
// the embedded RDF store; the store never outlives a single ranking request.
export function affinityGraph(
  events: Feedback[],
  candidates: Post[],
  now: number,
  tuning?: Tuning,
) {
  const paths: Affinities = new Map();
  const topics: Path[] = [];
  if (!events.length || !candidates.length) return { paths, topics };
  const g = new Store();
  const node = (id: string) => namedNode("urn:unfeed:" + id);
  const add = (from: string, via: string, to: string) =>
    g.add(quad(node(from), node(via), node(to)));
  const tagged = new Map<string, string>();
  function tags(p: Post) {
    return [...topicKeys(p), "creator:" + p.creator];
  }
  function post(p: Post, keys = tags(p)) {
    const known = tagged.get(p.id);
    if (known) return known;
    const id = "p" + tagged.size;
    tagged.set(p.id, id);
    for (const key of keys) {
      g.add(quad(node(id), node("tag"), literal(key)));
    }
    return id;
  }
  try {
    // A saved like counts once. Explicit negative feedback overrides a bookmark.
    const byPost = new Map<string, Feedback>();
    for (const e of events.slice(0, 200)) {
      const prior = byPost.get(e.data.id);
      if (!prior || (prior.kind === "saved" && e.kind !== "saved"))
        byPost.set(e.data.id, e);
    }
    const ordered = [...byPost.values()].sort(
      (a, b) =>
        a.updated.getTime() - b.updated.getTime() ||
        a.data.id.localeCompare(b.data.id),
    );
    ordered.forEach((e, i) => {
      add("me", "feedback", "e" + i);
      add("e" + i, "about", post(e.data));
    });
    const select = (query: string) =>
      g.query("PREFIX u: <urn:unfeed:> " + query) as Map<string, Term>[];
    const weights = new Map<string, number>();
    const edges = select(
      "SELECT ?event ?topic WHERE { u:me u:feedback ?event . ?event u:about/u:tag ?topic }",
    );
    const index = (edge: Map<string, Term>, name: string) =>
      Number(edge.get(name)!.value.slice("urn:unfeed:e".length));
    edges.sort((a, b) => index(a, "event") - index(b, "event"));
    for (const edge of edges) {
      const key = edge.get("topic")!.value;
      const e = ordered[index(edge, "event")];
      if (e.kind === "less" && tuning?.negative === 0) continue;
      const vote = feedbackWeight(e.kind, now - e.updated.getTime(), tuning);
      weights.set(key, 0.85 * (weights.get(key) ?? 0) + 0.15 * vote);
    }
    const learned = new Set<string>();
    for (const [topic, strength] of weights) {
      if (Math.abs(strength) < 0.001) continue;
      learned.add(topic);
      g.add(quad(node("me"), node("learned"), literal(topic)));
      if (!topic.startsWith("creator:")) topics.push({ topic, strength });
    }
    candidates.forEach((p, i) => {
      // Only materialize edges that can join this reader's learned topics.
      // Feedback nodes already have their tags in the request-local store.
      let target = tagged.get(p.id);
      if (!target) {
        const keys = tags(p).filter((t) => learned.has(t));
        if (!keys.length) return;
        target = post(p, keys);
      }
      add("feed", "candidate", "c" + i);
      add("c" + i, "post", target);
    });
    for (const edge of select(
      "SELECT ?candidate ?topic WHERE { u:feed u:candidate ?candidate . ?candidate u:post/u:tag ?topic . u:me u:learned ?topic }",
    )) {
      const id = candidates[index(edge, "candidate")].id;
      const topic = edge.get("topic")!.value;
      const list = paths.get(id) ?? [];
      list.push({ topic, strength: weights.get(topic)! });
      paths.set(id, list);
    }
    const strongest = (a: Path, b: Path) =>
      Math.abs(b.strength) - Math.abs(a.strength) ||
      a.topic.localeCompare(b.topic);
    for (const list of paths.values()) list.sort(strongest);
    return { paths, topics: topics.sort(strongest).slice(0, 6) };
  } finally {
    // wasm-bindgen exposes free() on the JS wrapper but omits it in its RDF typings.
    (g as Store & { free(): void }).free();
  }
}
