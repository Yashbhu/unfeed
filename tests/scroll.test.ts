import test from "node:test";
import assert from "node:assert/strict";
import { readingWindow, keepPlace } from "../lib/reading-window";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { base } from "../lib/model";
import { normalize } from "../lib/content";
import samples from "./samples.json";
import type { State } from "../app/home";

test("continuation keeps anchors, takes updated text and drops unauthorized rows", () => {
  assert.deepEqual(
    [1, 20, 60, 61, 120, 201, 1000].map(readingWindow),
    [60, 60, 60, 120, 120, 240, 240],
  );
  const post = (id: string, body = "") => ({ post: { id, body } });
  const { kept, added } = keepPlace(
    [post("a"), post("removed"), post("b")],
    [post("b"), post("c"), post("a", "edit"), post("c")],
  );
  assert.deepEqual(kept, [post("a", "edit"), post("b")]);
  assert.deepEqual(added, [post("c")]);
});

test(
  "scrolling extends the ranked prefix, keeps exclusions and never creates provider work",
  { skip: !process.env.TEST_DB },
  async () => {
    const person = "isolated-reader";
    const read = (patch: object = {}) =>
      service(person, { op: "read", home: true, ...patch }) as Promise<State>;
    const ids = (s: State) => s.items.map((r) => r.post.id);
    const now = Date.now();
    try {
      const sample = normalize("X", samples.X[0]);
      const rows = Array.from({ length: 160 }, (_, i) => ({
        ...sample,
        author: "person" + i,
        creator: "person" + i,
        community: "",
        title: "",
        body:
          (i < 13 ? "knitting " : i === 14 ? "mutedterm " : "") +
          "project" +
          i +
          " ceramic" +
          i +
          " object" +
          i +
          " process" +
          i,
        date: new Date(now - (160 - i) * 10000).toISOString(),
        id: "X:scroll" + i,
        url: "https://example.invalid/" + i,
      }));
      await db.query(
        "insert into posts(id,source,published,data) select item->>'id','X',(item->>'date')::timestamptz,item from jsonb_array_elements($1::jsonb) item",
        [JSON.stringify(rows)],
      );
      await service(person, {
        op: "prefs",
        prefs: {
          interests: ["knitting"],
          platforms: ["X"],
          muted: ["mutedterm"],
        },
      });
      const first = await read();
      assert.equal(first.items.length, 60);
      assert.equal(first.hasMore, true);
      assert.ok(
        first.items
          .slice(0, 13)
          .every((r) => r.hits.includes("knitting") && !r.discovery),
      );
      assert.ok(
        first.items.slice(13).every((r) => r.discovery && r.parts[0] === 0),
      );
      const second = await read({ take: 120, ifVersion: first.syncVersion });
      assert.deepEqual(ids(second).slice(0, 60), ids(first));
      assert.equal(second.items.length, 120);
      assert.ok(second.hasMore);
      assert.ok(second.items[76].xyz);
      const last = await read({ take: 180 });
      assert.deepEqual(ids(last).slice(0, 120), ids(second));
      assert.ok(last.items.length >= 159 && last.items.length < 180);
      assert.equal(last.hasMore, false);
      assert.equal(new Set(ids(last)).size, last.items.length);
      assert.ok(
        last.items.every(
          (r) => r.post.source === "X" && !r.post.body.includes("mutedterm"),
        ),
      );
      assert.equal((await read({ order: "relevance" })).items.length, 13);
      const preview = await read({
        preview: {
          ...base,
          name: "Strict",
          topics: ["knitting"],
          strict: true,
        },
      });
      assert.equal(preview.items.length, 13);
      assert.ok(!preview.items.some((r) => r.discovery));
      await db.query(
        "insert into algorithms(id,owner,config,public) values('tight','owner',$1,true)",
        [{ ...base, name: "Knitting", topics: ["knitting"] }],
      );
      assert.equal((await read({ home: false, id: "tight" })).items.length, 13);
      await assert.rejects(read({ take: 5000 }));
      await db.query("insert into removed(target) values($1)", [
        first.items[0].post.id,
      ]);
      assert.ok(
        !ids(await read({ take: 180 })).includes(first.items[0].post.id),
      );
      assert.equal((await db.query("select 1 from runs")).rowCount, 0);
    } finally {
      await db.end();
    }
  },
);
