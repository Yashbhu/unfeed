import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { refreshGate } from "../lib/reader-refresh";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { base } from "../lib/model";
import { neutralReader, rankingWindow } from "../lib/public-ranks";
import { features } from "../lib/vectors";
import type { State } from "../app/home";

test("activity checks have cooldowns, including return events", () => {
  const due = refreshGate(0);
  assert.equal(due(299999, true), false);
  assert.equal(due(300000, true), true);
  assert.equal(due(300001, true), false);
  assert.equal(due(899999, false), false);
  assert.equal(due(900000, false), true);
});
test("reader constraints opt out, presentation alone does not", () => {
  const initial = { interests: [], muted: [] };
  assert.equal(
    neutralReader({ ...initial, styleRevision: randomUUID() }),
    true,
  );
  for (const prefs of [
    { ...initial, paused: true },
    { ...initial, language: "fr" },
    { ...initial, muted: ["general"] },
    { ...initial, platforms: ["X" as const] },
    { ...initial, interests: ["design"] },
  ])
    assert.equal(neutralReader(prefs), false);
});
test("shared post terms cannot be mutated by another graph", () => {
  const input = { title: "Historical cameras", body: "", community: "" };
  features(input).clear();
  assert.ok(features(input).has("historical"));
  assert.ok(!features({ ...input, title: "Camera lenses" }).has("historical"));
});

test(
  "precompute, simultaneous guests, feedback isolation and corpus invalidation",
  { skip: process.env.TEST_GRAPH_DB !== "1" },
  async () => {
    const original = db.query;
    const clock = Date.now;
    const a = randomUUID(),
      b = randomUUID();
    const read = (id: string, args: object = { home: true }) =>
      service(id, { op: "read", ...args }) as Promise<State>;
    let retrievals = 0;
    try {
      assert.match(
        (await db.query("select current_schema() n")).rows[0].n,
        /^unfeed_graph_/,
      );
      db.query = new Proxy(original, {
        apply(target, that, args) {
          if (String(args[0]).includes("with eligible as not materialized"))
            retrievals++;
          return Reflect.apply(target, that, args);
        },
      });
      const start = clock();
      Date.now = () => start;
      let prepare: (() => Promise<void>) | undefined;
      const directory = (await service(
        a,
        { op: "read", directory: true },
        (job) => {
          prepare = job;
        },
      )) as State;
      assert.ok(directory.entries?.length && !directory.samples);
      assert.ok(prepare);
      await prepare();
      assert.equal(retrievals, 1);
      const first = await read(a);
      const other = await read(b);
      assert.equal(retrievals, 1);
      assert.notEqual(first.syncVersion, other.syncVersion);
      assert.deepEqual(first.items, other.items);
      const post = first.items[0].post.id;
      other.items[0].post.body = "changed locally";
      assert.deepEqual((await read(b)).items, first.items);
      const published = (await service(a, {
        op: "save",
        publish: true,
        config: { ...base, name: "All sources" },
      })) as { id: string };
      const id = published.id;
      const burst = await Promise.all(
        Array.from({ length: 8 }, () => read(randomUUID(), { id })),
      );
      assert.ok(
        burst.every(
          (view) =>
            view.items.length && !view.algos.find((x) => x.id === id)?.mine,
        ),
      );
      assert.equal(retrievals, 2);
      const preview = (await service(b, {
        op: "read",
        id,
        showcase: true,
      })) as { picks: { id: string }[] };
      assert.equal(preview.picks[0].id, burst[0].items[0].post.id);
      assert.equal(retrievals, 2);
      await service(a, {
        op: "save",
        id,
        revision: 1,
        publish: true,
        config: { ...base, name: "X only", sources: ["X"] },
      });
      const updated = await read(b, { id });
      assert.ok(
        updated.items.length &&
          updated.items.every((x) => x.post.source === "X"),
      );
      assert.equal(retrievals, 3);
      await service(a, {
        op: "save",
        id,
        revision: 2,
        publish: false,
        config: { ...base, name: "Private" },
      });
      assert.equal((await read(b, { id })).items.length, 0);
      assert.deepEqual(await service(b, { op: "read", id, showcase: true }), {
        picks: null,
      });
      await service(a, {
        op: "react",
        id: post,
        scope: "home",
        kind: "hidden",
        on: true,
      });
      assert.ok(!(await read(a)).items.some((x) => x.post.id === post));
      assert.deepEqual((await read(b)).items, first.items);
      assert.equal(retrievals, 4);
      await read(b, { preview: { ...base, name: "Draft" } });
      await read(b, { home: true, channel: "X" });
      await read(b, { home: true, order: "latest" });
      assert.equal(retrievals, 7);
      Date.now = () => start + rankingWindow;
      await read(b);
      assert.equal(retrievals, 8);
      await db.query(
        "update post_semantics set embedding=embedding where post=$1",
        [post],
      );
      await read(b);
      assert.equal(retrievals, 9);
      await db.query("insert into removed(target) values($1)", [post]);
      assert.ok(!(await read(b)).items.some((x) => x.post.id === post));
      assert.equal(retrievals, 10);
      assert.ok(
        !(await read(b, { directory: true })).entries?.some(
          (x) => x.id === post,
        ),
      );
    } finally {
      Date.now = clock;
      db.query = original;
      await db.end();
    }
  },
);
