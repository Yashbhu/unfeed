import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { base } from "../lib/model";
import { rank } from "../lib/rank";
import { expand, topicEvidence } from "../lib/topics";
import { emptyHistory } from "../lib/feed-ranking";
import { topicItems } from "../lib/topic-feeds";
import { discover } from "../lib/discovery";
import { verifiedReceipt } from "../lib/provenance";
import { workerSources } from "../lib/worker";
import type { Post } from "../lib/content";
const post = (title: string, n: number): Post => ({
  source: "Reddit",
  title,
  body: "",
  community: "",
  id: "Reddit:" + n,
  creator: "maker" + n,
  author: "Maker",
  likes: 0,
  comments: 0,
  views: 0,
  shares: 0,
  date: new Date(2025, 2, 1).toISOString(),
  url: "https://www.reddit.com/",
});
const empty = { muted: [], interests: [] };
test("short topics, variants and content evidence agree without incidental matches", () => {
  for (const [title, expected] of [
    ["The Arts", true],
    ["Party starts", false],
    ["State of the art research", false],
    ["https://example.org/art", false],
    ["#Art", true],
  ] as const) {
    const p = { ...post(title, 1), author: "Art studios" };
    assert.equal(topicEvidence(p, "art"), expected);
    assert.equal(
      !!rank(
        [p],
        { ...base, topics: ["art"] },
        empty,
        emptyHistory(),
        Date.now(),
      ).length,
      expected,
    );
    assert.equal(
      !!discover([], [{ ...p, excerpt: title }], "art").Posts.length,
      expected,
    );
  }
  assert.ok(expand(["cherry"]).includes("cherries"));
  assert.ok(expand(["arts"]).includes("art"));
  assert.ok(expand(["open source"]).includes("opensource"));
  assert.throws(() => workerSources("Wikimedia Commons"));
});
test("related phrases need independent evidence and preserve explicit filters", () => {
  const rows = [
    post("Ceramics glazing masterclass", 1),
    post("Glazing handmade ceramics", 2),
    post("Glazing workshop", 3),
    ...Array.from({ length: 12 }, (_, i) => post("Other " + i, 5 + i)),
  ];
  const find = (data: Post[], strict = false, muted: string[] = []) =>
    rank(
      data,
      { ...base, strict, topics: ["ceramics"] },
      { ...empty, muted },
      emptyHistory(),
      Date.now(),
    ).find((r) => r.post.id === rows[2].id);
  assert.deepEqual(find(rows)?.linkedTerms, ["ceramics"]);
  assert.ok(!find(rows, true));
  assert.ok(!find(rows, false, ["glazing"]));
  assert.ok(!find(rows.slice(1)));
});
test("a small interest gets a visible place alongside a popular one", () => {
  const items = [
    ...Array.from({ length: 40 }, (_, i) => ({
      ...post("Science " + i, i),
      likes: 600 + i,
    })),
    post("Pottery", 55),
  ];
  const result = rank(
    items,
    { ...base, topics: ["science", "pottery"] },
    empty,
    emptyHistory(),
    Date.now(),
  );
  assert.deepEqual(
    new Set(result.slice(0, 2).flatMap((r) => r.matchedTopics)),
    new Set(["science", "pottery"]),
  );
});
const image = (license: string) => ({
  batchcomplete: true,
  query: {
    pages: [
      {
        pageid: 485426,
        ns: 6,
        title: "File:Chess knights.jpg",
        imagerepository: "local",
        imageinfo: [
          {
            mime: "image/jpeg",
            thumburl:
              "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/32/Chess.jpg/960px-Chess.jpg",
            extmetadata: {
              LicenseShortName: { value: license },
              LicenseUrl: {
                value: "https://creativecommons.org/publicdomain/zero/1.0/",
              },
            },
          },
        ],
      },
    ],
  },
});
test("collection results need license evidence, matching titles and valid hosts", () => {
  const parse = (license: string, term = "chess") =>
    topicItems("Wikimedia Commons", term, JSON.stringify(image(license)));
  assert.equal(parse("CC BY-SA").length, 0);
  assert.equal(parse("CC0", "painting").length, 0);
  assert.equal(parse("CC0")[0].dateBasis, "discovered");
  assert.equal(
    topicItems(
      "Wikimedia Commons",
      "chess",
      JSON.stringify(image("CC0")).replace(
        "thumb.wikimedia.org",
        "thumb.wikimedia.org.evil.test",
      ),
    ).length,
    0,
  );
});
test(
  "signed-in saves share a single free lookup, enforce consent and honor Retry-After",
  { skip: !process.env.TEST_DB },
  async () => {
    const old = global.fetch;
    let calls = 0;
    const id = () => randomBytes(32).toString("hex");
    const save = async (patch: object = {}, guest = false) => {
      const reader = guest
        ? id()
        : (
            await db.query(
              "insert into accounts (id,handle,salt,verifier) values(gen_random_uuid(),$1,'s','v') returning id",
              [id().slice(0, 16)],
            )
          ).rows[0].id;
      return service(reader, {
        op: "settings",
        patch: {
          topicSearch: true,
          interests: ["chess"],
          platforms: ["Wikimedia Commons"],
          ...patch,
        },
        reader: { order: "personal" },
      }) as Promise<any>;
    };
    try {
      global.fetch = async (input, options) => {
        calls++;
        assert.equal(options?.redirect, "error");
        assert.ok(options?.signal);
        assert.equal(new URL(String(input)).hostname, "commons.wikimedia.org");
        if (calls > 1)
          return new Response(null, {
            status: 429,
            headers: { "Retry-After": "2400" },
          });
        return Response.json(image("CC0"));
      };
      await save();
      assert.equal(calls, 0);
      await db.query("delete from posts where run is null");
      await save({}, true);
      await save({ topicSearch: false });
      await save({ paused: true });
      await save({ interests: ["street chess"], muted: ["chess"] });
      await save({ interests: ["user@example.com"] });
      assert.equal(calls, 0);
      await Promise.all([save(), save({ interests: ["  ＣＨＥＳＳ  "] })]);
      const again = await save();
      assert.equal(calls, 1);
      assert.equal(again.reader.items[0].post.source, "Wikimedia Commons");
      assert.deepEqual(again.selection.search.checked, []);
      const { rows } = await db.query(
        "select r.reserved,r.charged,r.query from posts p join runs r on p.run=r.id where " +
          verifiedReceipt,
      );
      assert.equal(rows.length, 1);
      assert.equal(rows[0].reserved, 0);
      assert.equal(Number(rows[0].charged), 0);
      assert.ok(!rows[0].query.includes("chess"));
      await save({ interests: ["sailing"] });
      await save({ interests: ["design"] });
      assert.equal(calls, 2);
      assert.equal(
        (await db.query("select from write_window where person like 'pick:%'"))
          .rowCount,
        0,
      );
    } finally {
      global.fetch = old;
      await db.end();
    }
  },
);
