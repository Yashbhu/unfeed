import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { refresh, cost } from "../lib/worker";
import { endpoint, defaultSources as sources } from "../lib/content";
import contracts from "./contracts.json";
import samples from "./samples.json";
test(
  "three search contracts, job identity and duplicate schedule",
  { skip: !process.env.TEST_DB },
  async () => {
    const real = global.fetch;
    const ids = new Set<string>();
    try {
      global.fetch = async (url, init) => {
        const path = String(url).split("/v1/")[1];
        if (path === "balance") return Response.json({ usd_remaining: 20 });
        const s = sources.find((s) => path.startsWith("data/" + endpoint[s]))!;
        if (!init?.body)
          return Response.json(
            contracts[endpoint[s] as keyof typeof contracts],
          );
        const key = new Headers(init.headers).get("Idempotency-Key")!;
        assert.ok(key && !ids.has(key));
        ids.add(key);
        assert.deepEqual(JSON.parse(String(init.body)), {
          params: {
            [s === "Reddit" ? "keyword" : "query"]: "technology",
            maxResults: 1,
            ...(s === "Reddit"
              ? { sortBy: "top", timeRange: "week" }
              : s === "YouTube"
                ? {
                    onlyVideosNewerThan: new Date(Date.now() - 30 * 86400000)
                      .toISOString()
                      .slice(0, 10),
                  }
                : {}),
          },
        });
        return Response.json({
          job_id: key,
          agent: endpoint[s],
          status: "completed",
          data: [samples[s][0]],
          row_count: 1,
          usd_charged: cost(s, 1) / 1e6,
        });
      };
      for (let i = 0; i < 2; i++)
        await refresh("test", "technology", "test-run", 1);
      assert.equal(ids.size, 3);
      assert.equal(
        (await db.query("select id from posts where run is not null")).rowCount,
        3,
      );
      // Simulate a cold refresh so the contract/outage path is exercised.
      await db.query(
        "update runs set created=now()-interval '8 days';update posts set fetched=now()-interval '8 days'",
      );
      const mock = global.fetch;
      let failed = 0;
      global.fetch = async (url, init) => {
        if (String(url).includes(endpoint.X) && init?.body) {
          failed++;
          return new Response(null, { status: 503 });
        }
        return mock(url, init);
      };
      await assert.rejects(
        refresh("test", "technology", "outage", 1),
        /unavailable.*X/,
      );
      assert.equal(failed, 1);
      assert.equal(ids.size, 5);
      assert.equal(
        (
          await db.query(
            "select count(*)::int n from runs where status='pending'",
          )
        ).rows[0].n,
        1,
      );
      const pending = (
        await db.query("select id from runs where status='pending'")
      ).rows[0].id;
      await db.query("update runs set job='delayed' where id=$1", [pending]);
      global.fetch = async (url, init) => {
        assert.equal(init?.method, "GET");
        assert.ok(String(url).endsWith("/jobs/delayed/results"));
        return Response.json({
          job_id: "delayed",
          agent: endpoint.X,
          status: "completed",
          row_count: 1,
          data: [samples.X[0]],
          usd_charged: cost("X", 1) / 1e6,
        });
      };
      await refresh("test", "", "", 0, pending);
      assert.equal(
        (
          await db.query(
            "select count(*)::int n from runs where status='completed'",
          )
        ).rows[0].n,
        6,
      );
    } finally {
      global.fetch = real;
      await db.end();
    }
  },
);
