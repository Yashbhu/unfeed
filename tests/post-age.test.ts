import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { State } from "../app/home";
import { db } from "../lib/db";
import { base, preferences } from "../lib/model";
import { neutralReader, rankingWindow } from "../lib/public-ranks";
import { service } from "../lib/service";
import { initialMix, mixRule, recentExamples } from "../lib/tour";

test("new mixes start recent while existing recipes retain their dates", () => {
  assert.equal(mixRule(initialMix, ["X"]).windowHours, 168);
  assert.equal(base.windowHours, 0);
  const now = Date.now();
  const examples = [1, 9].map((days) => ({
    id: String(days),
    source: "X" as const,
    date: new Date(now - days * 86400000).toISOString(),
    author: "",
    creator: "",
    community: "",
    excerpt: "",
    url: "",
  }));
  assert.deepEqual(recentExamples(examples, now), [examples[0]]);
  assert.deepEqual(recentExamples(examples, now, 0), examples);
  const prefs = { interests: [], muted: [] };
  assert.equal(neutralReader({ ...prefs, homeHours: 0 }), false);
  assert.equal(neutralReader({ ...prefs, homeHours: 168 }), true);
  assert.equal(
    preferences.safeParse({ ...prefs, homeHours: -1 }).success,
    false,
  );
});

test(
  "Home filters original publication dates, expires cached posts and keeps private date choices",
  { skip: !process.env.TEST_DB },
  async () => {
    const clock = Date.now;
    const at = Math.floor(clock() / rankingWindow) * rankingWindow + 5000;
    const a = randomUUID(),
      b = randomUUID(),
      run = randomUUID();
    const home = (person: string, opts: object = {}) =>
      service(person, { op: "read", home: true, ...opts }) as Promise<State>;
    const ids = (state: State) => state.items.map((i) => i.post.id).sort();
    const choose = async (homeHours: number) =>
      (
        (await service(a, {
          op: "settings",
          patch: { homeHours },
          reader: { order: "latest" },
        })) as { reader: State }
      ).reader;
    try {
      assert.match(
        (await db.query("select current_schema() n")).rows[0].n,
        /^unfeed_test_/,
      );
      Date.now = () => at;
      // Imported together. Only the original publication times differ.
      await db.query(
        "insert into runs(id,slot,source,query,reserved,status,job) values($1,'age-test','X','fixture',0,'completed','test-only')",
        [run],
      );
      for (const [id, age, body] of [
        ["fresh", 1, "A bee visits the cherry blossom garden."],
        ["edge", 168, "Building a camera from recycled cardboard."],
        ["older", 216, "Astronomers record solar flare activity."],
        ["archive", 36000, "A rare handwritten recipe for bread."],
      ] as const) {
        const date = new Date(at - age * 3600000).toISOString();
        const post = {
          id,
          date,
          source: "X",
          url: "https://example.invalid/" + id,
          author: id,
          creator: id,
          title: "",
          body,
          community: "",
          likes: 1,
          comments: 1,
          views: 0,
          shares: 0,
        };
        await db.query(
          "insert into posts(id,source,published,data,run) values($1,'X',$2,$3,$4)",
          [id, date, post, run],
        );
      }
      const initial = await home(a);
      assert.equal(initial.samples, false);
      assert.deepEqual(ids(initial), ["edge", "fresh"]);
      assert.deepEqual(ids(await home(b)), ids(initial));
      assert.ok(initial.syncVersion);
      Date.now = () => at + 10;
      assert.deepEqual(ids(await home(a, { ifVersion: initial.syncVersion })), [
        "fresh",
      ]);
      assert.deepEqual(ids(await home(b)), ["fresh"]);
      assert.deepEqual(ids(await choose(720)), ["edge", "fresh", "older"]);
      assert.deepEqual(ids(await choose(0)), [
        "archive",
        "edge",
        "fresh",
        "older",
      ]);
      assert.deepEqual(ids(await home(a, { channel: "X" })), [
        "archive",
        "edge",
        "fresh",
        "older",
      ]);
      assert.deepEqual(ids(await home(b)), ["fresh"]);
      await service(a, { op: "react", id: "archive", kind: "saved", on: true });
      assert.deepEqual(ids(await choose(24)), ["fresh"]);
      assert.equal((await home(a)).prefs.homeHours, 24);
      // A first read saves only the supplied topics and returns the same
      // personal ranking that this guest sees on a subsequent full reload.
      await service(a, {
        op: "settings",
        patch: { muted: ["ads"], platforms: ["X"] },
      });
      const { reader } = (await service(a, {
        op: "settings",
        patch: { interests: ["garden"] },
        reader: { order: "personal", take: 60 },
      })) as { reader: State };
      assert.deepEqual(ids(reader), ["fresh"]);
      assert.deepEqual(reader.prefs.interests, ["garden"]);
      assert.equal(reader.prefs.homeHours, 24);
      assert.deepEqual(reader.prefs.muted, ["ads"]);
      assert.deepEqual(reader.prefs.platforms, ["X"]);
      assert.deepEqual((await home(a)).prefs, reader.prefs);
      assert.deepEqual(ids(await home(a)), ids(reader));
      assert.deepEqual((await home(b)).prefs.interests, []);
      assert.deepEqual(
        ids((await service(a, { op: "read", saved: true })) as State),
        ["archive"],
      );
      Date.now = () => at + 2 * 86400000;
      assert.deepEqual(ids(await home(a)), []);
    } finally {
      Date.now = clock;
      await db.end();
    }
  },
);
