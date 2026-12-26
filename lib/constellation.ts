import { topicGroups } from "./topics";
import { branchId, type Branch } from "./personal";
import type { Ranked } from "./rank";
import type { VectorLink } from "./vectors";
import { connections } from "./trails";

export type Dot = {
  id: string;
  label: string;
  kind: "topic" | "post" | "creator" | "feedback";
  detail: string;
  indexes: number[];
  branch?: string;
};
export function constellation(
  items: Ranked[],
  links: VectorLink[],
  branches: Branch[],
) {
  const dots: Dot[] = [];
  const edges: { source: string; target: string; link?: VectorLink }[] = [];
  const postIds = items.map((r) => r.post.id);
  const groups = connections(postIds, links);
  const creators = new Map<string, Dot>();
  items.forEach(({ post: p }, i) => {
    const key = p.source + "." + (p.creator || p.author);
    const c =
      creators.get(key) ??
      ({
        kind: "creator",
        label: p.author || p.creator,
        id: "c" + creators.size,
        detail: p.source,
        indexes: [] as number[],
      } as Dot);
    c.indexes.push(i);
    creators.set(key, c);
    dots.push({
      kind: "post",
      id: "p" + i,
      label: (p.title || p.body || p.author).slice(0, 300),
      detail: p.source + " · " + (p.community || p.author),
      indexes: [i],
    });
    for (const { id, edge } of groups.get(p.id) ?? []) {
      const j = postIds.indexOf(id);
      if (j > i) edges.push({ source: "p" + i, target: "p" + j, link: edge });
    }
  });
  const reason = {
    interest: "Your interest",
    liked: "Matches your likes",
    saved: "Matches your bookmarks",
    less: "Negative feedback",
    boost: "Learned from positive feedback",
    reduce: "Learned from negative feedback",
  };
  const hubs: Dot[] = branches.map((b, i) => ({
    kind: b.kind === "interest" ? "topic" : "feedback",
    label: b.label,
    detail: reason[b.kind],
    id: "b" + i,
    branch: branchId(b),
    indexes: b.posts.filter((x) => !!items[x]),
  }));
  for (const { label, ids } of topicGroups(
    items.map((i) => i.post),
    12,
  )) {
    if (hubs.some((n) => n.label.toLowerCase() === label.toLowerCase()))
      continue;
    hubs.push({
      kind: "topic",
      label,
      detail: "Shared words in these posts",
      id: "t" + hubs.length,
      indexes: postIds.flatMap((id, i) => (ids.has(id) ? [i] : [])),
    });
  }
  const all = [...hubs, ...creators.values()];
  for (const n of all) {
    dots.push(n);
    for (const i of n.indexes) edges.push({ source: n.id, target: "p" + i });
  }
  return { dots, edges, groups, hubs, creators: [...creators.values()] };
}
