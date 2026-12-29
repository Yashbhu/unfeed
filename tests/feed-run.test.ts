import test from "node:test";
import assert from "node:assert/strict";
import { FeedRun, differentSelection, generatesFeed } from "../lib/feed-run";
import { sources } from "../lib/platforms";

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

test("reordered topics, casing, and unchanged sources are not new builds", () => {
  assert.equal(differentSelection(["Cats", " Art "], ["art", "cats"]), false);
  assert.equal(differentSelection(["X"], ["X", "Reddit"]), true);
});
test("only a new topic or source selection starts a personal feed run", () => {
  const fresh = { interests: [] };
  const first = { interests: ["Pottery"] };
  const chosen = { ...first, platforms: ["Reddit" as const] };
  assert.equal(generatesFeed(fresh, first), true);
  assert.equal(generatesFeed(first, chosen), true);
  assert.equal(
    generatesFeed(first, { ...first, platforms: [...sources] }),
    false,
  );
  assert.equal(generatesFeed(chosen, { interests: [" pottery "] }), false);
  assert.equal(generatesFeed(chosen, chosen), false);
  assert.equal(generatesFeed(chosen, {}), false);
  assert.equal(generatesFeed(chosen, fresh), false);
  assert.equal(generatesFeed({ ...fresh, paused: true }, first), false);
});
test("the deferred SDK receives one genuine build, even if it loads after the posts", () => {
  const calls: string[] = [];
  const script = new EventTarget();
  const env = globalThis as unknown as { document?: unknown; window?: unknown };
  env.document = { getElementById: () => script };
  env.window = {
    mindcase: {
      start: () => calls.push("start"),
      finish: () => calls.push("finish"),
    },
  };
  try {
    const run = new FeedRun();
    run.begin(undefined);
    run.begin(undefined);
    run.result(false, 3);
    assert.deepEqual(calls, []);
    script.dispatchEvent(new Event("load"));
    run.result(false, 2);
    script.dispatchEvent(new Event("load"));
    assert.deepEqual(calls, ["start", "finish"]);
    calls.length = 0;
    const saved = new FeedRun();
    saved.begin(undefined);
    saved.result(false, 0, "saved");
    assert.equal(calls.length, 0);
    script.dispatchEvent(new Event("load"));
    assert.deepEqual(calls, ["start", "finish"]);
    const failed = new FeedRun();
    failed.begin(undefined);
    script.dispatchEvent(new Event("error"));
    failed.result(false, 8);
    script.dispatchEvent(new Event("load"));
    assert.equal(calls.length, 2);
  } finally {
    delete env.document;
    delete env.window;
  }
});

test("a zero-match preview counts locally once, without completing the badge", () => {
  const events: string[] = [];
  const run = new FeedRun((event) => events.push(event));
  run.result(false, 0);
  assert.equal(events.length, 0);
  run.begin({
    start: () => events.push("start"),
    finish: () => events.push("finish"),
  });
  run.result(true, 0);
  run.result(false, -1);
  run.result(false, NaN);
  assert.deepEqual(events, ["start"]);
  run.result(false, 0);
  run.result(false, 0);
  assert.deepEqual(events, ["start", "build_empty"]);
  run.result(false, 2);
  run.result(false, 0);
  assert.deepEqual(events, ["start", "build_empty", "build_matches", "finish"]);
});

test("local build usage works independently of the external badge", () => {
  const events: string[] = [];
  for (const posts of [0, 4]) {
    const run = new FeedRun((event) => events.push(event));
    run.begin(undefined);
    run.result(false, posts);
    run.result(false, posts);
  }
  assert.deepEqual(events, ["build_empty", "build_matches"]);
});

test("a saved empty feed completes its preview once and keeps its true match count", () => {
  const events: string[] = [];
  const run = new FeedRun((event) => events.push(event));
  const badge = {
    start: () => events.push("start"),
    finish: () => events.push("finish"),
  };
  run.result(false, 0, "saved");
  assert.equal(events.length, 0);
  run.begin(badge);
  run.result(true, 0, "saved");
  run.result(false, 0);
  assert.deepEqual(events, ["start", "build_empty"]);
  run.begin(badge);
  run.result(false, 0, "saved");
  run.result(false, 0, "saved");
  run.result(false, 8);
  assert.deepEqual(events, ["start", "build_empty", "finish"]);
});

test("a successful preview and a subsequent publish share a single completion", () => {
  const calls: string[] = [];
  const run = new FeedRun();
  const badge = {
    start: () => calls.push("start"),
    finish: () => calls.push("finish"),
  };
  run.begin(badge);
  run.result(false, 2);
  run.begin(badge);
  run.result(false, 2, "saved");
  assert.deepEqual(calls, ["start", "finish"]);
});
