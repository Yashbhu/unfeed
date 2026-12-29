// Routes in this app live in the query string. Record a small set of screen
// names and discard all other values, even for unknown or malformed URLs.
const screens = new Map([
  ["Discover", "/"],
  ["Explore", "/discover"],
  ["Home", "/home"],
  ["Studio", "/studio"],
]);
export function publicScreen(
  path: string,
  params: Pick<URLSearchParams, "has" | "get">,
) {
  if (params.has("auth") || params.has("code") || params.has("error"))
    return null;
  if (path === "/") {
    if (params.has("feed")) return "/feed";
    return screens.get(params.get("view") ?? "Discover") ?? null;
  }
  return path === "/picks" ||
    path === "/privacy" ||
    path === "/guides" ||
    /^\/guides\/(?:build-a-custom-feed|follow-or-remix|how-feed-ranking-works|combine-reddit-youtube-x)$/.test(
      path,
    )
    ? path
    : null;
}
