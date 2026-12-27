import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { service } from "../lib/service";
import { db } from "../lib/db";
import { continuation } from "../lib/topic-feeds";
import { verifiedReceipt } from "../lib/provenance";
import type { State } from "../app/home";
import { worklist } from "../lib/sync-plan";

test("only native continuation fields are followed, never next URLs", () => {
  assert.equal(continuation("YouTube", '{"nextPageToken":"abc"}'), "abc");
  assert.equal(
    continuation("YouTube", '{"nextPageToken":"abc"}', "abc"),
    undefined,
  );
  assert.equal(continuation("Pinterest", '{"bookmark":"xx=="}'), "xx==");
  assert.equal(
    continuation("Wikimedia Commons", '{"continue":{"gsroffset":25}}'),
    "25",
  );
  assert.equal(
    continuation(
      "Art Institute of Chicago",
      '{"pagination":{"current_page":1,"total_pages":2}}',
    ),
    "2",
  );
  assert.equal(continuation("Hacker News", '{"page":0,"nbPages":2}'), "1");
  assert.equal(
    continuation(
      "GitHub",
      JSON.stringify({ items: Array(20), total_count: 22 }),
    ),
    "2",
  );
  assert.equal(continuation("News", JSON.stringify(Array(20))), "2");
  for (const source of ["Threads", "Instagram", "Medium"] as const)
    assert.equal(
      continuation(source, '{"paging":{"next":"https://example.invalid"}}'),
      undefined,
    );
});

test(
  "scroll spends only free tickets and reuses a shared, verified page through Redis",
  { skip: !process.env.TEST_DB },
  async () => {
    const original = global.fetch;
    const before = { ...process.env };
    const a = randomUUID(),
      b = randomUUID();
    const calls: string[] = [],
      cache = new Map<string, string>();
    let hits = 0,
      fail = false;
    const read = (id: string, scroll = false, extra = {}) =>
      service(id, {
        op: "read",
        home: true,
        take: 120,
        ...(scroll ? { refresh: "scroll" } : {}),
        ...extra,
      }) as Promise<State>;
    const save = (id: string, platforms = ["YouTube"]) =>
      service(id, {
        op: "settings",
        patch: { interests: ["cats"], topicSearch: true, platforms },
      });
    try {
      process.env.YOUTUBE_SEARCH_KEY = "test-only";
      process.env.KV_REST_API_URL = "https://example.upstash.io";
      process.env.KV_REST_API_TOKEN = "test-cache";
      await db.query("delete from posts where run is null");
      await db.query(
        "insert into accounts(id,handle,salt,verifier) values($1,'acat','s','v'),($2,'bcat','s','v')",
        [a, b],
      );
      global.fetch = async (raw, init) => {
        const u = new URL(String(raw));
        if (u.hostname === "example.upstash.io") {
          if (fail) throw Error("offline");
          const data = JSON.parse(String(init?.body));
          if (data[0] === "MGET")
            return Response.json({
              result: data.slice(1).map((k: string) => {
                if (cache.has(k)) hits++;
                return cache.get(k) ?? null;
              }),
            });
          for (const [command, key, body, ex, ttl] of data) {
            assert.equal(command, "SET");
            assert.match(key, /^unfeed:post:1:[a-f0-9]{64}$/);
            assert.equal(ex, "EX");
            assert.equal(ttl, 900);
            assert.ok(!body.includes(a) && !body.includes(b));
            cache.set(key, body);
          }
          return Response.json([]);
        }
        assert.equal(
          u.origin + u.pathname,
          "https://www.googleapis.com/youtube/v3/search",
        );
        assert.equal(u.searchParams.get("q"), "cats");
        const cursor = u.searchParams.get("pageToken") ?? "first";
        calls.push(cursor);
        await new Promise((r) => setTimeout(r, 20));
        const n = cursor === "first" ? 0 : Number(cursor);
        return Response.json({
          nextPageToken: String(n + 1),
          items: Array.from({ length: 20 }, (_, i) => {
            const num = n * 20 + i;
            return {
              id: { videoId: "test" + String(num).padStart(7, "0") },
              snippet: {
                title:
                  "Cats in the garden garden" +
                  num +
                  " gardenview" +
                  num +
                  " species" +
                  num +
                  " camera" +
                  num,
                publishedAt: new Date(
                  Date.now() - (num + 1) * 60000,
                ).toISOString(),
                channelId: "UC" + String(num).padStart(22, "0"),
                channelTitle: "Channel" + num,
              },
            };
          }),
        });
      };
      await save(a);
      await save(b);
      assert.deepEqual(calls, ["first"]);
      const first = await read(a);
      assert.equal(first.items.length, 20);
      await assert.rejects(read("e".repeat(64), true), /Sign in/);
      await read(a, true, { channel: "Reddit" });
      await read(a);
      await read(b);
      assert.deepEqual(calls, ["first"]);
      assert.ok(hits >= 20);
      await Promise.all([read(a, true), read(b, true)]);
      assert.deepEqual(calls, ["first", "1"]);
      const page = await read(a);
      assert.equal(page.items.length, 40);
      const gone = page.items[0].post.id;
      await db.query("insert into removed(target) values($1)", [gone]);
      const corrupt = [...cache.keys()][0];
      cache.set(corrupt, '{"title":"bad cache"}');
      const after = await read(b);
      assert.equal(after.items.length, 39);
      assert.ok(
        after.items.every(
          (row) => row.post.id !== gone && row.post.title.startsWith("Cats"),
        ),
      );
      fail = true;
      assert.equal((await read(a)).items.length, 39);
      await service(a, { op: "settings", patch: { topicSearch: false } });
      await read(a, true);
      assert.equal(calls.length, 2);
      await save(b, ["X", "YouTube"]);
      const planned = await worklist(
        [
          { source: "X", topic: "cats", rows: 3 },
          { source: "YouTube", topic: "cats", rows: 3 },
        ],
        true,
        "scheduled12",
        "cats",
      );
      assert.equal(planned.find((r) => r.source === "X")?.state, "ready");
      assert.notEqual(
        planned.find((r) => r.source === "YouTube")?.state,
        "ready",
      );
      assert.equal(
        (
          await db.query(
            "select 1 from runs where provider='mindcase' or reserved>0",
          )
        ).rowCount,
        0,
      );
      assert.equal(
        (
          await db.query(
            "select p.id from posts p join runs r on r.id=p.run where " +
              verifiedReceipt,
          )
        ).rowCount,
        40,
      );
    } finally {
      global.fetch = original;
      process.env = before;
      await db.end();
    }
  },
);
