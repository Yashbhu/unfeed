import assert from "node:assert/strict";
import { test } from "node:test";
import { db, runtimeUrl } from "../lib/db";
import { service } from "../lib/service";
import { base } from "../lib/model";
import {
  compileRule,
  withWeight,
  defaults,
  feedbackWeight,
  tuningSchema,
  type Tuning,
} from "../lib/tuning";
import { rank } from "../lib/rank";
import { normalize } from "../lib/content";
import samples from "./samples.json";
test("Production fails closed without a restricted URL", () => {
  const env = {
    NODE_ENV: "test",
    VERCEL_ENV: "production",
    DATABASE_URL: "postgres://owner@localhost/db",
  } as NodeJS.ProcessEnv;
  assert.throws(() => runtimeUrl(env));
  assert.throws(() =>
    runtimeUrl({ ...env, UNFEED_WEB_DATABASE_URL: env.DATABASE_URL }),
  );
});
test("Formula grammar is bounded and isolated from JavaScript", () => {
  assert.equal(
    compileRule("10 * (1 - affinity) + 2 * quality")([0, 0, 0.2, 0.5, 0]),
    9,
  );
  assert.equal(compileRule("100 * relevance")([0.9, 0, 0, 0, 0]), 25);
  for (const rule of [
    "5",
    "1 / 0",
    "this.constructor",
    "Math.random()",
    "2 +",
    "relevance+Infinity",
    "quality ** 2",
    "x",
    "-".repeat(30) + "relevance",
    "engagement+".repeat(32) + "5",
  ])
    assert.throws(() => tuningSchema.parse({ ...defaults, rule }));
  assert.throws(() =>
    tuningSchema.parse({ ...defaults, weights: [0, 0, 0, 0, 0] }),
  );
  assert.throws(() =>
    tuningSchema.parse({ ...defaults, sourceBias: { other: 7 } }),
  );
  assert.equal(
    feedbackWeight("less", 86400000, {
      ...defaults,
      halfLife: 1,
      negative: 200,
    }),
    -1,
  );
  assert.equal(feedbackWeight("less", 0, { ...defaults, negative: 0 }), 0);
});
test("Source and topic shifts, creator caps and semantic cutoffs apply only to eligible ranked posts", () => {
  const r = normalize("Reddit", samples.Reddit[0]);
  const posts = ["one", "two", "three"].map((id, i) => ({
    ...r,
    id,
    body: "",
    title: id + " music",
    creator: i === 2 ? "b" : "a",
  }));
  const read = (
    t: Tuning,
    order: "personal" | "latest" = "personal",
    topics: string[] = [],
  ) =>
    rank(
      posts,
      { ...base, topics },
      { interests: [], muted: ["three"] },
      { liked: [], hidden: [], saved: [], authors: [], words: [] },
      Date.now(),
      order,
      new Map(),
      {
        topics: new Map([["two", { topic: "violin", cosine: 0.55 }]]),
        vectors: new Map(),
        taste: new Map(),
      },
      undefined,
      t,
    );
  const tuned = {
    ...defaults,
    sourceBias: { Reddit: 5 },
    creatorLimit: 1,
    topics: [{ label: "two", points: 9 }],
  };
  assert.equal(read(tuned).length, 1);
  assert.equal(read(tuned)[0].post.id, "two");
  assert.equal(read(tuned)[0].adjustments.source, 5);
  assert.equal(read(tuned, "latest").length, 2);
  assert.equal(read(tuned, "personal", ["violin"]).length, 1);
  assert.equal(
    read({ ...tuned, similarity: 70 }, "personal", ["violin"]).length,
    0,
  );
});
test(
  "Preview stays private and non-mutating, save reproduces it and leaves shared recipes alone",
  { skip: !process.env.TEST_DB },
  async () => {
    const a = (x: object) => service("test-tune", x) as Promise<any>;
    const read = { op: "read", home: true },
      ids = (r: any) => r.items.map((i: any) => i.post.id);
    const draft = {
      influence: "strong",
      tuning: {
        ...defaults,
        diversity: 0,
        weights: [38, 95, 29, 10, 5],
        sourceBias: { YouTube: 20, Reddit: -20 },
        rule: "15 * quality",
      },
    };
    try {
      const prior = await a(read);
      const { id } = await a({
        op: "save",
        publish: true,
        config: { ...base, name: "Shared" },
      });
      const recipe = { op: "read", id },
        before = await a(recipe);
      const comparison = await a({ op: "compare", draft });
      const first = comparison.before.rows[0];
      assert.equal(first.url, prior.items[0].post.url);
      // The earlier read has a slightly different freshness timestamp.
      assert.equal(first.breakdown.parts.length, 5);
      assert.deepEqual(
        first.breakdown.parts.slice(2),
        prior.items[0].parts.slice(2),
      );
      assert.equal(first.breakdown.parts[0], prior.items[0].parts[0]);
      assert.ok(
        Math.abs(first.breakdown.parts[1] - prior.items[0].parts[1]) < 0.01,
      );
      assert.equal(
        first.breakdown.score - first.breakdown.penalty,
        first.score,
      );
      assert.deepEqual(
        comparison.before.rows.map((p: any) => p.id),
        ids(prior),
      );
      assert.equal((await a(read)).prefs.tuning, undefined);
      await a({ op: "settings", patch: draft });
      await a({ op: "settings", patch: { muted: ["xyznomatch"] } });
      const after = await a(read);
      assert.deepEqual(after.prefs.tuning, draft.tuning);
      assert.deepEqual(
        ids(after),
        comparison.after.rows.map((p: any) => p.id),
      );
      assert.ok(after.items[0].adjustments.rule > 0);
      assert.deepEqual(ids(await a(recipe)), ids(before));
      assert.deepEqual(ids(await service("test-control", read)), ids(prior));
      await assert.rejects(() =>
        a({
          op: "settings",
          patch: { tuning: { ...defaults, rule: "window()" } },
        }),
      );
    } finally {
      await db.end();
    }
  },
);

test("each slider keeps the other four settings and preserves raw values", () => {
  for (const weights of [
    defaults.weights,
    [45, 100, 10, 15, 5],
    [0, 0, 0, 0, 1],
    [100, 100, 100, 100, 100],
  ] as Tuning["weights"][]) {
    const original = [...weights];
    for (let i = 0; i < weights.length; i++) {
      for (const v of [0, 1, 9, 57, 99, 100]) {
        const next = withWeight(weights, i, v);
        assert.deepEqual(
          next,
          original.map((w, j) => (j === i ? v : w)),
        );
        assert.deepEqual(weights, original);
        assert.equal(
          tuningSchema.safeParse({ ...defaults, weights: next }).success,
          next.some(Boolean),
        );
      }
    }
  }
});
