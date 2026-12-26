import test from "node:test";
import assert from "node:assert/strict";
import { FeedRun } from "../lib/feed-run";

test("a single build can rerank, retry an empty result and only finish once", () => {
  const calls: string[] = [];
  const badge = {
    start: () => calls.push("start"),
    finish: () => calls.push("finish"),
  };
  const run = new FeedRun();
  run.result(false, 4);
  assert.deepEqual(calls, []);
  run.begin(badge);
  run.result(true, 10);
  run.begin(badge);
  run.result(false, 0);
  assert.deepEqual(calls, ["start"]);
  run.result(false, 1);
  run.result(false, 3);
  run.begin(badge);
  assert.deepEqual(calls, ["start", "finish"]);
  const remix = new FeedRun();
  remix.begin(badge);
  remix.result(false, 2);
  assert.deepEqual(calls, ["start", "finish", "start", "finish"]);
});

test("disabled and failing SDKs cannot block generation or produce orphan finishes", () => {
  const run = new FeedRun();
  run.begin(undefined);
  let attempts = 0;
  run.begin({
    start: () => {
      throw Error("unavailable");
    },
    finish: () => attempts++,
  });
  run.result(false, 3);
  assert.equal(attempts, 0);
  run.begin({
    start: () => {},
    finish: () => {
      attempts++;
      throw Error("unavailable");
    },
  });
  run.result(false, 3);
  run.result(false, 3);
  assert.equal(attempts, 1);
});
