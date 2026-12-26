import type { Algo } from "./model";
export const about =
  "Unfeed is a custom social feed builder. Choose topics and sources, tune how posts rank, then keep your feed private or share it for others to follow and remix.";
export const homeTitle = "Unfeed | Build your own social media feed";
export const marketTitle =
  "Discover public feeds and custom algorithms | Unfeed";
export const marketDescription =
  "Browse public feeds on Unfeed without an account. Preview the posts and ranking rules, follow a feed or remix an independent copy.";
export const privateTitles: Record<string, string> = {
  Login: "Sign in",
  Join: "Create an account",
  Setup: "Choose interests",
  Home: "For you",
  Liked: "Liked topics",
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
export function pageTitle(view: string, a?: Algo) {
  if (view === "Discover") return homeTitle;
  if (view === "Explore") return marketTitle;
  if (view === "Feed") return (a?.config.name || "Feed") + " · Unfeed";
  return (
    (Object.hasOwn(privateTitles, view) ? privateTitles[view] : "Reader") +
    " · Unfeed"
  );
}
export const answers = [
  { q: "What is Unfeed?", a: about },
  {
    q: "Which platforms can I read together?",
    a: "You can mix public posts from X, Reddit and YouTube when they’re available in the library. Open Feed details in the reader to check coverage. A new topic searches existing posts, so it can return no matches.",
    guide: "build-a-custom-feed",
  },
  {
    q: "How does Unfeed decide what appears first?",
    a: "Unfeed ranks matching posts by relevance, freshness, your preferences, quality signals and engagement. The Variety control spaces out similar posts. Open Why on a post to see what affected its rank.",
    guide: "how-feed-ranking-works",
  },
  {
    q: "Can I browse without signing in?",
    a: "Yes. Open a public feed or try the mixer as a guest. Guest choices stay tied to that browser. Sign in to use the same library on another device.",
  },
  {
    q: "Can people find me through my feeds?",
    a: "You can turn on matching in Friends. If you and another person both opt in and follow or own the same public feed, you can see each other’s handles and shared public feeds. Private feeds stay out of matching.",
  },
  {
    q: "What’s the difference between following and remixing?",
    a: "Follow a feed to get the creator’s rule changes. Remix it to edit your own copy. Changing your copy leaves the original feed alone.",
    guide: "follow-or-remix",
  },
];
