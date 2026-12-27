import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { retrievePublic } from "../lib/native-retrieval";
import { topicItems, continuation } from "../lib/topic-feeds";
import { federationURL } from "../lib/federation";
import { normalize } from "../lib/content";
import { verifiedReceipt } from "../lib/provenance";
import { service } from "../lib/service";
import { paidSources, federation, sources } from "../lib/platforms";
import { topicProviders } from "../lib/direct-sources";
const now = Date.now(),
  date = new Date(now - 30000).toISOString();
const user = {
  username: "writer",
  acct: "writer",
  url: "https://mastodon.social/@writer",
  indexable: true,
  bot: false,
  locked: false,
  id: "512",
};
const status = {
  id: "3198432786",
  account: user,
  visibility: "public",
  url: user.url + "/3198432786",
  sensitive: false,
  spoiler_text: "",
  reblog: null,
  in_reply_to_id: null,
  created_at: date,
  replies_count: 0,
  favourites_count: 2,
  content:
    '<p>Daylight &amp; studio tests<br><a href="https://example.com">#makeup</a></p>',
  tags: [{ name: "makeup" }],
};
const uuid = randomUUID(),
  origin = "https://video.example.org";
const video = {
  uuid,
  name: "Everyday makeup",
  description: "Before and after",
  url: origin + "/videos/watch/" + uuid,
  nsfw: false,
  isLive: false,
  privacy: { id: 1 },
  publishedAt: date,
  likes: 6,
  comments: 9,
  views: 50,
  account: {
    url: origin + "/accounts/alex",
    name: "alex",
    host: "video.example.org",
  },
  channel: {
    url: origin + "/video-channels/natural",
    name: "natural",
    displayName: "Natural",
    host: "video.example.org",
  },
};
const read = (key: "Mastodon" | "PeerTube", data: unknown) =>
  topicItems(key, "makeup", JSON.stringify(data), now);
