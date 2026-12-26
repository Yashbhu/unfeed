import { test } from "node:test";
import assert from "node:assert/strict";
import { availability } from "../lib/availability";
import { marketFeeds } from "../lib/market";
import { base, type Algo } from "../lib/model";
import { rank } from "../lib/rank";
import { emptyHistory } from "../lib/feed-ranking";
import { normalize } from "../lib/content";
import { boundedRequest } from "../app/bounded-request";
const creator = "UCi8e0iOVk1fEOogdfu4YgfA";
const now = Date.now();
const item = normalize("YouTube", {
  videoUrl: "https://www.youtube.com/watch?v=abcdefghijk",
  title: "A new trailer",
  channel: "Rotten Tomatoes Trailers",
  channelId: creator,
  published: new Date(now - 100000).toISOString(),
});
const prefs = { interests: [], muted: [] };
const film = { ...base, name: "Film", topics: ["film"] };
test("channel evidence helps a new feed without overriding filters or attributing a title hit", () => {
  const find = availability([{ ...item, excerpt: item.title }], prefs, now);
  assert.deepEqual(find(film), ["YouTube"]);
  const [row] = rank([item], film, prefs, emptyHistory(), now);
  assert.equal(row.channelTopic, "film");
  assert.deepEqual(row.hits, []);
  for (const cfg of [
    { ...film, strict: true },
    { ...film, exclude: ["trailer"] },
    { ...film, required: ["director"] },
    { ...film, topics: ["unrelated"] },
    { ...film, sources: ["Reddit"] as const },
    { ...film, format: "Articles" as const },
  ]) {
    const config = { ...cfg, sources: [...cfg.sources] };
    assert.deepEqual(find(config), []);
    assert.deepEqual(rank([item], config, prefs, emptyHistory(), now), []);
  }
});
test("suggestions require matching sources, but empty feeds are searchable and reachable", () => {
  const a = {
    id: "good",
    config: film,
    public: true,
    matchingSources: ["YouTube"],
  } as Algo;
  const b = {
    ...a,
    id: "cold",
    config: { ...film, name: "Niche" },
    matchingSources: [],
  };
  assert.deepEqual(marketFeeds([a, b], "", "All", "Suggested"), [a]);
  assert.deepEqual(marketFeeds([a, b], "", "X", "Suggested"), []);
  assert.deepEqual(marketFeeds([a, b], "Niche", "All", "Suggested"), [b]);
  assert.equal(marketFeeds([a, b], "", "All", "Recently updated").length, 2);
});
test("reader navigation aborts on route change and timeout even without AbortSignal.any", async () => {
  const orig = global.fetch;
  try {
    global.fetch = async (_, init) =>
      new Promise((_, reject) =>
        init?.signal?.addEventListener("abort", () =>
          reject(new Error("aborted")),
        ),
      );
    const c = new AbortController();
    const pending = boundedRequest("/api", { signal: c.signal }, 1000);
    c.abort();
    await assert.rejects(pending, /aborted/);
    await assert.rejects(boundedRequest("/api", {}, 10), /aborted/);
  } finally {
    global.fetch = orig;
  }
});
