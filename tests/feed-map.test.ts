import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FeedMap } from "../app/feed-map";
import { base, type Algo } from "../lib/model";

import { discover, type Entry } from "../lib/discovery";
function entry(i: number, collection = true): Algo {
  return {
    id: "map-" + i,
    collection,
    config: { ...base, name: "Choice " + i },
    updatedAt: 0,
    mine: false,
    public: true,
    following: false,
    followers: 0,
    curator: null,
    parent: null,
    revision: 1,
  };
}
test("Every public feed gets a direct link, including community algorithms", () => {
  const feeds = [
    entry(30, false),
    ...Array.from({ length: 19 }, (_, i) => entry(i)),
    { ...entry(88), public: false },
  ];
  const html = renderToStaticMarkup(
    createElement(FeedMap, { feeds, entries: [], samples: false, create() {} }),
  );
  for (const feed of feeds.filter((a) => a.public))
    assert.ok(html.includes('href="/?feed=' + feed.id + '"'));
  assert.equal(html.match(/\?feed=/g)?.length, 20);
  assert.doesNotMatch(html, /map-88|Choice 88|More picks/);
});
test("A creator is scoped by platform and real communities and posts are searchable", () => {
  const post: Entry = {
    id: "a",
    source: "Reddit",
    author: "Lena",
    creator: "123",
    community: "r/photography",
    excerpt: "Blue hour on film",
    url: "https://www.reddit.com/",
  };
  const rows = [
    post,
    { ...post, id: "b", excerpt: "Street photography" },
    { ...post, id: "c", community: "", source: "YouTube" as const },
  ];
  const all = discover([entry(1)], rows, "");
  assert.equal(all.Creators.length, 2);
  assert.equal(all.Communities.length, 1);
  assert.equal(all.Communities[0].posts.length, 2);
  assert.deepEqual(
    discover([], rows, "LENA film").Posts.map((p) => p.id),
    ["a", "c"],
  );
  assert.deepEqual(discover([], rows, "missing").Communities, []);
});
test(
  "Discovery skips samples, unconfirmed imports and removed posts",
  { skip: !process.env.TEST_DB },
  async () => {
    const { service } = await import("../lib/service");
    const { db } = await import("../lib/db");
    const read = async () =>
      (await service("guest", { op: "read", directory: true })) as {
        entries: Entry[];
      };
    try {
      assert.deepEqual((await read()).entries, []);
      const post = (
        await db.query("select id,source from posts order by id limit 1")
      ).rows[0];
      const run = (
        await db.query(
          "insert into runs (id,slot,source,query,reserved,status) values(gen_random_uuid(),'directory',$1,'sample',0,'pending') returning id",
          [post.source],
        )
      ).rows[0].id;
      await db.query("update posts set run=$1 where id=$2", [run, post.id]);
      assert.deepEqual((await read()).entries, []);
      await db.query(
        "update runs set status='completed',job='offline-test' where id=$1",
        [run],
      );
      assert.deepEqual(
        (await read()).entries.map((x) => x.id),
        [post.id],
      );
      await db.query("insert into removed(target) values ($1)", [post.id]);
      assert.deepEqual((await read()).entries, []);
    } finally {
      await db.end();
    }
  },
);
