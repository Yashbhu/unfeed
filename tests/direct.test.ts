import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { story, directStories } from "../lib/hn";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { worklist, scheduledBatch } from "../lib/sync-plan";
import type { State } from "../app/home";

const item = (id: number) => ({
  id,
  type: "story",
  title: "Public spacecraft engineering",
  by: "astro",
  score: 5,
  time: Math.floor(Date.now() / 1000),
  descendants: 7,
  url: "https://example.invalid/navigate",
  text: "<script>ignore</script>",
});
test("HN accepts live stories with matching public IDs and drops HTML and offsite links", () => {
  const p = story(120, item(120));
  assert.equal(p?.id, "Hacker News:120");
  assert.equal(p?.url, "https://news.ycombinator.com/item?id=120");
  assert.equal(p?.body, "");
  for (const patch of [
    { id: 121 },
    { type: "job" },
    { dead: true },
    { deleted: true },
    { time: 1 },
    { score: -2 },
    { by: "" },
  ])
    assert.equal(story(120, { ...item(120), ...patch }), undefined);
});
test(
  "one direct slot, no duplicate fetches, source coverage and no paid requests",
  { skip: !process.env.TEST_DB },
  async () => {
    const real = global.fetch;
    const urls: string[] = [];
    global.fetch = async (input) => {
      const url = new URL(String(input));
      urls.push(url.pathname);
      assert.equal(url.origin, "https://hacker-news.firebaseio.com");
      if (url.pathname === "/v0/topstories.json")
        return Response.json([
          120, 120, 121, 122, 123, 124, 125, 126, 127, 128,
        ]);
      const n = Number(url.pathname.match(/item\/(\d+).json/)?.[1]);
      return Response.json(n === 123 ? { ...item(n), type: "job" } : item(n));
    };
    try {
      await db.query("insert into removed(target) values('Hacker News:121')");
      const calls = await Promise.all([
        directStories(),
        directStories(),
        directStories(),
      ]);
      assert.ok(
        calls.every((c) => c.state === "completed" && c.inserted === 2),
      );
      assert.equal(urls.length, 3);
      assert.ok(!urls.includes("/v0/item/121.json"));
      assert.equal(
        (
          await db.query(
            "select * from runs where provider='hn-firebase' and status='completed' and reserved=0 and charged=0",
          )
        ).rowCount,
        1,
      );
      const contents = (await service(randomUUID(), {
        op: "read",
        directory: true,
      })) as State;
      assert.equal(contents.entries?.length, 2);
      assert.ok(
        contents.entries?.every((r) =>
          r.url.startsWith("https://news.ycombinator.com/item?id="),
        ),
      );
      const [covered] = await worklist(
        [{ topic: "spacecraft", source: "Hacker News", rows: 2 }],
        false,
        "slotA",
      );
      assert.equal(covered.state, "covered");
      await db.query(
        "update runs set slot='old-hn',created=now()-interval '6 minutes' where provider='hn-firebase'",
      );
      urls.length = 0;
      const again = await directStories();
      assert.equal(again.inserted, 1);
      assert.equal(urls.filter((u) => u.endsWith("/120.json")).length, 0);
      const user = randomUUID();
      await db.query(
        "insert into accounts(id,handle,salt,verifier) values ($1,'direct_reader','s','v')",
        [user],
      );
      await db.query("insert into profiles values ($1,$2)", [
        user,
        { interests: ["spacecraft"], muted: [] },
      ]);
      await db.query("insert into write_window values($1,now(),1)", [
        "write:" + user,
      ]);
      const plan = await scheduledBatch(
        [{ topic: "spacecraft", source: "Hacker News", rows: 10 }],
        "due",
        1,
      );
      // A write counter alone must never turn a free connector into a paid job.
      assert.deepEqual(plan.batch, []);
      const [coverage] = await worklist(
        [{ topic: "spacecraft", source: "Hacker News", rows: 10 }],
        false,
        "due",
      );
      assert.equal(coverage.rows - coverage.recent, 7);
      const before = urls.length;
      await service(user, {
        op: "settings",
        patch: { platforms: ["Hacker News"] },
      });
      assert.equal(urls.length, before);
      assert.equal(
        (
          await db.query(
            "select 1 from write_window where person like 'pick:%'",
          )
        ).rowCount,
        0,
      );
    } finally {
      global.fetch = real;
      await db.end();
    }
  },
);
