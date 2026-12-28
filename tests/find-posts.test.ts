import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { RefreshLoginRequired, service } from "../lib/service";
import { topicSchema } from "../scripts/topic-schema";
import { verifiedReceipt } from "../lib/provenance";
import type { findPosts } from "../lib/find-posts";

test(
  "explicit name search fills only a verified gap and never changes interests",
  { skip: !process.env.TEST_DB },
  async () => {
    const original = global.fetch;
    const env = process.env;
    const viewer = randomUUID(),
      other = randomUUID();
    const term = "Robin Example";
    const request = {
      op: "findPosts",
      term,
      once: true,
      sources: ["Hacker News", "Medium"],
    };
    const search = (id: string = viewer, extra = {}) =>
      service(id, { ...request, ...extra }) as ReturnType<typeof findPosts>;
    const calls: string[] = [];
    try {
      global.fetch = async (input) => {
        const url = new URL(String(input));
        calls.push(url.host);
        assert.equal(url.host, "hn.algolia.com");
        return Response.json({
          hits: [
            {
              objectID: "12345678",
              author: "tester",
              title: "New interview with Robin Example",
              created_at: new Date(Date.now() - 90000).toISOString(),
            },
          ],
        });
      };
      await db.query(topicSchema);
      await db.query(
        "insert into accounts(id,handle,salt,verifier) values($1,'a','s','v'),($2,'b','s','v')",
        [viewer, other],
      );
      const preferences = {
        platforms: ["Hacker News"],
        interests: ["pottery"],
        muted: [],
      };
      const save = (patch = {}) =>
        db.query(
          "insert into profiles(person,preferences) values($1,$2) on conflict(person) do update set preferences=excluded.preferences",
          [viewer, { ...preferences, ...patch }],
        );
      await save();
      await assert.rejects(search("f".repeat(64)), RefreshLoginRequired);
      await assert.rejects(search(viewer, { once: false }));
      await assert.rejects(search(viewer, { term: "artist@example.com" }));
      await search(); // sample mode
      await db.query("delete from posts where run is null");
      await service(viewer, { op: "indexSearch", term });
      await save({ paused: true });
      assert.equal((await search()).state, "disabled");
      await save({ topicSearch: false });
      assert.equal((await search()).state, "disabled");
      await save({ muted: ["robin"] });
      assert.equal((await search()).state, "skipped");
      await save();
      assert.equal(
        (await search(viewer, { sources: ["Medium"] })).state,
        "unsupported",
      );
      assert.equal(calls.length, 0);
      // A paid adapter also exists for this source. A direct hit must
      // short-circuit before even checking the provider's balance.
      process.env = {
        ...env,
        MINDCASE_API_KEY: "test-only",
        UNFEED_LIVE_MICROS: "21200",
      };
      const result = await search();
      assert.equal(result.state, "found");
      assert.equal(result.entries[0]?.id, "Hacker News:12345678");
      assert.equal((await search(other)).state, "cached");
      assert.deepEqual(calls, ["hn.algolia.com"]);
      assert.deepEqual(
        (
          await db.query("select preferences from profiles where person=$1", [
            viewer,
          ])
        ).rows[0].preferences,
        preferences,
      );
      assert.equal(
        (
          await db.query(
            `select 1 from posts p join runs r on r.id=p.run where ${verifiedReceipt} and r.charged=0`,
          )
        ).rowCount,
        1,
      );
      process.env = env;
      const miss = { term: "Someone Different" };
      assert.equal((await search(viewer, miss)).state, "empty");
      assert.equal((await search(viewer, miss)).state, "skipped");
      assert.equal(calls.length, 2);
    } finally {
      process.env = env;
      global.fetch = original;
      await db.end();
    }
  },
);
