import { suggestedFeeds } from "../lib/market";
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { base, type Algo } from "../lib/model";
import { marketFeeds, changedRules, rankingKey } from "../lib/market";
const feed: Algo = {
  id: "amy",
  config: { ...base, name: "Radio", topics: ["Synths"], sources: ["Reddit"] },
  curator: "amy",
  public: true,
  mine: false,
  following: false,
  followers: 0,
  revision: 1,
  collection: false,
  updatedAt: 1,
  parent: null,
};
test("Discover ranks public creators first, searches by topic and handle, and honors source and date", () => {
  const rows = [
    {
      ...feed,
      id: "system",
      collection: true,
      curator: "Unfeed",
      updatedAt: 5,
    },
    feed,
    { ...feed, id: "private", public: false, mine: true },
  ];
  const matches = (q = "", s = "All") =>
    marketFeeds(rows, q, s, "Community first").map((f) => f.id);
  assert.deepEqual(matches(), ["amy", "system"]);
  assert.deepEqual(matches("@Amy synths", "Reddit"), ["amy"]);
  assert.deepEqual(matches("Radio", "X"), []);
  assert.equal(
    marketFeeds(rows, "", "All", "Recently updated")[0].id,
    "system",
  );
});
test("Remix distinguishes changes to rules from appearance", () => {
  const c = feed.config;
  assert.equal(rankingKey(c), rankingKey({ ...c, art: 3, name: "My mix" }));
  const mix = {
    ...c,
    topics: ["Sound"],
    weights: [1, 18, 15, 12, 8] as typeof c.weights,
  };
  assert.notEqual(rankingKey(c), rankingKey(mix));
  assert.deepEqual(changedRules(c, mix), ["Topics", "Relevance 47 → 1"]);
});
test(
  "Discovery preview uses published rules, excludes private feeds and follows visibility changes",
  { skip: !process.env.TEST_DB },
  async () => {
    const a = (b: object) => service("maker", b) as Promise<any>,
      b = (body: object) => service("viewer", body) as Promise<any>;
    try {
      const config = { ...base, name: "Demo playlist" };
      const save = { op: "save", config, publish: false };
      const { id } = await a(save);
      const show = { op: "read", id, showcase: true };
      assert.equal((await a(show)).picks, null);
      assert.equal((await b(show)).picks, null);
      await a({ ...save, id, revision: 1, publish: true });
      const first = await b(show);
      assert.ok(first.picks.length > 0 && first.picks.length <= 3);
      assert.equal(first.samples, true);
      const restricted = first.picks[0].source === "X" ? "Reddit" : "X";
      await b({
        op: "settings",
        patch: {
          platforms: [restricted],
          interests: ["outside"],
          muted: ["music"],
        },
      });
      const second = await b(show);
      assert.deepEqual(second, first);
      const draft = await b({ op: "read", preview: config });
      assert.deepEqual(
        first.picks.map((p: any) => p.id),
        draft.items.slice(0, 3).map((r: any) => r.post.id),
      );
      await b({ op: "follow", id, on: true });
      const copy = await b({
        ...save,
        parent: id,
        config: { ...config, name: "My version" },
      });
      const family = await b({ op: "read", id: copy.id });
      assert.equal(family.algos[0].parent, id);
      assert.equal(family.algos.find((r: Algo) => r.id === id).following, true);
      await a({ ...save, id, revision: 2 });
      assert.equal((await b(show)).picks, null);
      assert.equal(
        (await b({ op: "read", id: copy.id })).algos[0].config.name,
        "My version",
      );
    } finally {
      await db.end();
    }
  },
);

test("suggested feeds prioritize available topics and exact interests without mutating the catalog", () => {
  const make = (id: string, topic: string, source: "X" | "Reddit") => ({
    ...feed,
    id,
    config: { ...feed.config, topics: [topic], sources: [source] },
  });
  const list = [
    make("a", "Clay", "Reddit"),
    make("b", "Film", "Reddit"),
    make("c", "film", "X"),
  ];
  assert.deepEqual(
    suggestedFeeds(list, [" FILM "], ["Reddit"], 570).map((x) => x.id),
    ["b", "a", "c"],
  );
  assert.deepEqual(
    list.map((x) => x.id),
    ["a", "b", "c"],
  );
  assert.deepEqual(
    suggestedFeeds(list, [], ["Reddit"], 2),
    suggestedFeeds(list, [], ["Reddit"], 2),
  );
});
