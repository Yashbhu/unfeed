// Keep the initial app payload and the graph small. Deeper reads extend the
// ranked prefix in bounded steps. Only an explicit signed-in scroll refresh
// can request another provider page when the ranked prefix runs out.
export const firstWindow = 60;
export const windowCap = 240;
export const pageStep = 20;
export function readingWindow(visible: number) {
  return Math.min(
    windowCap,
    Math.max(1, Math.ceil(visible / firstWindow)) * firstWindow,
  );
}

// Preserve only rows reauthorized by the server, in the reader's current
// order. Always take the latest content and scores for retained IDs.
type Row = { post: { id: string } };
export function keepPlace<T extends Row>(
  previous: readonly Row[],
  fresh: readonly T[],
) {
  const remaining = new Map(fresh.map((row) => [row.post.id, row]));
  const kept: T[] = [];
  for (const { post } of previous) {
    const row = remaining.get(post.id);
    if (row) {
      kept.push(row);
      remaining.delete(post.id);
    }
  }
  return { kept, added: [...remaining.values()] };
}
