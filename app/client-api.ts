import type { BuildOutcome } from "../lib/feed-run";
import { boundedRequest } from "./bounded-request";
import { heldPosts } from "../lib/reader-session";
import { viewerHeaders, sessionChanged } from "./session";
export async function api(body: object, signal?: AbortSignal) {
  const res = await boundedRequest(
    "/api",
    {
      method: "POST",
      keepalive: "op" in body && body.op === "event",
      signal,
      headers: { "Content-Type": "application/json", ...viewerHeaders() },
      body: JSON.stringify(body),
    },
    "op" in body && (body.op === "findPosts" || body.op === "checkTopics")
      ? 45000
      : 15000,
  );
  if (res.status === 412) sessionChanged();
  const data = res.data;
  if (!res.ok) throw Error(data.error || "Please try again.");
  return data;
}

export function recordEvent(
  event:
    | BuildOutcome
    | "topic_share"
    | "topic_open"
    | "picks_open"
    | "picks_done"
    | "picks_share"
    | "picks_visit"
    | "picks_start",
) {
  void api({ op: "event", event }).catch(() => {});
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
