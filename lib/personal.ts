import type { Ranked } from "./rank";
export type Branch = {
  label: string;
  kind: "interest" | "liked" | "saved" | "less" | "boost" | "reduce";
  posts: number[];
};
export function branchId(node: Branch) {
  return node.kind + "." + node.label;
}
// This view only uses evidence already attached to the current person's ranked results.
export function branches(items: Ranked[], interests: string[], home: boolean) {
  const groups = new Map<string, Branch>();
  const add = (label: string, kind: Branch["kind"], index: number) => {
    const key = kind + "." + label.toLowerCase();
    const branch = groups.get(key) ?? { label, kind, posts: [] as number[] };
    if (index >= 0 && !branch.posts.includes(index)) branch.posts.push(index);
    groups.set(key, branch);
  };
  for (const term of interests) add(term, "interest", -1);
  items.forEach((r, i) => {
    for (const t of r.interests ?? []) add(t, "interest", i);
    if (home) {
      for (const t of r.hits ?? []) add(t, "interest", i);
      if (r.semantic && (!r.hits.length || r.hits.includes(r.semantic.topic)))
        add(r.semantic.topic, "interest", i);
    }
    if (r.taste)
      add(
        r.taste.kind === "liked"
          ? "Similar to likes"
          : r.taste.kind === "saved"
            ? "Similar to saves"
            : "Show less",
        r.taste.kind,
        i,
      );
    for (const path of r.evidence ?? []) {
      if (path.topic.startsWith("creator:")) continue;
      add(path.topic, path.strength > 0 ? "boost" : "reduce", i);
    }
  });
  const best = (a: Branch, b: Branch) => b.posts.length - a.posts.length;
  const list = [...groups.values()];
  return [
    ...list.filter((x) => x.kind === "interest").sort(best),
    ...list
      .filter((x) => ["liked", "saved", "less"].includes(x.kind))
      .sort(best),
    ...list
      .filter((x) => ["boost", "reduce"].includes(x.kind))
      .sort(best)
      .slice(0, 5),
  ];
}
