import { postPosition } from "./orbit";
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
  // The 2D view uses the same server coordinates as the planet view.
  // Place labels and creator satellites at the centroid of their own posts.
  const positions: Record<string, { x: number; y: number }> = {};
  const cells = new Set<string>();
  const reserve = (id: string, x: number, y: number) => {
    for (let turn = 0; turn <= dots.length; turn++) {
      const a = turn * 2.39996,
        r = 36 * Math.sqrt(turn);
      const px = x + r * Math.cos(a),
        py = y + r * Math.sin(a);
      const key = Math.round(px / 34) + ":" + Math.round(py / 34);
      if (cells.has(key) && turn < dots.length) continue;
      cells.add(key);
      positions[id] = { x: px, y: py };
      return;
    }
  };
  items.forEach(({ xyz }, i) => {
    const { x, y } = postPosition(xyz, i, items.length);
    reserve("p" + i, x * 490, y * 385);
  });
  for (const [j, n] of all.entries()) {
    const count = n.indexes.length;
    let x = 0,
      y = 0;
    for (const i of n.indexes) {
      x += positions["p" + i].x / count;
      y += positions["p" + i].y / count;
    }
    const angle = j * 2.39996;
    const offset = count === 0 ? 500 : count === 1 ? 45 : 0;
    reserve(n.id, x + offset * Math.cos(angle), y + offset * Math.sin(angle));
  }
  return {
    dots,
    edges,
    positions,
    groups,
    hubs,
    creators: [...creators.values()],
  };
}
