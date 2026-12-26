import { heldPosts } from "../lib/reader-session";
import { viewerHeaders, sessionChanged } from "./session";
export async function api(body: object, signal?: AbortSignal) {
  const res = await fetch("/api", {
    method: "POST",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
      : AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/json", ...viewerHeaders() },
    body: JSON.stringify(body),
  });
  if (res.status === 412) sessionChanged();
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Please try again.");
  return data;
}

export async function feedRequest(
  body: object,
  rows: Parameters<typeof heldPosts>[0],
  signal?: AbortSignal,
) {
  const { postKeys, restore } = heldPosts(rows);
  // Stay below the API envelope even with a large preview configuration.
  const compact = { ...body, postKeys };
  const payload =
    new TextEncoder().encode(JSON.stringify(compact)).length <= 16000
      ? compact
      : body;
  const result = await api(payload, signal);
  restore(result.reader?.items ?? result.items);
  return result;
}
