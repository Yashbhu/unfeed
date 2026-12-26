import assert from "node:assert/strict";
import test from "node:test";
import { compactResponse } from "../lib/post-transfer";
import { heldPosts } from "../lib/reader-session";
import type { Post } from "../lib/content";

test("post reuse follows current visibility, edits, order and private scores", () => {
  const make = (id: string, body = id) => ({
    post: { id, body } as Post,
    score: 1,
  });
  const previous = { items: [make("removed"), make("same"), make("edited")] };
  const initial = compactResponse(previous, []) as {
    items: { post: Post; postKey: string }[];
  };
  const held = heldPosts(initial.items);
  assert.equal(held.postKeys.length, 3);
  const changed = {
    items: [
      make("new"),
      make("edited", "new text"),
      { ...make("same"), score: 5 },
    ],
  };
  const result = compactResponse({ reader: changed }, held.postKeys) as {
    reader: typeof changed;
  };
  assert.equal(Object.hasOwn(result.reader.items[2], "post"), false);
  assert.ok(result.reader.items[1].post);
  assert.equal(result.reader.items[0].post.id, "new");
  assert.throws(() => heldPosts().restore(result.reader.items));
  held.restore(result.reader.items);
  assert.equal(result.reader.items[2].post, initial.items[1].post);
  assert.deepEqual(
    result.reader.items.map(({ post, score }) => ({ post, score })),
    changed.items,
  );
  assert.deepEqual(
    previous.items.map((row) => row.post.id),
    ["removed", "same", "edited"],
  );
  assert.equal(compactResponse(changed, undefined), changed);
  assert.equal(compactResponse(changed, Array(61).fill("x")), changed);
  assert.deepEqual(compactResponse({ unchanged: true }, held.postKeys), {
    unchanged: true,
  });
});
