// This URL carries public post IDs only. Never serialize preferences or feed IDs.
export function pickPath(ids: string[], image = false) {
  const query = new URLSearchParams();
  for (const id of ids) query.append("p", id);
  return (image ? "/picks/card?" : "/picks?") + query;
}
export function pickTitle(count: number) {
  return count === 1 ? "A post worth sharing" : count + " posts worth sharing";
}
