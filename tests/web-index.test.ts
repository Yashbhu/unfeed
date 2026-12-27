import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { windowCap } from "../lib/reading-window";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { verifiedReceipt } from "../lib/provenance";
import { topicItems } from "../lib/topic-feeds";
import { candidates } from "../lib/publishers";
import { discover } from "../lib/discovery";
import { base, original, theme } from "../lib/model";
import { rank } from "../lib/rank";
import { emptyHistory } from "../lib/feed-ranking";
test("custom reading background persists only as a hex color", () => {
  assert.equal(
    theme.parse({ ...original, paperTint: "#fed9fe" }).paperTint,
    "#fed9fe",
  );
  assert.equal(
    theme.safeParse({ ...original, paperTint: "url(invalid)" }).success,
    false,
  );
});
const now = new Date(Date.now() - 60000);
const article = {
  id: 10,
  type: "post",
  status: "publish",
  date_gmt: now.toISOString().slice(0, 19),
  link: "https://globalvoices.org/2026/12/26/forest-birds/",
  title: { rendered: "Forest birds in a changing landscape" },
};
const parse = (s: object) =>
  topicItems(
    "News",
    "forest birds",
    JSON.stringify([s]),
    Date.now(),
    "globalvoices.org",
  );
test("WordPress identities are host bound, public and timestamped", () => {
  assert.equal(parse(article)[0].author, "globalvoices.org");
  for (const wrong of [
    { link: "https://globalvoices.org.evil.org/2026/12/26/forest-birds/" },
    { link: "https://www.nasa.gov/foreign/" },
    { status: "private" },
    { date_gmt: "2025-01-01" },
    { title: { rendered: "<b>forest birds</b>" } },
  ])
    assert.throws(() => parse({ ...article, ...wrong }));
  assert.equal(
    parse({ ...article, title: { rendered: "irrelevant" } }).length,
    0,
  );
});
test("Atom crawler validates the article ID, source and date and discards HTML", () => {
  const src = "https://theconversation.com/global/articles.atom";
  const xml =
    '<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>tag:theconversation.com,2011:article/111111</id><title>Birdwatching</title><link rel="alternate" type="text/html" href="https://theconversation.com/forest-birds-111111"/><published>' +
    now.toISOString() +
    "</published><content>private body</content></entry></feed>";
  const [p] = candidates("News", xml, Date.now(), src);
  assert.equal(p.body, "");
  assert.equal(p.title, "Birdwatching");
  assert.throws(() =>
    candidates("News", xml, Date.now(), "https://www.nasa.gov/feed/"),
  );
  assert.throws(() =>
    candidates(
      "News",
      xml.replace("article/111111", "article/222222"),
      Date.now(),
      src,
    ),
  );
});
test("nearby words improve recall, strict rules and spam penalties remain effective", () => {
  const post = parse(article)[0];
  const find = (title: string, strict = false) =>
    rank(
      [{ ...post, title }],
      { ...base, sources: ["News"], topics: ["forest birds"], strict },
      { interests: [], muted: [] },
      emptyHistory(),
      Date.now(),
    )[0];
  const direct = find("Forest birds on the move"),
    near = find("Forest song birds on the move");
  assert.ok(direct.parts[0] > near.parts[0]);
  assert.deepEqual(near.proximity, ["forest birds"]);
  assert.ok(!find("Forest song birds on the move", true));
  assert.ok(
    !find("Forest conservation and a long unrelated story about birds"),
  );
  assert.ok(
    find("Forest birds forest birds forest birds forest birds forest birds")
      .parts[3] < direct.parts[3],
  );
});
test("Discover favors useful text over repeated promotions and filters explicit generator ads", () => {
  const basePost = parse(article)[0];
  const posts = [
    "Forest birds buy now",
    "Forest birds and the changing habitat of woodland species",
    "NSFW-forest-birds-generator",
  ].map((excerpt, i) => ({
    ...basePost,
    source: i === 2 ? ("GitHub" as const) : ("News" as const),
    id: String(i),
    excerpt,
  }));
  assert.deepEqual(
    discover([], posts, "forest birds").Posts.map((p) => p.id),
    ["1", "0"],
  );
});
test(
  "one free request per publisher, guest search across the full verified index and no purchase",
  { skip: !process.env.TEST_DB },
  async () => {
    const old = global.fetch,
      urls: string[] = [];
    try {
      await db.query("delete from posts where run is null");
      const id = randomUUID(),
        guest = "b".repeat(64);
      await db.query(
        "insert into accounts(id,handle,salt,verifier) values($1,'reader','s','v')",
        [id],
      );
      global.fetch = async (input, options) => {
        const url = new URL(String(input));
        urls.push(url.hostname);
        assert.equal(url.searchParams.get("search"), "forest birds");
        assert.equal(url.pathname, "/wp-json/wp/v2/posts");
        assert.equal(options?.redirect, "error");
        assert.ok(!new Headers(options?.headers).has("authorization"));
        return Response.json(
          url.hostname === "globalvoices.org" ? [article] : [],
        );
      };
      const input = {
        op: "settings",
        patch: {
          topicSearch: true,
          interests: ["forest birds"],
          platforms: ["News"],
        },
        reader: { order: "personal" },
      };
      await service(guest, input);
      assert.equal(urls.length, 0);
      await Promise.all([service(id, input), service(id, input)]);
      assert.deepEqual(urls.sort(), [
        "globalvoices.org",
        "news.mongabay.com",
        "www.nasa.gov",
      ]);
      const { rows } = await db.query(
        "select p.id,r.charged from posts p join runs r on p.run=r.id where " +
          verifiedReceipt,
      );
      assert.equal(rows.length, 1);
      assert.equal(Number(rows[0].charged), 0);
      const search = async () =>
        (
          (await service(guest, {
            op: "indexSearch",
            term: "forest birds",
          })) as { entries: { id: string }[] }
        ).entries;
      assert.equal((await search())[0].id, rows[0].id);
      await db.query("insert into removed(target) values($1)", [rows[0].id]);
      assert.equal((await search()).length, 0);
      // The full index should expose the same bounded window as a deep read.
      await db.query(
        `with receipt as (
           insert into runs(id,slot,source,query,reserved,status,charged,provider,job)
           values(gen_random_uuid(),'test-archive','Hacker News','topstories',0,'completed',0,'hn-firebase','topstories:'||repeat('0',64))
           returning id
         )
         insert into posts(id,source,published,run,data)
         select 'Hacker News:'||n,'Hacker News',now(),receipt.id,
           jsonb_build_object('id','Hacker News:'||n,'source','Hacker News','title','Forest birds in reserve '||n,
             'body','','community','','author','birder','creator','birder','date',now(),
             'url','https://news.ycombinator.com/item?id='||n)
         from receipt cross join generate_series(100000,100000+$1::int) n`,
        [windowCap],
      );
      const matches = await search();
      assert.equal(matches.length, windowCap);
      assert.equal(new Set(matches.map((entry) => entry.id)).size, windowCap);
      assert.equal(urls.length, 3);
      await assert.rejects(
        db.query("select unfeed_publisher_window('bad.invalid',null)"),
        /Unknown publisher/,
      );
      const reservations = await Promise.all(
        [1, 2].map(() =>
          db.query(
            "select unfeed_publisher_window('publicdomainreview.org',null) as allowed",
          ),
        ),
      );
      assert.equal(reservations.filter((x) => x.rows[0].allowed).length, 1);
      assert.equal(
        (await db.query("select from runs where provider='mindcase'")).rowCount,
        0,
      );
    } finally {
      global.fetch = old;
      await db.end();
    }
  },
);
