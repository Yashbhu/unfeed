import type { Algo } from "./model";
export const about =
  "Build your own feed from public posts, articles and videos across the web. Pick topics, set the ranking and share your feed or keep it private.";
export const homeTitle = "Unfeed | Build your own feed from the web";
export const marketTitle = "Discover custom feeds from across the web | Unfeed";
export const marketDescription =
  "Browse public feeds without signing up. Preview posts and ranking rules, then follow a feed or remix it with your own topics and sources.";
export const privateTitles: Record<string, string> = {
  Login: "Sign in",
  Join: "Create an account",
  Setup: "Choose interests",
  Home: "For you",
  Liked: "Liked posts",
  Similar: "Similar to your likes",
  Saved: "Saved posts",
  "My feeds": "Library",
  Profile: "Profile",
  Studio: "Studio",
  People: "Curators",
};
export const catalogPath = "/?view=Explore";
export const feedPath = (id: string) => "/?feed=" + encodeURIComponent(id);
export const validFeedId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-z0-9-]{1,120}$/.test(value);
export const publicFeed = (
  feed: Pick<Algo, "id" | "public" | "collection" | "catalogRank">,
) =>
  validFeedId(feed.id) &&
  feed.public &&
  (!feed.collection || feed.catalogRank != null);
export const readableList = (values: string[]) =>
  new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(
    values,
  );

export function feedSummary(feed: Algo) {
  const { config, collection } = feed;
  if (!collection && config.description.trim())
    return config.description.trim();
  const names = config.sources;
  const where =
    names.length <= 3 ? readableList(names) : names.length + " sources";
  const what = config.topics.length
    ? readableList(config.topics.slice(0, 2))
    : config.name;
  return (
    "Explore " +
    what +
    " posts from " +
    where +
    ". Follow this feed or remix its ranking rules on Unfeed."
  ).slice(0, 160);
}
function feedLabel(a: Algo) {
  const name = a.config.name.trim();
  const label = name.toLowerCase().endsWith("feed") ? name : name + " feed";
  const sources = readableList(a.config.sources);
  const scope =
    label.length + sources.length <= 46 && sources
      ? " on " + sources
      : a.config.sources.length === 1
        ? " on " + sources
        : " across " + a.config.sources.length + " sources";
  return label + scope;
}
export function pageTitle(view: string, a?: Algo, directory?: Algo[]) {
  if (view === "Discover") return homeTitle;
  if (view === "Explore") return marketTitle;
  if (view === "Feed") {
    if (!a) return "Feed · Unfeed";
    const label = feedLabel(a);
    // Resolve any remaining collisions only against other published pages.
    // Do not include private siblings, personal rankings or account identities.
    const same = directory?.filter(
      (other) =>
        other.id !== a.id &&
        publicFeed(other) &&
        feedLabel(other).toLowerCase() === label.toLowerCase(),
    );
    if (!same?.length) return label + " | Unfeed";
    const focus = a.config.topics.find(
      (t) =>
        !label.toLowerCase().includes(t.toLowerCase()) &&
        same.every(
          (other) =>
            !other.config.topics.some(
              (k) => k.toLowerCase() === t.toLowerCase(),
            ),
        ),
    );
    const detail =
      focus ??
      a.config.sources.find((source) =>
        same.every((other) => !other.config.sources.includes(source)),
      );
    const tag = same.some((other) => other.id.startsWith(a.id.slice(0, 8)))
      ? a.id
      : a.id.slice(0, 8);
    return label + " · " + (detail ?? tag) + " | Unfeed";
  }
  return (
    (Object.hasOwn(privateTitles, view) ? privateTitles[view] : "Reader") +
    " · Unfeed"
  );
}
export const answers = [
  {
    q: "Will this change my feeds on other apps?",
    a: "No. Your custom feeds live only on Unfeed.",
    guide: "how-feed-ranking-works",
  },
  {
    q: "Where do posts come from?",
    a: "Unfeed ranks public posts, videos and articles from the sources you choose. New topics may have few matches. Each result links back to its source.",
    guide: "combine-reddit-youtube-x",
  },
  {
    q: "Can I create more than one feed?",
    a: "Yes. Give each feed its own topics and ranking rules. Save it privately or publish it so friends can follow or remix it.",
    guide: "build-a-custom-feed",
  },
  {
    q: "Do I need an account to browse?",
    a: "No. You can browse public feeds and try your own in this browser. Sign in to use your library on another device.",
    guide: "follow-or-remix",
  },
];
