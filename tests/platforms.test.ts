import test from "node:test";
import assert from "node:assert/strict";
import { normalize, availableSources, type Source } from "../lib/content";
import { platforms } from "../lib/platforms";
import { db } from "../lib/db";
import { refresh, cost, checkContract, workerSources } from "../lib/worker";
import { rank } from "../lib/rank";
import { base } from "../lib/model";
const date = "2024-01-01T10:30:00.000Z";
// Synthetic shape checks only. This file is excluded from deployment.
const fixtures = {
  LinkedIn: {
    postId: "12345678912345",
    postUrl:
      "https://www.linkedin.com/feed/update/urn:li:activity:12345678912345/",
    authorName: "Demo",
    authorUrl: "https://www.linkedin.com/in/tester/",
    postText: "Testing",
    postedDate: date,
  },
  Threads: {
    postUrl: "https://www.threads.com/@demo/post/Qwerty",
    authorUsername: "demo",
    posted: date,
    text: "Text",
  },
  "Hacker News": {
    hnId: "456",
    hnUrl: "https://news.ycombinator.com/item?id=456",
    title: "News",
    posted: date,
    author: "demo",
  },
  Medium: {
    postId: "abc012345678",
    postUrl: "https://medium.com/@tester/check-abc012345678",
    title: "Example",
    postedDate: date,
    authorHandle: "tester",
    memberOnly: false,
    authorName: "Tester",
  },
  Telegram: {
    postUrl: "https://t.me/testchannel/52",
    postId: "52",
    channelHandle: "testchannel",
    text: "Text",
    postedAt: date,
  },
};
function mockSchema(s: keyof typeof fixtures) {
  const x = platforms[s];
  return {
    group: x.endpoint.split("/")[0],
    slug: x.endpoint.split("/")[1],
    billing_model: "per_record",
    price_per_record: x.price / 1e6,
    parameters: {
      [x.field]: { type: x.array ? "array" : "string" },
      maxResults: { limit: "results", type: "integer" },
    },
    input_modes: x.singleMode
      ? null
      : [
          {
            fields: [x.field],
            optional: ["maxResults"],
            price_per_page: s === "LinkedIn" ? 0.001 : 0,
            flat: s === "LinkedIn",
          },
        ],
    output_schema: x.required!.map((apiField) => ({ apiField })),
  };
}
for (const s of Object.keys(fixtures) as (keyof typeof fixtures)[])
  test(
    s + " validates canonical links and fails closed on contract drift",
    () => {
      const value = normalize(s, fixtures[s]);
      assert.equal(value.source, s);
      assert.equal(value.date, date);
      assert.throws(() =>
        normalize(s, {
          ...fixtures[s],
          postUrl: "https://wrong.invalid/a",
          hnUrl: "https://evil.invalid",
        }),
      );
      const x = platforms[s];
      assert.equal(cost(s, 1), x.price + x.fee);
      const contract = mockSchema(s);
      checkContract(s, contract);
      assert.throws(() =>
        checkContract(s, { ...contract, price_per_record: 0.5 }),
      );
      assert.throws(() => checkContract(s, { ...contract, output_schema: [] }));
      assert.throws(() =>
        checkContract(s, {
          ...contract,
          input_modes: [
            ...(contract.input_modes ?? []),
            ...(contract.input_modes ?? []),
          ],
        }),
      );
    },
  );
