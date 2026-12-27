import { strict as assert } from "node:assert";
import test from "node:test";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { viewKey } from "../lib/reader-session";

test("Liked, Saved and Similar never share a cached response", () => {
  assert.equal(
    new Set(["Liked", "Saved", "Similar", "Home"].map((p) => viewKey(p))).size,
    4,
  );
});

test(
  "liked originals survive navigation, personalization off and muted sources, with private cross-feed deduplication",
  { skip: !process.env.TEST_DB },
  async () => {
    const read = { op: "read", likedPosts: true };
    const person = "like-reader";
    const call = (b: object, who = person) => service(who, b) as Promise<any>;
    const mark = (id: string, scope: string, kind = "liked", on = true) =>
      call({ op: "react", id, kind, scope, on });
    const ids = (x: { items: { post: { id: string } }[] }) =>
      x.items.map((x) => x.post.id);
    try {
      const [a, b, c] = ids(await call({ op: "read", home: true }));
      assert.ok(a && b && c);
      assert.deepEqual(ids(await call(read)), []);
      await mark(a, "feed-one");
      await mark(a, "home");
      await mark(b, "feed-two");
      await mark(c, "preview");
      await mark(a, "library", "saved");
      await call({
        op: "prefs",
        prefs: { interests: [], paused: true, muted: [], platforms: ["X"] },
      });
      const result = await call(read);
      assert.deepEqual(ids(result), [b, a]);
      assert.deepEqual(result.history.liked, [b, a]);
      assert.deepEqual(result.history.saved, [a]);
      assert.deepEqual(ids(await call(read, "another-reader")), []);
      assert.deepEqual(
        ids(await call({ op: "read", home: true, likedOnly: true })),
        [],
      );
      await mark(a, "library", "liked", false);
      assert.deepEqual(ids(await call(read)), [b]);
      assert.deepEqual(ids(await call({ op: "read", saved: true })), [a]);
      await mark(b, "feed-two", "less");
      assert.deepEqual(ids(await call(read)), []);
      await mark(c, "home");
      await db.query("insert into removed(target) values($1)", [c]);
      assert.deepEqual(ids(await call(read)), []);
    } finally {
      await db.end();
    }
  },
);
