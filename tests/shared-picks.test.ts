import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { ingest } from "../lib/import";
import { pickIds, sharedPicks, sharedSubjects } from "../lib/shared-picks";
import { pickPath } from "../lib/pick-link";
import { publicScreen } from "../lib/measurement";
import { normalize } from "../lib/content";
import samples from "./samples.json";

test("Picks contain only one to five unique IDs and strip them from analytics", () => {
  const selected = ["Hacker News:982", "YouTube:123_ABcdefX", "Reddit:xyz"];
  const url = new URL(pickPath(selected), "https://unfeed.yaxh.tech");
  assert.deepEqual(pickIds.parse(url.searchParams.getAll("p")), selected);
  assert.equal(publicScreen(url.pathname, url.searchParams), "/picks");
  assert.equal(publicScreen("/picks/card", url.searchParams), null);
  for (const ids of [
    [],
    ["YouTube:1", "YouTube:1"],
    ["Reddit:"],
    ["fake:0"],
    ["https://example.com"],
    ["X:\n1"],
    Array.from({ length: 6 }, (_, i) => "X:" + i),
  ])
    assert.equal(pickIds.safeParse(ids).success, false);
});
test(
  "Shared picks preserve order, recheck provenance and respect takedowns",
  { skip: !process.env.TEST_DB },
  async () => {
    const run = randomUUID();
    const fixtures = samples.YouTube.slice(0, 3);
    const ids = fixtures.map((row) => normalize("YouTube", row).id).reverse();
    try {
      assert.deepEqual(await sharedPicks(ids), []);
      await db.query(
        "insert into runs(id,slot,source,query,reserved,status,job) values($1,$2,'YouTube','fixture',0,'completed','fixture')",
        [run, run],
      );
      await ingest("YouTube", fixtures, run);
      const picks = await sharedPicks(ids);
      assert.deepEqual(
        picks.map((p) => p.id),
        ids,
      );
      assert.ok(
        picks.every((p) => p.url.startsWith("https://") && !("likes" in p)),
      );
      await db.query("insert into removed(target) values($1)", [ids[0]]);
      assert.deepEqual(
        (await sharedPicks(ids)).map((p) => p.id),
        ids.slice(1),
      );
      await db.query("update runs set status='failed' where id=$1", [run]);
      assert.deepEqual(await sharedPicks(ids), []);
    } finally {
      await db.end();
    }
  },
);

test("Remix favors a shared subject over incidental words and preserves varied collections", () => {
  const mixed = [
    { headline: "A cat puzzle game", topic: "Puzzle game" },
    { headline: "Kitten in a makeup box", topic: "Makeup" },
  ];
  assert.deepEqual(
    sharedSubjects([
      ...mixed,
      { headline: "Cats in the snow", topic: "Cats" },
      { headline: "Cat news", topic: "Cat" },
    ]),
    ["Cats"],
  );
  assert.deepEqual(sharedSubjects(mixed), ["Puzzle game", "Makeup"]);
  assert.deepEqual(
    sharedSubjects([{ headline: "Untitled", topic: undefined }]),
    [],
  );
});
