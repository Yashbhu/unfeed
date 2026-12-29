import { excerpt } from "../lib/excerpt";
import assert from "node:assert/strict";
import { test } from "node:test";
import { connections, dailyPicks, nextHop } from "../lib/trails";
import type { Ranked } from "../lib/rank";
function link(from: string, to: string, similarity = 0.8) {
  return { from, to, similarity, terms: [] };
}
test("Graph links are symmetric, strongest first and limited to the visible feed", () => {
  const g = connections(
    ["a", "b", "c", "d"],
    [
      link("a", "b", 0.4),
      link("b", "a", 0.4),
      link("c", "a"),
      link("c", "c"),
      link("x", "a"),
    ],
  );
  assert.deepEqual(
    g.get("a")?.map((x) => x.id),
    ["c", "b"],
  );
  assert.equal(g.get("b")?.length, 1);
  assert.equal(g.has("x"), false);
  assert.deepEqual(g.get("d"), []);
  assert.equal(nextHop("a", g, []), "c");
  assert.equal(nextHop("a", g, ["c"]), "b");
  assert.equal(nextHop("a", g, ["b", "c"]), "d");
  assert.equal(nextHop("a", g, ["b", "c", "d"]), "c");
  assert.equal(nextHop("solo", connections(["solo"], []), []), undefined);
});
const rows = Array.from({ length: 27 }, (_, idx) => ({
  post: {
    id: String(idx),
    author: "author" + idx,
    source: idx === 0 ? "Reddit" : idx === 1 ? "YouTube" : "X",
  } as Ranked["post"],
}));
test("Daily picks rotate deterministically within the first 20, with different sources first", () => {
  const first = dailyPicks(rows, 40);
  assert.deepEqual(dailyPicks(rows, 40), first);
  assert.notDeepEqual(dailyPicks(rows, 41), first);
  assert.equal(new Set(first).size, 5);
  assert.ok(first.every((id) => Number(id) < 20));
  assert.equal(
    new Set(first.slice(0, 3).map((id) => rows[Number(id)].post.source)).size,
    3,
  );
});
test("Small editions exhaust unique posts only, and repeated creators come last", () => {
  assert.deepEqual(dailyPicks([], 0), []);
  assert.deepEqual(dailyPicks([rows[0], rows[0]], 0), ["0"]);
  const posts = rows.slice(3, 7).map(({ post }, i) => ({
    post: { ...post, author: i === 0 ? "reader" : "same" },
  }));
  const picks = dailyPicks(posts, 123);
  assert.equal(picks.length, 4);
  assert.ok(picks.indexOf("3") < 2);
});
test("The short edition prefers self-contained posts when the ranking has enough of them", () => {
  const options = rows
    .slice(0, 7)
    .map((r, i) => ({ ...r, reply: i === 0, promo: i === 1 }));
  assert.deepEqual(dailyPicks(options, 123).sort(), ["2", "3", "4", "5", "6"]);
  assert.equal(dailyPicks(options.slice(0, 1), 123).length, 1);
});

test("Card summaries keep link-only posts and avoid duplicate markdown URLs", () => {
  assert.equal(excerpt("Read [notes](https://example.com/one)"), "Read notes");
  assert.equal(excerpt("Hello https://t.co/xy0"), "Hello");
  assert.equal(excerpt("https://t.co/xy0"), "https://t.co/xy0");
});

test("Daily picks favor recent publications and use yesterday’s posts only to fill a shortfall", () => {
  const day = 21000;
  const dated = rows
    .slice(0, 12)
    .map(({ post }, i) => ({
      post: {
        ...post,
        source: "X" as const,
        date: new Date((day - (i < 6 ? 0 : 30)) * 86400000).toISOString(),
      },
    }));
  const first = dailyPicks(dated, day);
  assert.equal(first.length, 5);
  assert.ok(first.every((id) => Number(id) < 6));
  const second = dailyPicks(dated, day + 1, first);
  assert.equal(second.length, 5);
  assert.ok(second.every((id) => !first.includes(id)));
  assert.equal(dailyPicks(dated.slice(0, 5), day + 1, first).length, 5);
});
