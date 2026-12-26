import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { branches } from "../lib/personal";
import { rank } from "../lib/rank";
import { base } from "../lib/model";
import { normalize } from "../lib/content";
import samples from "./samples.json";
import { retrieve, savedVectors } from "../lib/retrieve";
import { indexMissing } from "../lib/embed-posts";
import { encode } from "../lib/encoder";

test("semantic expansion never overrides explicit constraints", () => {
  const post = normalize("Reddit", samples.Reddit[0]);
  const topic = "unmatchedxyz";
  const h = { liked: [], hidden: [], saved: [], authors: [], words: [] };
  const read = (patch: Partial<typeof base>, hide = false) =>
    rank(
      [post],
      { ...base, topics: [topic], ...patch },
      { interests: [], muted: [] },
      { ...h, hidden: hide ? [post.id] : [] },
      Date.now(),
      "personal",
      new Map(),
      {
        topics: new Map([[post.id, { topic, cosine: 0.85 }]]),
        vectors: new Map(),
        taste: new Map(),
      },
    );
  assert.equal(read({}).length, 1);
  assert.equal(read({ strict: true }).length, 0);
  assert.equal(read({ sources: ["X"] }).length, 0);
  assert.equal(read({ required: ["missingxyz"] }).length, 0);
  assert.equal(read({ exclude: [post.author] }).length, 0);
  assert.equal(read({}, true).length, 0);
});
test(
  "verified pgvector retrieval, independent accounts, negative feedback, reset and invalidation",
  { skip: process.env.TEST_GRAPH_DB !== "1" },
  async () => {
    const idA = randomUUID(),
      idB = randomUUID();
    const read = { op: "read", home: true };
    const reader = (id: string) => (body: object) =>
      service(id, body) as Promise<any>;
    const a = reader(idA),
      b = reader(idB);
    try {
      assert.match(
        (await db.query("select current_schema() n")).rows[0].n,
        /^unfeed_graph_/,
      );
      assert.equal(await indexMissing(), 0);
      const v = await encode("open source software");
      assert.equal(v.length, 384);
      assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-5);
      assert.deepEqual(await encode("open source software"), v);
      // Batched topic search must agree with the strongest independent match.
      const topicHits = async (topics: string[]) => {
        const res = await retrieve(
          { ...base, topics },
          [],
          { liked: [], saved: [], hidden: [], authors: [], words: [] },
          false,
          [],
          Date.now(),
          "hybrid",
        );
        return res.dense!.topics;
      };
      const cases = ["indie games", "open source software"];
      const merged = new Map<string, { topic: string; cosine: number }>();
      for (const value of cases) {
        const hits = await topicHits([value]);
        assert.ok(hits.size);
        for (const [id, match] of hits)
          if ((merged.get(id)?.cosine ?? 0) < match.cosine)
            merged.set(id, match);
      }
      assert.deepEqual(await topicHits(cases), merged);
      await b({ op: "settings", patch: { homeHours: 0 } });
      const initial = await b(read);
      assert.ok(initial.semantic && initial.links.some((l: any) => l.semantic));
      await a({
        op: "settings",
        // Exercise the retained graph, including neighbors outside the Home window.
        patch: { homeHours: 0, interests: ["free software contributions"] },
      });
      const result = await a(read);
      assert.ok(result.items.some((r: any) => r.semantic && !r.hits.length));
      assert.ok(
        branches(result.items, result.prefs.interests, true)[0].posts.length,
      );
      assert.deepEqual((await b(read)).prefs.interests, []);
      await a({ op: "settings", patch: { interests: [] } });
      // Independently verify the signed response before reranking can
      // demote the post below the reader limit.
      const pair = initial.links.find((l: any) => l.semantic);
      const example = initial.items.find(
        (r: any) => r.post.id === pair.from,
      ).post;
      const now = Date.now();
      const { dense } = await retrieve(
        base,
        [],
        { liked: [], hidden: [], saved: [], authors: [], words: [] },
        false,
        [{ kind: "less", data: example, updated: new Date(now) }],
        now,
        "hybrid",
      );
      assert.ok((dense?.taste.get(pair.to)?.strength ?? 0) < 0);
      assert.equal(dense?.taste.has(pair.from), false);
      // A seed with just one or two neighbors can correctly push them all
      // beyond the top 60 after a downvote. Exercise the most connected
      // post so both positive and negative evidence are visible.
      const degrees = new Map<string, number>();
      for (const link of initial.links)
        if (link.semantic)
          for (const id of [link.from, link.to])
            degrees.set(id, (degrees.get(id) ?? 0) + 1);
      const [hub] = [...degrees].sort((a, b) => b[1] - a[1])[0];
      const edge = initial.links.find(
        (l: any) => l.semantic && (l.from === hub || l.to === hub),
      );
      const seed = { from: hub, to: edge.from === hub ? edge.to : edge.from };
      // Change a vector in this isolated schema, then verify a warm read
      // never returns data from the old tuple.
      const seedPost = initial.items.find((r: any) => r.post.id === hub).post;
      const saved = async () => (await savedVectors([seedPost]))?.get(hub);
      const original = await saved();
      assert.ok(original && original.length === 384);
      assert.deepEqual(await saved(), original);
      const replace = (v: number[]) =>
        db.query(
          "update post_semantics set embedding=$1::public.vector where post=$2",
          [JSON.stringify(v), hub],
        );
      try {
        await replace(original.map((x) => -x));
        const updated = await saved();
        assert.ok(updated && updated[0] === -original[0]);
        assert.notDeepEqual(updated, original);
      } finally {
        await replace(original);
      }
      assert.deepEqual(await saved(), original);
      const react = {
        op: "react",
        kind: "liked",
        scope: "home",
        id: seed.from,
        on: true,
      };
      await a(react);
      const likes = await a(read);
      assert.ok(likes.items.some((r: any) => r.taste?.strength > 0));
      assert.ok(!JSON.stringify(likes).includes('"embedding"'));
      assert.ok(!(await b(read)).items.some((r: any) => r.taste));
      assert.ok(
        !(
          await a({ op: "read", preview: { ...base, name: "Neutral" } })
        ).items.some((r: any) => r.taste),
      );
      await a({ ...react, kind: "less" });
      const reduced = await a(read);
      assert.ok(reduced.items.some((r: any) => r.taste?.strength < 0));
      assert.ok(!reduced.items.some((r: any) => r.taste?.strength > 0));
      assert.ok(!(await b(read)).items.some((r: any) => r.taste));
      await a({ op: "settings", patch: { paused: true } });
      assert.ok(!(await a(read)).items.some((r: any) => r.taste));
      await a({ op: "settings", patch: { paused: false } });
      await a({ op: "reset", scope: "home" });
      assert.ok(!(await a(read)).items.some((r: any) => r.taste));
      const tx = await db.connect();
      try {
        await tx.query("begin");
        await tx.query("insert into removed(target)values($1)", [seed.from]);
        await tx.query(
          "update posts set data=jsonb_set(data,'{body}',to_jsonb('edited'::text)) where id=$1",
          [seed.to],
        );
        assert.equal(
          (
            await tx.query(
              "select count(*) n from post_semantics where post=any($1)",
              [[seed.from, seed.to]],
            )
          ).rows[0].n,
          0 + "",
        );
      } finally {
        await tx.query("rollback");
        tx.release();
      }
      assert.equal(
        (await db.query("select count(*) n from post_semantics")).rows[0].n,
        (await db.query("select count(*) n from posts")).rows[0].n,
      );
    } finally {
      await db.query("delete from profiles where person=$1", [idA]);
      await db.end();
    }
  },
);
