import test from "node:test";
import assert from "node:assert/strict";
import { affinityGraph, type Feedback } from "../lib/graph";
import { normalize } from "../lib/content";
import { rank } from "../lib/rank";
import { base } from "../lib/model";
import samples from "./samples.json";
const seed = {
  ...normalize("Reddit", samples.Reddit[0]),
  title: "indie games",
  body: "",
  community: "",
};
const target = {
  ...seed,
  source: "YouTube" as const,
  creator: "video",
  title: "Indie games on a budget",
  id: "video",
};
const other = {
  ...target,
  source: "X" as const,
  creator: "writer",
  title: "Open source news",
  id: "news",
};
const now = Date.parse("2026-12-01T00:00:00Z");
const like: Feedback = { kind: "liked", data: seed, updated: new Date(now) };
const posts = [other, target],
  h = { liked: [], hidden: [], saved: [], authors: [], words: [] };
const cfg = { ...base, weights: [0, 0, 100, 0, 0] as typeof base.weights };
test("RDF feedback paths transfer topics across sources and decay", () => {
  const { paths, topics } = affinityGraph([like], posts, now);
  assert.deepEqual(topics, [{ topic: "Indie games", strength: 0.15 }]);
  assert.equal(paths.has(other.id), false);
  assert.deepEqual(paths.get(target.id), topics);
  assert.equal(
    affinityGraph([like], posts, now + 14 * 86400000).topics[0].strength,
    0.075,
  );
  assert.deepEqual(affinityGraph([], posts, now).topics, []);
  const results = (event: Feedback, paused = false) =>
    rank(
      posts,
      cfg,
      { interests: [], muted: [], paused },
      h,
      now,
      "personal",
      affinityGraph([event], posts, now).paths,
    );
  assert.equal(results(like)[0].post.id, target.id);
  assert.equal(results({ ...like, kind: "less" })[0].post.id, other.id);
  assert.equal(results(like, true)[0].score, 50);
  const weighted = (influence: "light" | "balanced" | "strong") =>
    rank(
      posts,
      cfg,
      { interests: [], muted: [], influence },
      h,
      now,
      "personal",
      paths,
    )[0].score;
  assert.ok(weighted("light") < weighted("balanced"));
  assert.ok(weighted("balanced") < weighted("strong"));
  assert.equal(
    rank(
      posts,
      cfg,
      { interests: [], muted: ["budget"] },
      h,
      now,
      "personal",
      paths,
    ).length,
    1,
  );
  assert.equal(
    rank(posts, cfg, { interests: [], muted: [] }, h, now, "latest", paths)[0]
      .evidence.length,
    0,
  );
});
test("one vote per post, deterministic signed EMA and creator edges", () => {
  const save = { ...like, kind: "saved" as const };
  const another = {
    ...like,
    data: { ...seed, id: "two" },
    updated: new Date(now + 1),
  };
  const g = affinityGraph([another, save, like], [seed], now);
  assert.ok(Math.abs(g.topics[0].strength - 0.2775) < 1e-10);
  assert.equal(g.paths.get(seed.id)?.length, 2);
  assert.deepEqual(g, affinityGraph([like, another, save], [seed], now));
  assert.equal(affinityGraph([save], posts, now).topics[0].strength, 0.075);
});
