import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { publicSources } from "../lib/public-feeds";
import { directPublishers, feedItems } from "../lib/publishers";
import { verifiedReceipt } from "../lib/provenance";
import { service } from "../lib/service";
import type { State } from "../app/home";

const date = new Date(Date.now() - 10000);
const repository = {
  id: 123,
  owner: { login: "org" },
  full_name: "org/demo",
  html_url: "https://github.com/org/demo",
  private: false,
  fork: false,
  disabled: false,
  archived: false,
  created_at: date.toISOString(),
  stargazers_count: 24,
  description: "A public code project",
};
const nasa = "https://www.nasa.gov/articles/mission/";
const medium = "https://medium.com/@author/article-123456789abc";
const item = (url: string, guid = url, d = date) =>
  `<item><title>Orbital science &amp; design</title><link>${url}</link><guid>${guid}</guid><source>Daily</source><dc:creator>Writer</dc:creator><description><![CDATA[<!DOCTYPE html><script>ignore</script>]]></description><pubDate>${d.toUTCString()}</pubDate></item>`;
const rss = (rows: string) => "<rss><channel>" + rows + "</channel></rss>";

test("public links must match their publisher, GUID and date", () => {
  const [p] = feedItems("News", rss(item(nasa) + item(nasa)));
  assert.equal(p.body, "");
  assert.equal(p.title, "Orbital science & design");
  assert.equal(p.media?.kind, "article");
  assert.deepEqual(feedItems("News", rss(item(nasa, nasa, new Date(0)))), []);
  assert.equal(feedItems("News", rss(item(nasa) + item(nasa))).length, 1);
  for (const xml of [
    rss(item("https://www.nasa.gov.fake.test/a")),
    rss(item("https://user@www.nasa.gov/mission")),
    rss(item(nasa, "other")),
    "<!DOCTYPE rss>" + rss(item(nasa)),
    rss(item(nasa)).repeat(2),
    "x".repeat(1048577),
  ])
    assert.throws(() => feedItems("News", xml));
  assert.throws(() =>
    feedItems("Medium", rss(item(medium, "https://medium.com/p/aaaaaaaaaaaa"))),
  );
  assert.throws(() =>
    feedItems(
      "Google News",
      rss(item("https://news.google.com/rss/articles/doc", "other")),
    ),
  );
  assert.equal(
    feedItems("News", rss(item(nasa) + item(nasa + "b") + item(nasa + "c")))
      .length,
    2,
  );
});
test("only active, public, matching repositories enter the corpus", () => {
  const items = [
    repository,
    ...[
      { private: true },
      { owner: { login: "other" } },
      { archived: true },
      { fork: true },
      { disabled: true },
      { stargazers_count: 0 },
    ].map((p, i) => ({ ...repository, id: 200 + i, ...p })),
  ];
  const [p, ...rest] = feedItems("GitHub", JSON.stringify({ items }));
  assert.equal(p.id, "GitHub:123");
  assert.equal(p.likes, 24);
  assert.equal(rest.length, 0);
});
test(
  "shared, zero-cost imports respect removals, rotate on reader demand and require a single-use receipt",
  { skip: !process.env.TEST_DB },
  async () => {
    const real = global.fetch;
    const urls: string[] = [];
    const gitToken = process.env.GH_PUBLIC_TOKEN;
    process.env.GH_PUBLIC_TOKEN = "test-only";
    const age = () =>
      db.query(
        "update runs set slot=id::text,created=created-interval '4 minutes' where provider='public-feed'",
      );
    global.fetch = async (input, init) => {
      const url = new URL(String(input));
      assert.equal(init?.redirect, "error");
      urls.push(url.hostname);
      const auth = new Headers(init?.headers).get("authorization");
      if (url.hostname === "api.github.com") {
        assert.equal(auth, "Bearer test-only");
        return Response.json({ items: [repository] });
      }
      assert.equal(auth, null);
      const row = (
        {
          "www.nasa.gov": item(nasa),
          "globalvoices.org": item(
            "https://globalvoices.org/2026/12/23/science/",
            "https://globalvoices.org/?p=10",
          ).replace("Orbital science &amp; design", "Culture and journalism"),
          "news.mongabay.com": item(
            "https://news.mongabay.com/2026/12/forests/",
            "https://news.mongabay.com/?p=88",
          ),
          "blog.ethereum.org": item(
            "https://blog.ethereum.org/en/2026/01/01/updates",
          ),
          "medium.com": item(
            medium + "?source=tag",
            "https://medium.com/p/123456789abc",
          ),
          "news.google.com": item(
            "https://news.google.com/rss/articles/doc?oc=5",
            "doc",
          ),
          "garymarcus.substack.com": item(
            "https://garymarcus.substack.com/p/test",
          ),
        } as Record<string, string>
      )[url.hostname];
      assert.ok(row);
      return new Response(rss(row), {
        headers: { "content-type": "application/rss+xml" },
      });
    };
    try {
      await db.query("insert into removed(target) values('GitHub:123')");
      const both = await Promise.all([directPublishers(), directPublishers()]);
      assert.ok(!urls.includes("news.google.com"));
      assert.equal(urls.length, 5);
      assert.deepEqual(
        both.flatMap((b) => b.failed),
        [],
      );
      assert.equal(
        both.reduce((n, r) => n + r.inserted, 0),
        4,
      );
      assert.equal(
        (
          await db.query(
            `select 1 from posts p join runs r on r.id=p.run where ${verifiedReceipt}`,
          )
        ).rowCount,
        4,
      );
      assert.equal(
        (
          await db.query(
            "select * from runs where reserved<>0 or charged is distinct from 0 or provider<>'public-feed'",
          )
        ).rowCount,
        0,
      );
      await directPublishers();
      assert.equal(urls.length, 5);
      await age();
      const user = randomUUID();
      const state = (await service(user, {
        op: "read",
        home: true,
        channel: "News",
        refresh: true,
      })) as State;
      assert.ok(state.items?.some((x) => x.post.url === nasa));
      assert.deepEqual(urls.slice(5), ["globalvoices.org"]);
      await directPublishers(publicSources);
      assert.equal(urls.length, 6);
      await age();
      const check = await directPublishers(["Medium", "Substack", "News"]);
      assert.equal(check.completed.length, 2);
      assert.equal(check.inserted, Number(urls.includes("news.mongabay.com")));
      await age();
      const {
        rows: [ticket],
      } = await db.query(
        "select * from unfeed_claim_public(array['News'],false)",
      );
      const [foreign] = feedItems("News", rss(item(nasa)));
      const next = ticket.endpoint.includes("mongabay")
        ? "https://news.mongabay.com/2026/12/forests/"
        : "https://publicdomainreview.org/essay/the-sky/";
      const [p] = feedItems("News", rss(item(next)));
      const finish = (post: object) =>
        db.query("select unfeed_finish_public($1,$2,$3)", [
          ticket.ticket,
          "feed:" + "a".repeat(64),
          JSON.stringify([post]),
        ]);
      await assert.rejects(
        finish({ ...p, url: "https://example.org/" }),
        /Invalid publisher/,
      );
      await assert.rejects(
        finish({ ...p, body: "unknown" }),
        /Invalid publisher/,
      );
      await assert.rejects(finish(foreign), /Invalid publisher/);
      await finish(p);
      await assert.rejects(finish(p), /expired/);
      await age();
      global.fetch = async () => new Response("bad", { status: 503 });
      assert.deepEqual((await directPublishers(["News"])).failed, ["News"]);
      assert.equal((await directPublishers(["News"])).completed.length, 0);
      assert.equal(
        (await db.query("select from runs where provider='mindcase'")).rowCount,
        0,
      );
    } finally {
      global.fetch = real;
      if (gitToken === undefined) delete process.env.GH_PUBLIC_TOKEN;
      else process.env.GH_PUBLIC_TOKEN = gitToken;
      await db.end();
    }
  },
);
