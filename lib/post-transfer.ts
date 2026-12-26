import { windowCap } from "./reading-window";
import { createHash } from "node:crypto";
import type { Post } from "./content";

// Run *after* authorization, visibility checks, scoring and graph creation.
// The client can only omit public post bodies it already holds. A token is
// never used to fetch a post. New and edited posts travel in full.
export function postPayload<T extends { items: { post: Post }[] }>(
  view: T,
  keys: unknown,
) {
  if (
    !Array.isArray(keys) ||
    keys.length > windowCap ||
    keys.some(
      (key) => typeof key !== "string" || !/^[a-zA-Z0-9_-]{22}$/.test(key),
    ) ||
    view.items.length > windowCap ||
    !view.items.length
  )
    return view;
  const known = new Set(keys);
  return {
    ...view,
    items: view.items.map(({ post, ...signals }) => {
      const postKey = createHash("sha256")
        .update(JSON.stringify(post))
        .digest("base64url")
        .slice(0, 22);
      return known.has(postKey)
        ? { ...signals, postKey }
        : { ...signals, postKey, post };
    }),
  };
}
export function compactResponse(result: object, keys: unknown): object {
  if (!Array.isArray(keys)) return result;
  if ("reader" in result && result.reader && typeof result.reader === "object")
    return { ...result, reader: compactResponse(result.reader, keys) };
  if ("items" in result && Array.isArray(result.items))
    return postPayload(result as { items: { post: Post }[] }, keys);
  return result;
}
