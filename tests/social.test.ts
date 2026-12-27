import test from "node:test";
import assert from "node:assert/strict";
import { refresh, workerSources, cost } from "../lib/worker";
import { paidSources, endpoint } from "../lib/platforms";
import { db } from "../lib/db";
import samples from "./samples.json";
import contracts from "./contracts.json";

test("paid worker includes only Mindcase sources and honors explicit selection", () => {
  assert.deepEqual(new Set(workerSources()), new Set(paidSources));
  assert.deepEqual(workerSources("Instagram, TikTok,Instagram"), [
    "Instagram",
    "TikTok",
  ]);
  assert.throws(() => workerSources("No adapter"));
  assert.equal(cost("Instagram", 1), 5000);
  assert.equal(cost("TikTok", 1), 2000);
});
test(
  "offline hashtag and keyword jobs validate contracts, reserve once and ingest canonical posts",
  { skip: !process.env.TEST_DB },
  async () => {
    const old = global.fetch;
    const selected = ["Instagram", "TikTok"] as const;
    const sent: string[] = [];
    let drift = false;
    try {
      global.fetch = async (url, init) => {
        const path = String(url).split("/v1/")[1];
        if (path === "balance") return Response.json({ usd_remaining: 20 });
        const s = selected.find((s) => path.startsWith("data/" + endpoint[s]));
        assert.ok(s);
        const details = contracts[endpoint[s] as keyof typeof contracts];
        if (!init?.body)
          return Response.json(
            drift ? { ...details, output_schema: [] } : details,
          );
        assert.deepEqual(JSON.parse(String(init.body)), {
          params:
            s === "Instagram"
              ? { hashtags: "streetart", maxResults: 1 }
              : { searchQueries: "street art", resultsPerPage: 1 },
        });
        const id = new Headers(init.headers).get("Idempotency-Key");
        assert.ok(id);
        sent.push(s);
        return Response.json({
          job_id: id,
          agent: endpoint[s],
          status: "completed",
          data: [samples[s][0]],
          row_count: 1,
          usd_charged: cost(s, 1) / 1e6,
        });
      };
      for (let i = 0; i < 2; i++)
        await refresh("fixture", "street art", "slot", 1, undefined, selected);
      assert.deepEqual(sent, selected);
      const rows = await db.query(
        "select source from posts where run is not null order by source",
      );
      assert.deepEqual(
        rows.rows.map((r) => r.source),
        selected,
      );
      // Simulate a cold refresh so the contract/outage path is exercised.
      await db.query(
        "update runs set created=now()-interval '8 days';update posts set fetched=now()-interval '8 days'",
      );
      drift = true;
      for (const s of selected)
        await assert.rejects(
          refresh("fixture", "street art", "later", 1, undefined, [s]),
          /Review schema/,
        );
      assert.equal(sent.length, 2);
    } finally {
      global.fetch = old;
      await db.end();
    }
  },
);
