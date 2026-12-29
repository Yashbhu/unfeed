import type { VectorLink } from "./vectors";
import type { Ranked } from "./rank";
import { dailyOrder } from "./tour";

// Scope every hop to this reader's visible results. Reversing a link does not
// imply a new similarity score. Each pair has one measured score.
export function connections(ids: string[], edges: VectorLink[]) {
  const byId = new Map(
    ids.map((id) => [id, [] as { id: string; edge: VectorLink }[]]),
  );
  const seen = new Set<string>();
  for (const edge of edges) {
    const a = byId.get(edge.from),
      b = byId.get(edge.to);
    if (!a || !b || a === b) continue;
    const key = JSON.stringify([edge.from, edge.to].sort());
    if (seen.has(key)) continue;
    seen.add(key);
    a.push({ id: edge.to, edge });
    b.push({ id: edge.from, edge });
  }
  for (const entries of byId.values())
    entries.sort((a, b) => b.edge.similarity - a.edge.similarity);
  return byId;
}

export function nextHop(
  current: string,
  graph: ReturnType<typeof connections>,
  trail: string[],
) {
  const seen = new Set([current, ...trail]);
  return (
    graph.get(current)?.find((p) => !seen.has(p.id))?.id ??
    [...graph].find(([id, links]) => !seen.has(id) && links.length)?.[0] ??
    [...graph.keys()].find((id) => !seen.has(id)) ??
    graph.get(current)?.[0]?.id ??
    [...graph.keys()].find((id) => id !== current)
  );
}

// Pick across the top of the actual ranking. Change the edition daily,
// balancing platforms and creators without relaxing feed constraints.
export function dailyPicks(
  rows: (Pick<Ranked, "post"> & Partial<Pick<Ranked, "reply" | "promo">>)[],
  day: number,
  previous: readonly string[] = [],
) {
  const top = rows.slice(0, 20);
  const standalone = top.filter((r) => !r.reply && !r.promo);
  const pool = dailyOrder(
    standalone.length >= Math.min(5, top.length) ? standalone : top,
    day,
    12,
  );
  // Preserve the ranked candidate window. Within it prefer recent reporting,
  // then source variety. Use the last opened edition only to fill a shortfall.
  const cutoff = (day - 1) * 86_400_000;
  const fresh = (p: Ranked["post"]) =>
    p.dateBasis !== "discovered" &&
    Date.parse(p.date) >= cutoff &&
    Date.parse(p.date) < (day + 1) * 86_400_000;
  pool.sort((a, b) => Number(fresh(b.post)) - Number(fresh(a.post)));
  const picked: string[] = [];
  const authors = new Set<string>(),
    platforms = new Set<string>();
  for (const repeat of [false, true]) {
    for (const pass of [0, 1, 2]) {
      for (const { post: p } of pool) {
        const author = p.source + "|" + (p.creator || p.author);
        if (
          previous.includes(p.id) !== repeat ||
          picked.includes(p.id) ||
          (pass === 0 && platforms.has(p.source)) ||
          (pass < 2 && authors.has(author))
        )
          continue;
        authors.add(author);
        platforms.add(p.source);
        picked.push(p.id);
        if (picked.length === 5) return picked;
      }
    }
  }
  return picked;
}
