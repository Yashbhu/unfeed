import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PostMedia } from "../app/post-media";
import { normalize } from "../lib/content";
import { platforms } from "../lib/platforms";
import { formatOf, allowedImage } from "../lib/media";
import { base, schema } from "../lib/model";
import { rank } from "../lib/rank";
import { changedRules, rankingKey } from "../lib/market";
import { batches, cost, refresh, parameters } from "../lib/worker";
import { db } from "../lib/db";
import contracts from "./contracts.json";

// Fabricated records only used inside isolated tests. No provider data or requests.
const date = "2024-06-17T13:30:00Z";
const examples = {
  Instagram: {
    postUrl: "https://www.instagram.com/p/test_pin/",
    authorUsername: "tester",
    authorProfileUrl: "https://www.instagram.com/tester/",
    caption: "photography gallery",
    posted: date,
    image: "https://media.cdninstagram.com/first.jpg",
    carouselImages: [
      "https://media.cdninstagram.com/second.jpg",
      "https://evil.invalid/img.jpg",
    ],
  },
  Pinterest: {
    pinId: "1256575656",
    pinUrl: "https://www.pinterest.com/pin/1256575656/",
    created: date,
    pinner: { username: "tester" },
    description: "surrealist castles",
    image: "https://i.pinimg.com/card.jpg",
    altText: "purple castle",
  },
  Substack: {
    url: "https://journal.substack.com/p/field-notes?utm_source=search",
    domain: "journal.substack.com",
    publishedDate: "2024-06-17",
    title: "Field notes",
    excerpt: "Do not copy private bodies",
  },
  Medium: {
    postUrl: "https://medium.com/@tester/mus%C3%A9e-123abcdef",
    postId: "123abcdef",
    title: "A day at the museum",
    authorHandle: "tester",
    authorName: "Test",
    postedDate: date,
    memberOnly: false,
  },
};
const selected = Object.keys(examples) as (keyof typeof examples)[];
test("combined shared refresh and pin keyword contract", () => {
  assert.equal(batches(selected, 5)[0].micros, 45500);
  assert.deepEqual(parameters("Pinterest", "street art", 5), {
    query: "street art",
    maxResults: 5,
  });
});
test("previews isolate media hosts, titles, canonical links and paid content", () => {
  const gallery = normalize("Instagram", examples.Instagram);
  assert.equal(gallery.media?.images.length, 2);
  const pin = normalize("Pinterest", examples.Pinterest);
  assert.equal(formatOf(pin), "Photos & pins");
  assert.equal(pin.media?.alt, "purple castle");
  const html = renderToStaticMarkup(
    createElement(PostMedia, { post: gallery, onOpen() {} }),
  );
  assert.match(html, /Next photo/);
  assert.match(html, /referrerPolicy="no-referrer"/i);
  assert.doesNotMatch(html, /evil\.invalid/);
  assert.equal(
    normalize("Instagram", {
      ...examples.Instagram,
      type: "Video",
      contentFormat: "Reel",
    }).media?.kind,
    "reel",
  );
  for (const input of [
    "http://i.pinimg.com/a",
    "https://i.pinimg.com.foo.org/a",
    "https://i.pinimg.com@evil.example/",
    "https://i.pinimg.com/test.mp4",
    "https://pbs.twimg.com/other.jpg",
  ])
    assert.equal(allowedImage("Pinterest", input), false);
  assert.throws(() =>
    normalize("Pinterest", { ...examples.Pinterest, pinId: "44444" }),
  );
  assert.throws(() =>
    normalize("Medium", { ...examples.Medium, memberOnly: true }),
  );
  assert.throws(() =>
    normalize("Medium", {
      ...examples.Medium,
      postUrl: "https://medium.com/@tester/%2e%2e%2fcontent-123abcdef",
    }),
  );
  const story = normalize("Substack", examples.Substack);
  assert.equal(story.body, "");
  assert.equal(story.url, "https://journal.substack.com/p/field-notes");
  for (const patch of [
    { domain: "attacker.net" },
    { url: "https://journal.substack.com.example/p/field-notes" },
    { url: "https://journal.substack.com/subscribe" },
    { publishedDate: null },
    { publishedDate: "2024-02-31" },
  ])
    assert.throws(() =>
      normalize("Substack", { ...examples.Substack, ...patch }),
    );
});
test("saved format rules match across sources, change previews, and preserve old YouTube posts", () => {
  const c = schema.parse({ ...base, name: "reading", format: "Articles" });
  const posts = selected.map((s) => normalize(s, examples[s]));
  const history = { authors: [], hidden: [], liked: [], saved: [], words: [] };
  const pick = (cfg: typeof c) =>
    rank(
      posts,
      cfg,
      { muted: [], interests: [] },
      history,
      Date.parse(date),
      "personal",
    )
      .map((x) => x.post.source)
      .sort();
  assert.deepEqual(pick(c), ["Medium", "Substack"]);
  assert.deepEqual(pick({ ...c, format: "Photos & pins" }), [
    "Instagram",
    "Pinterest",
  ]);
  assert.equal(formatOf({ source: "YouTube" }), "Videos & reels");
  assert.notEqual(rankingKey(c), rankingKey(base));
  assert.deepEqual(changedRules(base, c), ["Format"]);
});
test(
  "one import is shared across readers and duplicate refreshes",
  { skip: !process.env.TEST_DB },
  async () => {
    const real = global.fetch;
    const sent: string[] = [];
    try {
      global.fetch = async (url, options) => {
        const path = String(url).split("/v1/")[1];
        if (path === "balance") return Response.json({ usd_remaining: 20 });
        const source = selected.find((s) =>
          path.startsWith("data/" + platforms[s].endpoint),
        );
        assert.ok(source);
        if (!options?.body)
          return Response.json(
            contracts[platforms[source].endpoint as keyof typeof contracts],
          );
        const id = new Headers(options.headers).get("Idempotency-Key");
        assert.ok(id);
        sent.push(source);
        return Response.json({
          job_id: id,
          agent: platforms[source].endpoint,
          status: "completed",
          data: [examples[source]],
          row_count: 1,
          usd_charged: cost(source, 1) / 1e6,
        });
      };
      for (let i = 0; i < 2; i++)
        await refresh(
          "offline",
          "street art",
          "shared",
          1,
          undefined,
          selected,
        );
      assert.deepEqual(sent, selected);
      const reads = await Promise.all(
        Array.from({ length: 40 }, () =>
          db.query("select data from posts where run is not null"),
        ),
      );
      for (const r of reads)
        assert.deepEqual(r.rows.map(({ data }) => data.media.kind).sort(), [
          "article",
          "article",
          "gallery",
          "pin",
        ]);
      assert.equal(sent.length, 4);
    } finally {
      global.fetch = real;
      await db.end();
    }
  },
);
