import { wordQuery } from "./topics";
import { availableSources, type Coverage } from "./platforms";
import { dailyOrder } from "./tour";
import { signals, type Algo, type Config } from "./model";
export const marketOrders = [
  "Suggested",
  "Community first",
  "Recently updated",
  "A–Z",
] as const;
export type MarketOrder = (typeof marketOrders)[number];
export function marketFeeds(
  feeds: Algo[],
  query: string,
  filter: string,
  order: MarketOrder,
) {
  const matches = wordQuery(query);
  return feeds
    .filter((feed) => {
      if (
        !feed.public ||
        (order === "Suggested" &&
          !query.trim() &&
          feed.matchingSources &&
          (filter === "All"
            ? !feed.matchingSources.length
            : !feed.matchingSources.includes(filter))) ||
        (filter !== "All" && !feed.config.sources.some((s) => s === filter))
      )
        return false;
      const { name, description, topics, required } = feed.config;
      const hay = [
        name,
        description,
        feed.curator,
        ...feed.config.sources,
        ...topics,
        ...required,
      ]
        .join(" ")
        .toLowerCase();
      return matches(hay);
    })
    .sort((a, b) => {
      if (order === "A–Z")
        return (
          a.config.name.localeCompare(b.config.name, "en") ||
          a.id.localeCompare(b.id)
        );
      if (order === "Community first") {
        if (a.collection !== b.collection)
          return Number(!!a.collection) - Number(!!b.collection);
        if (a.collection) return 0;
      }
      return b.updatedAt - a.updatedAt || a.id.localeCompare(b.id);
    });
}
export function curatorName(a: Algo) {
  return a.collection
    ? "Unfeed"
    : a.curator
      ? "@" + a.curator
      : "Guest curator";
}
export const timeLabel = (hours: number) =>
  hours
    ? hours === 24
      ? "Past day"
      : hours === 168
        ? "Past week"
        : "Past 30 days"
    : "Any time";
export function changedRules(previous: Config, next: Config) {
  const changes: string[] = [];
  const same = (a: string[], b: string[]) =>
    JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  if (!same(previous.topics, next.topics)) changes.push("Topics");
  if (!same(previous.exclude, next.exclude)) changes.push("Exclusions");
  if (!same(previous.required, next.required)) changes.push("Required phrases");
  if (!same(previous.sources, next.sources)) changes.push("Sources");
  if (previous.format !== next.format) changes.push("Format");
  if (previous.strict !== next.strict) changes.push("Phrase matching");
  if (previous.windowHours !== next.windowHours) changes.push("Time window");
  next.weights.forEach((w, i) => {
    if (previous.weights[i] !== w)
      changes.push(signals[i] + " " + previous.weights[i] + " → " + w);
  });
  if (previous.diversity !== next.diversity)
    changes.push("Diversity " + previous.diversity + " → " + next.diversity);
  return changes;
}
export function rankingKey(c: Config) {
  const {
    topics,
    exclude,
    sources,
    required,
    strict,
    weights,
    windowHours,
    diversity,
  } = c;
  return JSON.stringify({
    format: c.format,
    topics,
    exclude,
    sources,
    required,
    strict,
    weights,
    windowHours,
    diversity,
  });
}

// Score public, already-filtered feeds only. No reader data leaves this tab.
export function suggestedFeeds(
  feeds: Algo[],
  interests: string[],
  imported: string[],
  day: number,
) {
  const norm = (s: string) => s.trim().normalize("NFKC").toLowerCase();
  const liked = new Set(interests.map(norm));
  const ranked = dailyOrder(feeds, day, 34)
    .map((feed) => {
      const topics = new Set(
        [...feed.config.topics, ...feed.config.required].map(norm),
      );
      const matches = [...topics].filter((t) => liked.has(t)).length;
      const available = (feed.matchingSources ?? feed.config.sources).filter(
        (s) => imported.includes(s),
      ).length;
      // Prefer useful, inspectable rules to empty catch-all feeds. Rotate ties daily.
      const score =
        (available ? 100 : 0) +
        Math.min(3, matches) * 12 +
        (topics.size ? 4 : 0) +
        (topics.has(norm(feed.config.name)) ? 1 : 0) +
        Math.min(3, available);
      return { feed, score };
    })
    .sort((a, b) => b.score - a.score);

  // Spread duplicate titles out within ties. Following a feed should leave
  // its row in place while the reader is browsing.
  const seen = new Set<string>();
  return ranked
    .map(({ feed, score }) => {
      const name = norm(feed.config.name);
      const repeat = seen.has(name);
      seen.add(name);
      return { feed, score, repeat };
    })
    .sort((a, b) => b.score - a.score || Number(a.repeat) - Number(b.repeat))
    .map(({ feed }) => feed);
}

// Match the first render of the directory, before per-tab choices are restored.
export function discoverOrder(data: {
  algos: Algo[];
  prefs: { paused?: boolean; interests: string[] };
  coverage: Coverage[];
  day?: number;
}) {
  return suggestedFeeds(
    marketFeeds(data.algos, "", "All", "Suggested"),
    data.prefs.paused ? [] : data.prefs.interests,
    availableSources(data.coverage),
    data.day ?? 0,
  );
}