test("coverage, worker defaults and eligibility are separate", () => {
  assert.deepEqual(
    availableSources([
      { source: "Telegram", total: 0, fetched: date },
      { source: "LinkedIn", total: 5, fetched: date },
    ]),
    ["LinkedIn"],
  );
  assert.throws(() =>
    normalize("Medium", { ...fixtures.Medium, memberOnly: true }),
  );
  assert.deepEqual(workerSources(), workerSources("all"));
  assert.throws(() =>
    normalize("LinkedIn", { ...fixtures.LinkedIn, postId: "1234567890" }),
  );
  assert.throws(() =>
    normalize("Telegram", { ...fixtures.Telegram, channelHandle: "other" }),
  );
});
test("ranked first screen balances nearby scores without overriding filters or chronology", () => {
  const posts = (["X", "X", "X", "YouTube", "Reddit"] as Source[]).map(
    (source, i) => ({
      ...normalize("Threads", fixtures.Threads),
      source,
      id: source + i,
      creator: "author" + i,
      body: "testing " + i,
      date: new Date(Date.parse(date) - i * 3600000).toISOString(),
    }),
  );
  const history = { authors: [], hidden: [], liked: [], saved: [], words: [] };
  const score = (cfg = base, mode: "personal" | "latest" = "personal") =>
    rank(
      posts,
      cfg,
      { interests: [], muted: [] },
      history,
      Date.parse(date),
      mode,
    );
  assert.equal(
    new Set(
      score()
        .slice(0, 3)
        .map((i) => i.post.source),
    ).size,
    3,
  );
  assert.deepEqual(
    score(base, "latest").map((i) => i.post.id),
    posts.map((i) => i.id),
  );
  assert.ok(
    score({ ...base, sources: ["X"] }).every((i) => i.post.source === "X"),
  );
  assert.ok(
    score({ ...base, diversity: 0 }).every((i) => i.sourcePenalty === 0),
  );
});

test(
  "opt-in imports use bounded requests and idempotent receipts, without contacting a provider",
  { skip: !process.env.TEST_DB },
  async () => {
    const savedFetch = global.fetch,
      budget = process.env.UNFEED_DAILY_MICROS;
    const selected = Object.keys(fixtures) as (keyof typeof fixtures)[];
    const sent: string[] = [];
    let requests = 0;
    try {
      global.fetch = async (url, init) => {
        requests++;
        const path = String(url).split("/v1/")[1];
        if (path === "balance") return Response.json({ usd_remaining: 20 });
        const s = selected.find((s) =>
          path.startsWith("data/" + platforms[s].endpoint),
        );
        assert.ok(s);
        const config = platforms[s];
        if (!init?.body) return Response.json(mockSchema(s));
        const id = new Headers(init.headers).get("Idempotency-Key");
        assert.ok(id);
        const body = JSON.parse(String(init.body));
        const search =
          s === "Hacker News"
            ? { query: "studio" }
            : s === "LinkedIn"
              ? { queries: "studio" }
              : { queries: ["studio"] };
        assert.deepEqual(body.params, { ...search, maxResults: 1 });
        sent.push(s);
        return Response.json({
          job_id: id,
          agent: config.endpoint,
          status: "completed",
          data: [fixtures[s]],
          row_count: 1,
          usd_charged: cost(s, 1) / 1e6,
        });
      };
      process.env.UNFEED_DAILY_MICROS = "0";
      await assert.rejects(
        refresh("fixture", "studio", "offline", 1, undefined, selected),
        /disabled/,
      );
      assert.equal(requests, 0);
      process.env.UNFEED_DAILY_MICROS = "250000";
      for (let i = 0; i < 2; i++)
        await refresh("fixture", "studio", "offline", 1, undefined, selected);
      assert.deepEqual(sent, selected);
      const { rows } = await db.query(
        "select p.id,p.source,p.data->>'url' url from posts p join runs r on p.run=r.id where r.status='completed' and r.job is not null and p.source=r.source",
      );
      assert.equal(rows.length, selected.length);
      for (const s of selected) {
        const post = normalize(s, fixtures[s]);
        assert.deepEqual(
          rows.find((row) => row.source === s),
          { id: post.id, source: s, url: post.url },
        );
      }
    } finally {
      global.fetch = savedFetch;
      if (budget === undefined) delete process.env.UNFEED_DAILY_MICROS;
      else process.env.UNFEED_DAILY_MICROS = budget;
      await db.end();
    }
  },
);
