import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { base } from "../lib/model";
import { service } from "../lib/service";
import { topicItems, safeKeyword, fetchTopic } from "../lib/topic-feeds";
import { fillTopics } from "../lib/topic-search";
import { verifiedReceipt } from "../lib/provenance";
import { worklist } from "../lib/sync-plan";
import { topicSchema } from "../scripts/topic-schema";

const now = new Date(Date.now() - 60000).toISOString();
const pin = {
  id: "1234567890123",
  title: "Summer makeup ideas",
  created_at: now,
  board_owner: { username: "artist" },
  media: { images: { "600x": { url: "https://i.pinimg.com/600x/test.jpg" } } },
};
const insta = {
  id: "12345678222",
  permalink: "https://www.instagram.com/reel/Abcd-123/",
  caption: "#makeup tutorial",
  timestamp: now,
  media_type: "VIDEO",
};
const medium = (i: number, topic = "Makeup") => {
  const id = String(i).padStart(12, "0");
  return (
    "<item><guid>https://medium.com/p/" +
    id +
    "</guid><title>" +
    topic +
    " study " +
    i +
    "</title><link>https://medium.com/@author/example-" +
    id +
    "</link><dc:creator>Sample author</dc:creator><pubDate>" +
    now +
    "</pubDate></item>"
  );
};
const xml = (items: string) =>
  new Response("<rss><channel>" + items + "</channel></rss>", {
    headers: { "Content-Type": "application/xml" },
  });
const save = (id: string, patch: object) =>
  service(id, { op: "settings", patch }) as Promise<{
    selection?: {
      missing: string[];
      libraryOnly: string[];
      search: { added: number; failed: string[] };
    };
  }>;
test("topic RSS uses verified tags without ingesting article bodies or inventing matches", () => {
  const body =
    "<rss><channel>" +
    medium(1, "Foundation tips").replace(
      "</item>",
      "<category><![CDATA[makeup]]></category><category>skin-care</category><category>makeup</category>" +
        "<category>https://invalid.example</category><description>private contents</description></item>",
    ) +
    medium(2, "Other") +
    "</channel></rss>";
  const posts = topicItems("Medium", "makeup", body);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].body, "#makeup #skin-care");
  assert.equal(topicItems("Medium", "skin care", body).length, 1);
  assert.equal(topicItems("Medium", "private", body).length, 0);
  assert.equal(topicItems("Medium", "unrelated", body).length, 0);
});

