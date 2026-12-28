import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import type { Post } from "../lib/content";
import { base } from "../lib/model";
import { tagIndex } from "../lib/tag-ideas";
import { rank } from "../lib/rank";
import { emptyHistory } from "../lib/feed-ranking";
import { neutralReader } from "../lib/public-ranks";

function post(id: string, title: string, body = "", creator = id): Post {
  return {
    id,
    title,
    body,
    source: "Reddit",
    url: "https://example.com/" + id,
    creator,
    author: creator,
    community: "",
    date: new Date(0).toISOString(),
    likes: 0,
    comments: 0,
    shares: 0,
    views: 0,
  };
}
const prefs = { interests: [], muted: [] };
const config = { ...base, topics: ["Makeup"] };
const rows = [
  post(
    "quiet",
    "Makeup for stage lighting",
    "I compared two shades under white and amber lights.",
  ),
  post("short", "My first makeup brush"),
  post("bait", "Makeup secrets", "Comment YES to get the guide"),
  post("ad", "Makeup clearance", "Limited time offer, buy now"),
  post("stuffed", "Amazing #makeup #beauty #outfit #fashion"),
  post(
    "echo",
    "Makeup makeup makeup makeup makeup makeup makeup makeup makeup makeup",
  ),
  post(
    "links",
    "Makeup ideas",
    "https://a.example https://b.example https://c.example https://d.example",
  ),
  post("elsewhere", "How to build your first robot from scratch"),
];
test("reader quality is optional, deterministic and independent of popularity and sort", () => {
  const clean = { ...prefs, qualityOnly: true };
  assert.ok(neutralReader(prefs));
  assert.ok(!neutralReader(clean));
  const history = emptyHistory();
  for (const mode of ["personal", "latest", "relevance"] as const) {
    const normal = rank(rows, config, prefs, history, 0, mode);
    const ids = normal.map((r) => r.post.id);
    assert.ok(ids.includes("bait") && ids.includes("ad"));
    assert.deepEqual(
      normal,
      rank(rows, config, { ...prefs, qualityOnly: false }, history, 0, mode),
    );
    const result = rank(rows, config, clean, history, 0, mode);
    assert.deepEqual(result.map((r) => r.post.id).sort(), ["quiet", "short"]);
    assert.deepEqual(
      result,
      rank(rows.slice().reverse(), config, clean, history, 0, mode),
    );
  }
});
test("quality removes weak discoveries before pagination and preserves mutes", () => {
  const feed = (qualityOnly: boolean) =>
    rank(
      rows,
      config,
      { ...prefs, qualityOnly, muted: ["brush"] },
      emptyHistory(),
      0,
      "personal",
      undefined,
      undefined,
      undefined,
      undefined,
      { discovery: true },
    );
  assert.ok(feed(false).some((r) => r.discovery));
  assert.deepEqual(
    feed(true).map((r) => r.post.id),
    ["quiet"],
  );
  const flood = Array.from({ length: 75 }, (_, i) => ({
    ...post("id" + i, "Makeup release " + i, "Follow me for more"),
    likes: 5000,
  }));
  const first = rank(
    [...flood, rows[0]],
    config,
    { ...prefs, qualityOnly: true },
    emptyHistory(),
    0,
    "personal",
    undefined,
    undefined,
    undefined,
    undefined,
    { take: 1 },
  );
  assert.equal(first[0].post.id, "quiet");
});
test("tag suggestions complete prefixes, use the selected topic and respect exclusions", () => {
  const suggest = tagIndex([], [["Makeup", "Stage lighting"]]);
  assert.ok(suggest("mak", [], []).includes("Makeup"));
  const related = suggest("Makeup", ["makeup"], ["Nails"]);
  assert.ok(
    !related.includes("Stage lighting") && related.includes("Skincare"),
  );
  assert.ok(!related.includes("Sneakers"));
  assert.ok(!related.includes("Nails") && !related.includes("Makeup"));
  assert.ok(!suggest("cats", ["Cat"], ["Kittens"]).includes("Kitten"));
  assert.deepEqual(suggest("zzzzzzzz", [], []), []);
});
test("one mixed public feed and its forks cannot pollute category suggestions", () => {
  const suggest = tagIndex(
    [],
    [
      ["Makeup", "AI", "Gal", "Travel", "Makeupforbeginners", "Airplanes"],
      ["Travel", "AI", "Gal", "Makeup", "Airplanes", "Makeupforbeginners"],
      ["Aurora hunting", "Stargazing"],
      ["Stargazing", "Aurora hunting", "Camping"],
    ],
  );
  const tags = suggest("makeup", [], []);
  assert.ok(tags.includes("Beauty") && tags.includes("Skincare"));
  assert.ok(
    !tags.some((t) =>
      ["Gal", "Travel", "AI", "Makeupforbeginners"].includes(t),
    ),
  );
  assert.ok(!suggest("AI", [], []).includes("Airplanes"));
  assert.ok(!suggest("cats", [], []).includes("Aquariums"));
  assert.deepEqual(suggest("Aurora hunting", [], []), ["Stargazing"]);
});
test("new topics learn associations from independent authors, not repeats", () => {
  const posts = [
    post("a", "Tide pools #Coralline"),
    post("b", "Tide pools on the coast #Coralline"),
    post("c", "Why I chose #Ceramics"),
  ];
  assert.ok(tagIndex(posts, [])("Tide pools", [], []).includes("Coralline"));
  posts[1].creator = posts[0].creator;
  assert.deepEqual(tagIndex(posts, [])("Tide pools", [], []), []);
});
test(
  "quality persists per viewer, refreshes the reader and never starts a source search",
  { skip: !process.env.TEST_DB },
  async () => {
    const { db } = await import("../lib/db");
    const { service } = await import("../lib/service");
    const person = randomUUID();
    try {
      for (const qualityOnly of [true, false]) {
        const saved = (await service(person, {
          op: "settings",
          reader: {},
          patch: { qualityOnly },
        })) as any;
        assert.equal(saved.reader.prefs.qualityOnly, qualityOnly);
        assert.ok(!saved.selection);
        const page = (await service(person, { op: "read", home: true })) as any;
        assert.equal(page.prefs.qualityOnly, qualityOnly);
        const other = (await service(randomUUID(), {
          op: "read",
          home: true,
        })) as any;
        assert.equal(other.prefs.qualityOnly, undefined);
      }
    } finally {
      await db.query("delete from profiles where person=$1", [person]);
      await db.end();
    }
  },
);
