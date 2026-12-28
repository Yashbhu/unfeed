import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { sharedRefresh, reportUsage } from "../lib/shared-refresh";
import { endpoint } from "../lib/content";
import contracts from "./contracts.json";
import samples from "./samples.json";
import { cost } from "../lib/worker";
test(
  "shared refresh respects budget, approved topics and 24 hour reuse without reader demand",
  { skip: !process.env.TEST_DB },
  async () => {
    const original = global.fetch;
    const run = (topic = "open source") =>
      sharedRefresh("mock", [topic], ["X"], 3, {});
    let requests = 0;
    try {
      global.fetch = async (url, init) => {
        requests++;
        const path = String(url).split("/v1/")[1];
        if (path === "balance") return Response.json({ usd_remaining: 5 });
        if (path === "data/" + endpoint.X)
          return Response.json(contracts[endpoint.X as keyof typeof contracts]);
        assert.equal(path, "data/" + endpoint.X + "/run?wait=true");
        assert.equal(JSON.parse(String(init?.body)).params.maxResults, 3);
        return Response.json({
          job_id: "shared1",
          agent: endpoint.X,
          status: "completed",
          row_count: 1,
          usd_charged: cost("X", 1) / 1e6,
          data: [
            {
              ...samples.X[0],
              postedDate: new Date(Date.now() - 60000).toISOString(),
              tweetText: "A new open source release",
            },
          ],
        });
      };
      process.env.UNFEED_DAILY_MICROS = "0";
      await run();
      process.env.UNFEED_DAILY_MICROS = "250000";
      await run("unapproved");
      assert.equal(requests, 0);
      await run();
      assert.equal(requests, 3);
      await db.query(
        "update runs set created=now()-interval '6 hours',slot='previousX' where provider='mindcase'",
      );
      await run();
      assert.equal(requests, 3);
      const [usage] = await reportUsage();
      assert.equal(Number(usage.completed), 1);
      assert.equal(Number(usage.reported_usd), cost("X", 1) / 1e6);
    } finally {
      global.fetch = original;
      await db.end();
    }
  },
);