test("strict topic identities and matching, no user URLs or query operators", () => {
  for (const term of [
    "https://example.com",
    "@name",
    "artist@example.com",
    "foo OR site:google.com",
    "a",
    "2000",
    "abc123456",
    "foo&max=400",
  ])
    assert.equal(safeKeyword(term), undefined);
  assert.equal(safeKeyword("  Eye   Makeup "), "eye makeup");
  const decode = (r: unknown) =>
    topicItems("Instagram", "makeup", JSON.stringify({ data: [r] }));
  assert.equal(decode(insta)[0].url, insta.permalink);
  assert.equal(decode({ ...insta, caption: "a random post" }).length, 0);
  assert.throws(() =>
    decode({
      ...insta,
      permalink: "https://www.instagram.com.evil.example/reel/Abcd-123/",
    }),
  );
  const summary = topicItems(
    "Pinterest",
    "makeup",
    JSON.stringify({
      items: [{ id: pin.id, title: pin.title, media: pin.media }],
    }),
  )[0];
  assert.equal(summary.dateBasis, "discovered");
  assert.equal(summary.author, "Pinterest");
  const pins = topicItems(
    "Pinterest",
    "makeup",
    JSON.stringify({ items: [pin] }),
  );
  assert.equal(pins[0].url, "https://www.pinterest.com/pin/1234567890123/");
  assert.ok(pins[0].media?.images.length);
  assert.equal(
    topicItems(
      "Pinterest",
      "makeup",
      JSON.stringify({
        items: [{ ...pin, created_at: "2001-02-03T12:00:00Z" }],
      }),
    ).length,
    0,
  );
});
test(
  "signed-in public topic retrieval and reuse",
  { skip: !process.env.TEST_DB },
  async (t) => {
    const real = global.fetch;
    const member = randomUUID(),
      other = randomUUID(),
      guest = "c".repeat(64);
    const saved = { ...process.env };
    const calls: URL[] = [];
    const profile = {
      topicSearch: true,
      platforms: ["Medium"],
      interests: ["makeup"],
    };
    try {
      for (const name of [
        "IG_SEARCH_TOKEN",
        "PINTEREST_SEARCH_TOKEN",
        "THREADS_SEARCH_TOKEN",
        "YOUTUBE_SEARCH_KEY",
      ])
        delete process.env[name];
      await db.query(topicSchema);
      await db.query(
        "insert into accounts(id,handle,salt,verifier) values($1,'a','s','v'),($2,'b','s','v')",
        [member, other],
      );
      global.fetch = async (input, init) => {
        const u = new URL(String(input));
        calls.push(u);
        assert.equal(init?.redirect, "error");
        assert.ok(init?.signal);
        if (u.href === "https://medium.com/feed/tag/makeup")
          return xml(
            [1, 2, 3, 4, 5, 6, 7].map((i) => medium(i)).join("") +
              medium(8, "Cars"),
          );
        if (u.href === "https://medium.com/feed/tag/sarvam-ai")
          return xml(
            medium(50, "Sarvam AI").replace(
              "</item>",
              "<category>IndieGames</category></item>",
            ),
          );
        if (u.href === "https://medium.com/feed/tag/empty-lookup")
          return xml(medium(51, "Unrelated"));
        if (u.host === "hn.algolia.com")
          return new Response("blocked", { status: 429 });
        if (u.host === "graph.facebook.com") {
          assert.equal(
            new Headers(init?.headers).get("authorization"),
            "Bearer fixture",
          );
          return Response.json({
            data: u.pathname.endsWith("ig_hashtag_search")
              ? [{ id: "56789" }]
              : [insta],
          });
        }
        if (u.host === "api.pinterest.com")
          return Response.json({
            items: [{ id: pin.id, title: pin.title, media: pin.media }],
          });
        throw Error("Unexpected network");
      };
      await t.test(
        "guests, samples, old profiles, muted terms and previews cannot trigger topic lookups",
        async () => {
          await save(guest, profile);
          await save(member, profile);
          assert.equal(calls.length, 0);
          await db.query("delete from posts where run is null");
          await save(other, { ...profile, topicSearch: false });
          await save(member, { ...profile, muted: ["makeup"] });
          await service(member, {
            op: "read",
            home: true,
            preview: {
              ...base,
              name: "preview",
              topics: ["makeup"],
              topicSearch: true,
            },
          });
          await save(member, {
            ...profile,
            muted: [],
            interests: ["artist@example.com"],
          });
          await save(member, { ...profile, paused: true });
          assert.equal(calls.length, 0);
        },
      );
      await t.test(
        "different accounts share a single fetch, removed IDs stay removed, subsequent reader reuses coverage",
        async () => {
          await db.query(
            "insert into removed(target) values ('Medium:000000000001')",
          );
          await Promise.all([
            save(member, { ...profile, paused: false }),
            save(other, profile),
          ]);
          assert.deepEqual(
            calls.map((u) => u.href),
            ["https://medium.com/feed/tag/makeup"],
          );
          const r = await db.query(
            `select p.id,r.query from posts p join runs r on r.id=p.run where ${verifiedReceipt}`,
          );
          assert.ok(r.rowCount && r.rowCount >= 3);
          assert.ok(
            !r.rows.some(
              (x) =>
                x.id.endsWith("001") ||
                x.id.endsWith("008") ||
                x.query.includes("makeup"),
            ),
          );
          assert.deepEqual(
            (await save(member, profile)).selection?.missing,
            [],
          );
          assert.equal(calls.length, 1);
          const view = (await service(member, { op: "read", home: true })) as {
            items: { post: { source: string; title: string } }[];
          };
          assert.ok(
            view.items.length > 0 &&
              view.items.every(
                (x) =>
                  x.post.source === "Medium" && x.post.title.includes("Makeup"),
              ),
          );
        },
      );
      await t.test(
        "unconfigured networks stay honest and official response fixtures retain native URLs",
        async () => {
          const only = { ...profile, platforms: ["Pinterest", "Instagram"] };
          const before = await save(member, only);
          assert.deepEqual(before.selection?.libraryOnly, [
            "Instagram",
            "Pinterest",
          ]);
          assert.equal(calls.length, 1);
          process.env.IG_SEARCH_TOKEN = "fixture";
          process.env.IG_GRAPH_VERSION = "v23.0";
          process.env.IG_SEARCH_USER_ID = "123456";
          process.env.PINTEREST_SEARCH_TOKEN = "fixture";
          const after = await save(member, only);
          assert.equal(after.selection?.search.added, 2);
          assert.equal(calls.length, 4);
          assert.ok(calls.every((c) => !c.href.includes("fixture")));
          const home = (await service(member, { op: "read", home: true })) as {
            items: { post: { source: string; url: string } }[];
          };
          assert.deepEqual(home.items.map((p) => p.post.source).sort(), [
            "Instagram",
            "Pinterest",
          ]);
          // Active refresh reuses the same cooldown, without general network checks.
          await service(member, { op: "read", home: true, refresh: "active" });
          assert.equal(calls.length, 4);
          const again = await save(other, only);
          assert.equal(again.selection?.search.added, 0);
          assert.equal(calls.length, 4);
          const [paid] = await worklist(
            [{ source: "Instagram", topic: "makeup", rows: 1 }],
            false,
            "dry",
          );
          assert.equal(paid.state, "covered");
        },
      );
      await t.test(
        "owned feed checks run on save, network failures are cached, no credentials in receipts",
        async () => {
          const reply = (await service(member, {
            op: "save",
            publish: false,
            config: {
              ...base,
              name: "looks",
              topics: ["makeup"],
              sources: ["Instagram"],
              topicSearch: true,
            },
          })) as { id: string };
          assert.ok(reply.id);
          assert.equal(
            (await fillTopics(other, "feed-" + reply.id)).checked.length,
            0,
          );
          const failure = { ...profile, platforms: ["Hacker News"] };
          assert.deepEqual(
            (await save(other, failure)).selection?.search.failed,
            ["Hacker News"],
          );
          await save(member, failure);
          assert.equal(calls.length, 5);
          const l = await db.query(
            "select * from runs where provider='topic-search'",
          );
          assert.ok(
            l.rows.every(
              (r) =>
                !r.reserved &&
                !Number(r.charged) &&
                !JSON.stringify(r).includes("fixture"),
            ),
          );
          await assert.rejects(
            db.query("select unfeed_topic_finish($1,null,'[]')", [
              l.rows[0].id,
            ]),
            /expired/,
          );
          await assert.rejects(
            fetchTopic(
              "Instagram",
              "https://example.com",
              AbortSignal.timeout(50),
            ),
          );
        },
      );
      await t.test(
        "one submit serves the library, then retrieves only current signed-in topics",
        async () => {
          const before = calls.length;
          const quick = (person: string, term: string) =>
            service(person, {
              op: "settings",
              quick: true,
              reader: { order: "personal" },
              patch: {
                ...profile,
                interests: [term],
                paused: false,
                muted: [],
              },
            }) as Promise<{
              reader: { items: { post: { title: string } }[] };
              selection?: { checking?: boolean };
            }>;
          const check = (person: string) =>
            service(person, { op: "checkTopics" }) as Promise<{
              selection?: { search?: { added: number } };
            }>;
          assert.equal((await quick(guest, "sarvam ai")).selection, undefined);
          await assert.rejects(check(guest), /Sign in/);
          await assert.rejects(
            service(other, { op: "checkTopics", term: "uncommitted" }),
          );
          const first = await quick(other, "sarvam ai");
          assert.equal(first.selection?.checking, true);
          assert.equal(
            first.reader.items.some((r) => r.post.title.includes("Sarvam AI")),
            false,
          );
          assert.equal(calls.length, before);
          await db.query(
            "update profiles set preferences=preferences||'{\"topicSearch\":false}'::jsonb where person=$1",
            [other],
          );
          assert.equal((await check(other)).selection, undefined);
          assert.equal(calls.length, before);
          await quick(other, "sarvam ai");
          assert.equal((await check(other)).selection?.search?.added, 1);
          assert.equal(calls.length, before + 1);
          const found = (await service(guest, {
            op: "indexSearch",
            term: "indie games",
          })) as { entries: import("../lib/discovery").Entry[] };
          assert.ok(found.entries.some((e) => e.id === "Medium:000000000050"));
          const { discover } = await import("../lib/discovery");
          assert.equal(
            discover([], found.entries, "indie games").Posts.length,
            1,
          );
          assert.equal(
            (await quick(guest, "indie games")).reader.items.filter((r) =>
              r.post.title.includes("Sarvam AI"),
            ).length,
            1,
          );
          assert.equal(calls.length, before + 1);
          const cached = await quick(member, "sarvam ai");
          assert.ok(
            cached.reader.items.some((r) => r.post.title.includes("Sarvam AI")),
          );
          await check(member);
          assert.equal(calls.length, before + 1);
          await quick(other, "empty lookup");
          await check(other);
          await check(other);
          assert.equal(calls.length, before + 2);
          await db.query(
            "update runs set created=created-interval '16 minutes' where provider='topic-search' and source='Medium'",
          );
          await check(member);
          assert.equal(
            calls.length,
            before + 2,
            "positive results remain shared for four hours",
          );
          await check(other);
          assert.equal(
            calls.length,
            before + 3,
            "empty sources retry after 15 minutes",
          );
        },
      );
    } finally {
      global.fetch = real;
      for (const k of [
        "IG_SEARCH_TOKEN",
        "IG_SEARCH_USER_ID",
        "IG_GRAPH_VERSION",
        "PINTEREST_SEARCH_TOKEN",
        "THREADS_SEARCH_TOKEN",
        "YOUTUBE_SEARCH_KEY",
      ])
        if (saved[k] === undefined) delete process.env[k];
        else process.env[k] = saved[k];
      await db.end();
    }
  },
);

