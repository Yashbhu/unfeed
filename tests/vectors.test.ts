import { test } from "node:test";
import assert from "node:assert/strict";
import { postGraph } from "../lib/vectors";
import { suggestions } from "../lib/suggestions";
import type { Post } from "../lib/content";
import { base, type Algo } from "../lib/model";
import type { Ranked } from "../lib/rank";
const p = (id: string, title: string, source: Post["source"] = "X") =>
  ({ id, title, body: "", community: "", source }) as Post;
test("Phrase similarity links real overlap across platforms and ignores URL-only, generic and unrelated matches", () => {
  const a = p(
    "a",
    "Already almost away like that. Open source models https://example.com/library",
  );
  const b = p("b", "Open source hardware", "YouTube");
  const c = p(
    "c",
    "Already almost away like that. Developer diary https://example.com/library",
    "Reddit",
  );
  const map = postGraph([a, b, c]);
  assert.deepEqual(map.graph, { a: ["b"], b: ["a"] });
  assert.equal(map.links.length, 1);
  assert.deepEqual(map.links[0].terms, ["open source"]);
  assert.deepEqual(postGraph([a]), { links: [], graph: {} });
  assert.deepEqual(map, postGraph([a, b, c]));
});
test("Topic suggestions follow available posts, interests, mute and pause", () => {
  const algos = [
    { config: { ...base, topics: ["furniture", "ceramics"] } },
  ] as Algo[];
  const items = [{ post: p("a", "Handmade ceramics") }] as Ranked[];
  const prefs = { interests: ["architecture"], muted: [] };
  assert.deepEqual(suggestions({ algos, items, prefs }), [
    "architecture",
    "ceramics",
  ]);
  assert.deepEqual(
    suggestions({
      algos,
      items,
      prefs: { ...prefs, paused: true, muted: ["ceramics"] },
    }),
    [],
  );
});
