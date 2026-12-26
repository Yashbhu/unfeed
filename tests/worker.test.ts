import { cost, reserve, refresh } from "../lib/worker";
import { db } from "../lib/db";
import assert from "node:assert/strict";
import test from "node:test";
test("maximum reservation includes flat fees", () => {
  assert.equal(cost("Reddit", 15) + cost("YouTube", 15) + cost("X", 15), 92000);
  assert.throws(() => cost("X", 0));
  assert.throws(() => cost("X", 21));
});
test(
  "concurrent reservations, cap and schema drift",
  { skip: !process.env.TEST_DB },
  async () => {
    try {
      delete process.env.UNFEED_DAILY_MICROS;
      assert.equal(await reserve("X", "test", 1, "testdefault"), undefined);
      process.env.UNFEED_DAILY_MICROS = "0";
      assert.equal(await reserve("X", "test", 1, "testclosed"), undefined);
      process.env.UNFEED_DAILY_MICROS = "250000";
      const results = await Promise.all(
        Array.from({ length: 7 }, (_, i) =>
          reserve(
            "Reddit",
            "test" + Math.max(0, i - 1),
            20,
            "test" + Math.max(0, i - 1),
          ),
        ),
      );
      assert.equal(results.filter(Boolean).length, 2);
      let calls = 0;
      global.fetch = async () => {
        calls++;
        return Response.json({
          usd_remaining: 20,
          input_modes: [],
          parameters: {},
          billing_model: "new",
        });
      };
      await assert.rejects(() => refresh("test", "test", "test", 1), /price/);
      assert.equal(calls, 2);
    } finally {
      await db.query("delete from runs where slot like 'test%'");
      await db.end();
    }
  },
);