test("search results require source IDs, matching text and recent timestamps", () => {
  const body = {
    id: { videoId: "B8B12345678" },
    snippet: {
      title: "Eye makeup tutorial",
      channelTitle: "Artist",
      channelId: "UC" + "a".repeat(22),
      publishedAt: now,
    },
  };
  const [video] = topicItems(
    "YouTube",
    "eye makeup",
    JSON.stringify({ items: [body] }),
  );
  assert.equal(video.url, "https://www.youtube.com/watch?v=B8B12345678");
  const thread = {
    username: "artist",
    text: "#eyemakeup look",
    timestamp: now,
    shortcode: "abcDEF123",
    permalink: "https://www.threads.com/@artist/post/abcDEF123",
  };
  assert.equal(
    topicItems("Threads", "eye makeup", JSON.stringify({ data: [thread] }))[0]
      .url,
    thread.permalink,
  );
  assert.throws(() =>
    topicItems(
      "Threads",
      "makeup",
      JSON.stringify({ data: [{ ...thread, username: "impostor" }] }),
    ),
  );
  const hit = {
    objectID: "12345678",
    author: "artist",
    title: "Makeup tools",
    created_at: now,
  };
  assert.equal(
    topicItems("Hacker News", "makeup", JSON.stringify({ hits: [hit] }))[0].id,
    "Hacker News:12345678",
  );
  assert.deepEqual(
    topicItems(
      "Hacker News",
      "makeup",
      JSON.stringify({ hits: [{ ...hit, title: "unrelated post" }] }),
    ),
    [],
  );
});
