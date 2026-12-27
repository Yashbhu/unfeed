import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { markAvailable } from "../lib/directory-evidence";
import { db } from "../lib/db";
import { base, type Algo } from "../lib/model";
import {
  structured,
  meta,
  publicFeedPaths,
  absolute,
  faq,
} from "../lib/indexing";
import {
  publicFeed,
  pageTitle,
  feedSummary,
  answers,
  feedPath,
  validFeedId,
} from "../lib/public-pages";
import { guides } from "../lib/guides";
import { freshness } from "../lib/freshness";
import robots from "../app/robots";
import { GET } from "../app/llms.txt/route";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { Landing } from "../app/landing";
import { original } from "../lib/model";
const a: Algo = {
  id: "public-feed",
  curator: null,
  revision: 1,
  updatedAt: 0,
  public: true,
  collection: false,
  config: {
    ...base,
    name: "Local films",
    topics: ["cinema"],
    sources: ["X", "Reddit"],
  },
  parent: null,
  mine: false,
  following: false,
  followers: 0,
};
test("Share tags have a stable address and omit private state", () => {
  const m = meta(feedPath(a.id), a.config.name, feedSummary(a), "feed");
  assert.equal(m.alternates?.canonical, absolute("/?feed=public-feed"));
  assert.equal(m.openGraph?.url, m.alternates?.canonical);
  assert.match(String(m.description), /cinema posts from X and Reddit/);
  assert.ok(publicFeed(a));
  assert.equal(
    publicFeed({ ...a, collection: true, catalogRank: null }),
    false,
  );
  assert.equal(publicFeed({ ...a, public: false }), false);
  for (const id of [["a", "b"], "abc&view=Saved", "", undefined, "../../"])
    assert.equal(validFeedId(id), false);
});
test("Structured data escapes untrusted titles without changing the title", () => {
  const name = "</script><script>window.bad()</script>";
  const data = structured([{ name }]);
  assert.ok(!data.includes("<"));
  assert.equal(JSON.parse(data)["@graph"][0].name, name);
});
test("FAQ markup matches server-rendered answers and links to real guides", async () => {
  const idle = () => {};
  const html = renderToStaticMarkup(
    createElement(Landing, {
      theme: original,
      userKey: "guest",
      signed: false,
      samples: false,
      platforms: ["X"],
      feeds: [a],
      entries: [],
      join: idle,
      studio: idle,
      localLink: idle,
      navigate: idle,
      create: idle,
      library: idle,
      prefs: { interests: [], muted: [] },
      readTopics: async () => {},
      build: idle,
    }),
  );
  const manifest = await GET().text();
  for (const entry of faq(answers).mainEntity) {
    assert.ok(html.includes(entry.name));
    assert.ok(html.includes(entry.acceptedAnswer.text));
  }
  for (const entry of answers)
    if (entry.guide) assert.ok(guides.some((g) => g.slug === entry.guide));
  for (const g of guides) {
    assert.ok(html.includes("/guides/" + g.slug));
    assert.ok(manifest.includes(absolute("/guides/" + g.slug)));
  }
  assert.ok(!manifest.includes("?view=Saved"));
  assert.equal(robots().sitemap, absolute("/sitemap.xml"));
  assert.equal(freshness(48), 0.5);
  assert.equal(freshness(96), 0.25);
});
test(
  "Sitemap excludes sample-only content, private, retired and moderated feeds and responds to unpublishing",
  { skip: !process.env.TEST_DB },
  async () => {
    try {
      const id = randomUUID(),
        run = randomUUID();
      assert.deepEqual(await publicFeedPaths(), []);
      await db.query(
        "insert into accounts values($1,'testcurator','s','v',now())",
        [id],
      );
      await db.query(
        "insert into runs(id,slot,source,query,reserved,status,job) values($1,'offline-test','X','fixture',0,'completed','test-only')",
        [run],
      );
      await db.query(
        `insert into posts(id,source,published,data,run) values('site-fixture','X',now(),'{"title":"A festival","body":"New cinema releases","author":"tester","community":""}',$1)`,
        [run],
      );
      for (const [key, owner, visible] of [
        ["kept", "anon", true],
        ["empty", "anon", true],
        ["private", "anon", false],
        ["removed", "anon", true],
        ["moderated", id, true],
        ["retired", "system", true],
      ]) {
        await db.query(
          "insert into algorithms(id,owner,config,public) values($1,$2,$3,$4)",
          [
            key,
            owner,
            key === "empty"
              ? { ...a.config, topics: ["astronauts"], strict: true }
              : a.config,
            visible,
          ],
        );
      }
      await db.query(
        "insert into removed(target) values('removed'),('@testcurator')",
      );
      const channelRun = randomUUID();
      await db.query(
        "insert into runs(id,slot,source,query,reserved,status,job) values($1,'older-channel','YouTube','fixture',0,'completed','test-channel')",
        [channelRun],
      );
      await db.query(
        `insert into posts(id,source,published,data,run) values('old-trailer','YouTube',now(),'{"title":"Trailer","body":"","community":"","author":"Trailers","creator":"UCi8e0iOVk1fEOogdfu4YgfA"}',$1)`,
        [channelRun],
      );
      const video: Algo = {
        ...a,
        config: {
          ...base,
          topics: ["film"],
          sources: ["YouTube"],
          format: "Videos & reels",
        },
      };
      const literal: Algo = {
        ...video,
        config: { ...video.config, strict: true },
      };
      const prefs = { interests: [], muted: [] };
      await markAvailable([video, literal], [], prefs, Date.now(), "rev-one");
      assert.deepEqual(video.matchingSources, ["YouTube"]);
      assert.deepEqual(literal.matchingSources, []);
      await markAvailable(
        [video],
        [],
        { ...prefs, muted: ["trailer"] },
        Date.now(),
        "rev-one",
      );
      assert.deepEqual(video.matchingSources, []);
      await db.query("insert into removed(target) values('old-trailer')");
      await markAvailable([video], [], prefs, Date.now(), "rev-two");
      assert.deepEqual(video.matchingSources, []);
      const paths = await publicFeedPaths();
      assert.ok(paths.includes(feedPath("kept")));
      for (const key of ["empty", "private", "removed", "moderated", "retired"])
        assert.ok(!paths.includes(feedPath(key)));
      await db.query("update algorithms set public=false where id='kept'");
      assert.ok(!(await publicFeedPaths()).includes(feedPath("kept")));
    } finally {
      await db.end();
    }
  },
);

test("page titles distinguish sources and identical public names without revealing private siblings", () => {
  const other = { ...a, id: "second" };
  const alt = { ...a, config: { ...a.config, sources: [...base.sources] } };
  assert.notEqual(pageTitle("Feed", a), pageTitle("Feed", alt));
  const list = [a, other];
  assert.notEqual(pageTitle("Feed", a, list), pageTitle("Feed", other, list));
  assert.equal(
    pageTitle("Feed", a, [a, { ...other, public: false }]),
    pageTitle("Feed", a),
  );
});
