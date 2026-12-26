import { randomBytes, randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { publicScreen } from "../lib/measurement";
import { guides } from "../lib/guides";
import { discoverOrder } from "../lib/market";
import { catalogItems } from "../lib/indexing";
import { base, type Algo } from "../lib/model";
import { pageViewer, allowRequest } from "../lib/limits";
import { personId } from "../lib/person";
import { db } from "../lib/db";
import { service } from "../lib/service";

test("Traffic uses screen names only, even on query-based navigation", () => {
  const screen = (url: string) => {
    const u = new URL(url, "https://unfeed.yaxh.tech");
    return publicScreen(u.pathname, u.searchParams);
  };
  assert.equal(screen("/?view=Explore&topic=private"), "/discover");
  assert.equal(screen("/?feed=private-id#private"), "/feed");
  for (const url of [
    "/?view=Profile",
    "/?view=Login",
    "/?view=Saved",
    "/?auth=failed",
    "/?code=a",
    "/auth/callback",
    "/guides/private",
  ])
    assert.equal(screen(url), null);
  for (const g of guides)
    assert.equal(screen("/guides/" + g.slug), "/guides/" + g.slug);
});
test("Discover data follows visible links and omits private and retired recipes", () => {
  const make = (id: string, props: Partial<Algo> = {}) =>
    ({
      id,
      config: { ...base, name: id },
      updatedAt: 0,
      revision: 1,
      followers: 0,
      parent: null,
      mine: false,
      following: false,
      public: true,
      curator: null,
      ...props,
    }) as Algo;
  const feeds = [
    make("private", { public: false }),
    make("retired", { collection: true, catalogRank: null }),
    make("published"),
  ];
  const ordered = discoverOrder({
    algos: feeds,
    prefs: { interests: [] },
    coverage: [],
    day: 1,
  });
  assert.ok(ordered.every((a) => a.public));
  const items = catalogItems(ordered);
  assert.deepEqual(
    items?.itemListElement.map((i) => i.name),
    ["published"],
  );
  assert.equal(catalogItems([]), undefined);
});
test(
  "Initial render applies session expiry and the API's shared read budget",
  { skip: !process.env.TEST_DB },
  async () => {
    const token = randomBytes(32).toString("hex"),
      person = personId(token),
      user = randomUUID();
    try {
      assert.equal(await pageViewer(token), person);
      await db.query(
        "insert into accounts values ($1,'unfeedreadtest','s','v',now())",
        [user],
      );
      await db.query(
        "insert into sessions values($1,$2,now()+interval '2 minutes')",
        [person, user],
      );
      assert.equal(await pageViewer(token), user);
      const directory = await service(user, { op: "read", directory: true });
      assert.ok("entries" in directory && Array.isArray(directory.entries));
      await db.query("update write_window set hits=99 where person=$1", [
        "read:" + user,
      ]);
      assert.ok(await allowRequest(user, "read"));
      assert.equal(await pageViewer(token), undefined);
      await db.query("update sessions set expires=now() where digest=$1", [
        person,
      ]);
      assert.equal(await pageViewer(token), person);
    } finally {
      await db.end();
    }
  },
);
