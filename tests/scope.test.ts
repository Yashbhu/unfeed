import { original, theme } from "../lib/model";
import { resize, templates, tiles } from "../app/canvas";
import { service } from "../lib/service";
import { db } from "../lib/db";
import test from "node:test";
import assert from "node:assert/strict";
test(
  "intent boundaries, hard filters, library and reset",
  { skip: !process.env.TEST_DB },
  async () => {
    const call = (body: object) => service("test-reader", body) as Promise<any>;
    try {
      const read = { op: "read", home: true };
      for (const canvas of Object.values(templates)) {
        await call({
          op: "prefs",
          prefs: { interests: [], muted: [], theme: { ...original, canvas } },
        });
        assert.deepEqual((await call(read)).prefs.theme.canvas, canvas);
      }
      assert.equal(
        theme.safeParse({
          ...original,
          canvas: { ...templates.Split, Library: templates.Split.Stream },
        }).success,
        false,
      );
      const first = await call(read);
      assert.equal((await call({ ...read, likedOnly: true })).items.length, 0);
      const vector = await db.query(
        "select feed_embedding(to_tsvector('english','indie games')) operator(unfeed_vectors.<->) feed_embedding(to_tsvector('english','games indie')) as distance",
      );
      assert.equal(vector.rows[0].distance, 0);
      assert.ok(first.graph);
      assert.ok(first.links.length > 0);
      for (const edge of first.links) {
        assert.ok(
          edge.terms.length && edge.similarity > 0 && edge.similarity <= 1,
        );
        assert.ok(first.graph[edge.from].includes(edge.to));
      }
      const home = await call({ op: "read", featured: true });
      assert.ok(
        home.algos.some(
          (feed: any) => feed.public && feed.id === home.featured,
        ),
      );
      for (const [id, neighbors] of Object.entries(first.graph) as [
        string,
        string[],
      ][]) {
        assert.ok(neighbors.length <= 3);
        assert.ok(
          neighbors.every(
            (k) =>
              k !== id && first.items.some((item: any) => item.post.id === k),
          ),
        );
      }
      const post = first.items[0].post;
      const newest = await call({ ...read, order: "latest" });
      assert.deepEqual(
        newest.items.map((x: any) => x.post.date),
        newest.items
          .map((x: any) => x.post.date)
          .sort()
          .reverse(),
      );
      const relevant = await call({ ...read, order: "relevance" });
      assert.ok(
        relevant.items.every(
          (x: any) =>
            x.penalty === 0 && x.parts.slice(2).every((v: number) => v === 0),
        ),
      );
      for (const kind of ["liked", "saved"]) {
        const { reader } = await call({
          op: "react",
          id: post.id,
          scope: "home",
          kind,
          on: true,
          reader: { channel: post.source },
        });
        assert.ok(reader.history[kind].includes(post.id));
        assert.deepEqual(
          reader.items.map((row: any) => row.post.id),
          (await call({ ...read, channel: post.source })).items.map(
            (row: any) => row.post.id,
          ),
        );
      }
      const undo = {
        op: "react",
        id: post.id,
        scope: "home",
        kind: "hidden",
        reader: {},
      };
      const hidden = await call({ ...undo, on: true });
      assert.ok(
        !hidden.reader.items.some((row: any) => row.post.id === post.id),
      );
      const visible = await call({ ...undo, on: false });
      assert.ok(!visible.reader.history.hidden.includes(post.id));
      await Promise.all(
        ["liked", "less"].map((kind) =>
          call({ op: "react", id: post.id, scope: "home", kind, on: true }),
        ),
      );
      const votes = (await call(read)).history;
      assert.notEqual(
        votes.liked.includes(post.id),
        votes.less.includes(post.id),
      );
      await call({
        op: "react",
        id: post.id,
        scope: "home",
        kind: "liked",
        on: true,
      });
      assert.equal((await call(read)).history.less.includes(post.id), false);
      const channel = await call({ ...read, channel: post.source });
      assert.ok(
        channel.items.length > 0 &&
          channel.items.every((x: any) => x.post.source === post.source),
      );
      assert.ok(channel.items.some((x: any) => x.evidence?.length));
      const independent = (await service("second-reader", read)) as any;
      assert.ok(
        independent.items.length &&
          independent.items.every((x: any) => !x.evidence?.length),
      );
      assert.deepEqual(independent.signals, []);
      assert.deepEqual((await call({ ...read, order: "latest" })).signals, []);
      await call({
        op: "prefs",
        prefs: { interests: [], muted: [], paused: true },
      });
      assert.deepEqual((await call(read)).signals, []);
      await call({
        op: "prefs",
        prefs: { interests: [], muted: [], paused: false },
      });
      const related = await call({ ...read, likedOnly: true });
      assert.ok(related.items.every((item: any) => item.post.id !== post.id));
      await call({ op: "reset", scope: "personal:liked" });
      assert.ok((await call(read)).history.authors.includes(post.creator));
      const other = await call({ op: "read", id: home.featured });
      assert.equal(other.history.authors.length, 0);
      assert.deepEqual(other.signals, []);
      assert.ok(other.history.saved.includes(post.id));
      await call({
        op: "prefs",
        prefs: { interests: ["Python"], platforms: ["YouTube"], muted: [] },
      });
      const mine = await call(read);
      assert.ok(
        mine.items.length &&
          mine.items.every((x: any) => x.post.source === "YouTube"),
      );
      await call({ op: "reset", scope: "home" });
      assert.equal((await call(read)).history.authors.length, 0);
      assert.deepEqual((await call(read)).signals, []);
      assert.equal((await call({ op: "read", saved: true })).items.length, 1);
      for (const event of ["guest_landing", "guest_build", "guest_matches"]) {
        await call({ op: "event", event, id: home.featured });
        await call({ op: "event", event });
      }
      for (const event of [
        "topic_share",
        "topic_open",
        "topic_matches",
        "picks_open",
        "picks_done",
        "picks_share",
        "picks_visit",
        "picks_start",
        "picks_matches",
      ]) {
        await call({ op: "event", event, id: home.featured });
        await call({ op: "event", event });
      }
      const referrals = await db.query(
        "select feed from metrics where event ~ '^(topic|picks)_'",
      );
      assert.equal(referrals.rows.length, 9);
      assert.ok(referrals.rows.every(({ feed }) => feed === ""));
      const funnel = await db.query(
        "select event,feed from metrics where event like 'guest_%'",
      );
      assert.equal(funnel.rows.length, 3);
      assert.ok(funnel.rows.every(({ feed }) => feed === ""));
      // A guest retries, while a signed-in reader only sees empty results.
      const account = "89f892ef-f771-43d3-b463-226ca3f72440";
      const empty = { op: "event", event: "build_empty" };
      await call({ ...empty, id: home.featured });
      await call(empty);
      await call({ op: "event", event: "build_matches" });
      await service(account, empty);
      const builds = await db.query(
        "select reader,feed,event from metrics where event in ('build_empty','build_matches')",
      );
      assert.equal(builds.rows.length, 3);
      assert.equal(new Set(builds.rows.map((row) => row.reader)).size, 2);
      assert.ok(builds.rows.every(({ feed }) => feed === ""));
      await call({ op: "event", event: "read" });
      await call({ op: "event", event: "read" });
      assert.equal(
        (
          await db.query(
            "select count(*)::int n from metrics where event='read'",
          )
        ).rows[0].n,
        1,
      );
    } finally {
      await db.end();
    }
  },
);

test("border resize shares seams, handles corners and respects minimums", () => {
  const split = templates.Split;
  const wider = resize(split, "Stream", "w", -1, 0);
  assert.deepEqual(wider.Stream, [2, 0, 7, 12]);
  for (const k of ["Library", "Feeds", "Mascot"] as const)
    assert.equal(wider[k][2], 2);
  assert.deepEqual(resize(split, "Library", "se", 1, 1).Library, [0, 0, 4, 4]);
  assert.deepEqual(resize(split, "Feeds", "n", 0, 1).Library, [0, 0, 3, 4]);
  for (const c of Object.values(templates))
    for (const k of tiles)
      if (c[k][2])
        for (const edge of ["n", "s", "w", "e", "nw", "ne", "sw", "se"])
          for (const d of [-12, -1, 1, 12]) {
            const canvas = resize(c, k, edge, d, d);
            assert.ok(theme.safeParse({ ...original, canvas }).success);
          }
});