test("status identity, public index consent, freshness, safe text and hashtags are required", () => {
  const [p] = read("Mastodon", [status, status]);
  assert.equal(p.body, "Daylight & studio tests #makeup");
  assert.equal(p.author, "@writer");
  for (const props of [
    { account: { ...user, bot: true } },
    { account: { ...user, locked: true } },
    { account: { ...user, indexable: false } },
    { account: { ...user, acct: "other" } },
    { content: "<script>#makeup</script>" },
    { spoiler_text: "CW" },
    { sensitive: true },
    { visibility: "unlisted" },
    { in_reply_to_id: "1" },
    { reblog: {} },
    { id: "99" },
    { tags: [] },
    { created_at: "2001-01-01T00:00:00Z" },
  ]) {
    assert.equal(read("Mastodon", [{ ...status, ...props }]).length, 0);
  }
});
test("video identity must agree with owner and channel, with no private, live, mature or stale videos", () => {
  const list = (x: object) =>
    read("PeerTube", { data: [{ ...video, ...x }], total: 1 });
  assert.equal(list({})[0].views, 50);
  for (const props of [
    { nsfw: true },
    { privacy: { id: 2 } },
    { isLive: true },
    { channel: { ...video.channel, host: "bogus.example.org" } },
    { url: video.url + "?tracking=X" },
    { uuid: randomUUID() },
    { originallyPublishedAt: "2001-01-01T00:00:00Z" },
    { name: "unrelated" },
  ])
    assert.equal(list(props).length, 0);
});
test("pagination never follows response URLs and rejects loops", () => {
  const page = Array(20).fill(status);
  assert.equal(continuation("Mastodon", JSON.stringify(page)), status.id);
  assert.equal(
    continuation("Mastodon", JSON.stringify(page), status.id),
    undefined,
  );
  assert.equal(
    continuation("PeerTube", JSON.stringify({ total: 44, data: page })),
    "20",
  );
  assert.equal(
    continuation("PeerTube", JSON.stringify({ total: 40, data: page }), "20"),
    undefined,
  );
  for (const key of federation) {
    assert.throws(() => federationURL(key, "makeup", "https://example.com"));
    assert.ok(!(paidSources as readonly string[]).includes(key));
  }
  assert.equal(
    federationURL("Mastodon", "indie games").pathname,
    "/api/v1/timelines/tag/indiegames",
  );
});
test(
  "new public sources share the operator index with signed-in members and never trigger paid jobs",
  { skip: !process.env.TEST_DB },
  async () => {
    const orig = global.fetch;
    const calls: string[] = [];
    try {
      await db.query("delete from posts where run is null");
      global.fetch = async (input, init) => {
        const url = new URL(String(input));
        calls.push(url.hostname);
        assert.equal(init?.redirect, "error");
        if (url.hostname === "mastodon.social") return Response.json([status]);
        if (url.hostname === "sepiasearch.org")
          return Response.json({ data: [video], total: 1 });
        throw Error("Unexpected network");
      };
      const request = { topic: "makeup", sources: [...federation] };
      assert.equal((await retrievePublic(request)).results.length, 0);
      assert.deepEqual(calls, []);
      const first = await retrievePublic({ ...request, refresh: true });
      assert.equal(first.results.length, 2);
      assert.equal(
        first.results.every((r) => r.provider === "topic-search"),
        true,
      );
      const id = randomUUID();
      await db.query(
        "insert into accounts(id,handle,salt,verifier) values($1,'native','s','v')",
        [id],
      );
      await service(id, {
        op: "settings",
        patch: {
          topicSearch: true,
          platforms: federation,
          interests: ["makeup"],
        },
      });
      const reader = await service(id, { op: "read", home: true });
      assert.ok("items" in reader && reader.items?.length === 2);
      const again = await retrievePublic({
        ...request,
        refresh: true,
        sources: ["Mastodon"],
      });
      assert.equal(again.results.length, 1);
      assert.equal(again.results[0].post.source, "Mastodon");
      assert.deepEqual(calls.sort(), ["mastodon.social", "sepiasearch.org"]);
      await db.query(
        "update posts set data=jsonb_set(data,'{url}',to_jsonb('https://bad.example.org/'::text)) where source='Mastodon'",
      );
      assert.equal(
        (
          await db.query(
            "select from posts p join runs r on p.run=r.id where " +
              verifiedReceipt,
          )
        ).rowCount,
        1,
      );
      assert.equal(
        (
          await db.query(
            "select from runs where reserved<>0 or provider='mindcase'",
          )
        ).rowCount,
        0,
      );
      assert.equal(
        (await db.query("select from write_window where person like 'pick:%'"))
          .rowCount,
        0,
      );
      assert.equal(
        (
          await db.query(
            "select from unfeed_page_claim('guest','home',$1,25,false)",
            [topicProviders],
          )
        ).rowCount,
        0,
      );
      const { rowCount } = await db.query(
        "select from unfeed_library_claim(array['landscapes'],$1,false)",
        [topicProviders],
      );
      assert.ok(rowCount && rowCount <= 10);
      assert.equal(sources.length, paidSources.length + 4);
      const creator = "UC" + "a".repeat(22);
      const seed = normalize("YouTube", {
        videoUrl: "https://www.youtube.com/watch?v=abcdefghijk",
        channel: "Native",
        channelId: creator,
        title: "test",
        published: date,
      });
      const ticket = randomUUID();
      await db.query(
        "insert into runs(id,slot,source,query,provider,status,job,reserved,charged) values ($1,$2,'YouTube',$3,'topic-search','completed',$4,0,0)",
        [
          ticket,
          "topic:" + ticket,
          "q:" + "a".repeat(64),
          "topic:" + "b".repeat(64),
        ],
      );
      await db.query(
        "insert into posts(id,source,published,data,run) values ($1,'YouTube',$2,$3,$4)",
        [seed.id, date, seed, ticket],
      );
      assert.deepEqual(
        (await db.query("select channel from unfeed_claim_videos()")).rows,
        [{ channel: creator }],
      );
    } finally {
      global.fetch = orig;
      await db.end();
    }
  },
);
