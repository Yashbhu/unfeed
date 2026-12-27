import { test } from "node:test";
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { importCollection, collectionItems } from "../lib/collection";
import { warmLibrary, fillTopics } from "../lib/topic-search";
import { searchIndex } from "../lib/index-search";
import { paidSources, sources } from "../lib/platforms";
import { worklist } from "../lib/sync-plan";
import { topicItems } from "../lib/topic-feeds";
import samples from "./samples.json";

const record = {
  ...samples.X[0],
  postedDate: new Date().toISOString(),
  tweetText: "notes about garden/skincare-season for readers",
};
const batch = [{ source: "X", record, public: true }];
const url =
  "https://raw.githubusercontent.com/reader/approved/" +
  "f".repeat(40) +
  "/posts.json";

test("only pinned, explicit public rows with matching platform identities qualify", async () => {
  const decode = (data: unknown) =>
    collectionItems(Buffer.from(JSON.stringify(data)));
  assert.equal(decode(batch).get("X")?.size, 1);
  assert.throws(() => decode([{ ...batch[0], public: false }]));
  assert.throws(() => decode([{ ...batch[0], source: "Reddit" }]));
  assert.throws(() =>
    decode([{ ...batch[0], record: { ...record, tweetId: "111" } }]),
  );
  await assert.rejects(importCollection(url.replace("f".repeat(40), "main")));
  await assert.rejects(importCollection("https://example.org/posts.json"));
});

const repo = {
  id: 1234567,
  private: false,
  fork: false,
  archived: false,
  disabled: false,
  owner: { login: "dev" },
  full_name: "dev/voice",
  html_url: "https://github.com/dev/voice",
  created_at: new Date().toISOString(),
  stargazers_count: 0,
  description: "Regional voices using Sarvam for speech to text and subtitles",
};
test("targeted retrieval requires evidence even for niche projects", () => {
  const items = (row: unknown) =>
    topicItems(
      "GitHub",
      "sarvam",
      JSON.stringify({ items: [row] }),
      Date.now(),
    );
  assert.equal(items(repo).length, 1);
  for (const change of [
    { description: "sarvam" },
    { private: true },
    { fork: true },
    { archived: true },
    {
      description: "an unrelated application with enough content to be checked",
    },
    { full_name: "evil/voice" },
  ])
    assert.equal(items({ ...repo, ...change }).length, 0);
});

test(
  "shared worker and guest isolation, common read index, no repeat fetch or paid run",
  { skip: !process.env.TEST_DB },
  async () => {
    const original = global.fetch;
    try {
      await db.query("delete from posts where run is null");
      let hits = 0;
      global.fetch = async (input, init) => {
        hits++;
        assert.equal(init?.redirect, "error");
        if (String(input) === url) return Response.json(batch);
        const u = new URL(String(input));
        if (u.hostname === "mastodon.social") return Response.json([]);
        if (u.hostname === "sepiasearch.org")
          return Response.json({ data: [], total: 0 });
        if (u.hostname === "api.github.com")
          return Response.json({ items: [repo] });
        if (u.hostname === "medium.com")
          return new Response(
            "<rss><channel><item><title>Sarvam voice models</title><guid>https://medium.com/p/112233445566</guid><link>https://medium.com/@dev/speech-112233445566</link><dc:creator>Writer</dc:creator><pubDate>" +
              new Date().toUTCString() +
              "</pubDate></item></channel></rss>",
            { headers: { "content-type": "application/xml" } },
          );
        if (u.hostname === "commons.wikimedia.org")
          return Response.json({ batchcomplete: true });
        if (u.hostname === "api.artic.edu") return Response.json({ data: [] });
        if (u.hostname === "hn.algolia.com") return Response.json({ hits: [] });
        if (
          ["www.nasa.gov", "globalvoices.org", "news.mongabay.com"].includes(
            u.hostname,
          )
        )
          return Response.json([]);
        throw Error("Unexpected endpoint");
      };
      await assert.rejects(warmLibrary(["@private"]));
      assert.equal((await fillTopics("guest", "home")).added, 0);
      assert.equal((await searchIndex("sarvam")).length, 0);
      assert.equal(hits, 0);
      const reports = await Promise.all([
        warmLibrary(["Sarvam"]),
        warmLibrary(["sarvam"]),
      ]);
      assert.equal(
        reports.flat().reduce((n, r) => n + r.added, 0),
        2,
      );
      assert.equal((await searchIndex("sarvam")).length, 2);
      assert.equal((await searchIndex("sarvam", "Medium")).length, 1);
      const seen = hits;
      assert.deepEqual(await warmLibrary(["SARVAM"]), []);
      assert.equal(hits, seen);
      assert.equal(await importCollection(url), 1);
      assert.equal(await importCollection(url), 0);
      assert.equal(hits, seen + 1);
      assert.equal((await searchIndex("skincare", "X")).length, 1);
      const inventory = await worklist(
        paidSources.map((source) => ({ source, topic: "skincare", rows: 1 })),
        false,
        "read",
      );
      assert.equal(inventory.length, 28);
      assert.equal(inventory.find((s) => s.source === "X")?.state, "covered");
      for (const source of sources)
        assert.ok(
          (await searchIndex("skincare", source)).every(
            (post) => post.source === source,
          ),
        );
      await db.query("insert into removed(target) values($1)", [
        "X:" + record.tweetId,
      ]);
      assert.equal((await searchIndex("skincare")).length, 0);
      assert.equal(
        (
          await db.query(
            "select from runs where reserved<>0 or provider='mindcase'",
          )
        ).rowCount,
        0,
      );
    } finally {
      global.fetch = original;
      await db.end();
    }
  },
);
