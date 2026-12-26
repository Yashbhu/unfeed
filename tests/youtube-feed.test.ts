import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { normalize } from "../lib/content";
import { verifiedReceipt } from "../lib/provenance";
import { service } from "../lib/service";
import { videoEntries, directVideos } from "../lib/youtube-feed";
import type { State } from "../app/home";

const channel = "UC" + "A".repeat(22);
const authorUrl = "https://www.youtube.com/channel/" + channel;
const video = "123456789_X";
const date = new Date(Date.now() - 30000).toISOString();
const xml = `<feed><author><uri>${authorUrl}</uri></author>
<entry><id>yt:video:${video}</id><yt:channelId>${channel}</yt:channelId><yt:videoId>${video}</yt:videoId>
<title>Tea &amp; coffee</title><link rel="alternate" href="https://www.youtube.com/shorts/${video}"/>
<author><name>Test</name><uri>${authorUrl}</uri></author><published>${date}</published>
<media:group><media:community><media:statistics views="500"/></media:community></media:group></entry></feed>`;
test("video identity and channel must agree, links and dates are bounded", () => {
  const [p] = videoEntries(xml, channel);
  assert.equal(p.title, "Tea & coffee");
  assert.equal(p.url, "https://www.youtube.com/watch?v=" + video);
  assert.equal(p.views, 500);
  for (const bad of [
    xml.replace(video, "mismatch"),
    xml.replace("/shorts/", "/other/"),
    xml.replace(date, "2001-01-01"),
    xml.replace("yt:channelId>UC", "yt:channelId>XX"),
  ])
    assert.deepEqual(videoEntries(bad, channel), []);
  assert.throws(() => videoEntries(xml, channel.replace("A", "B")));
  assert.throws(() => videoEntries("<!DOCTYPE feed>" + xml, channel));
  assert.throws(() => videoEntries(xml + "<", channel));
});
test(
  "free video rotation shares checks, validates tickets, excludes removed videos and never schedules paid work",
  { skip: !process.env.TEST_DB },
  async () => {
    const real = global.fetch;
    let calls = 0;
    const query = {
      op: "read",
      home: true,
      channel: "YouTube",
      refresh: "active",
    };
    const read = () => service(randomUUID(), query) as Promise<State>;
    const age = () =>
      db.query(
        "update runs set created=now()-interval '6 minutes',slot=id::text where provider='youtube-atom'",
      );
    global.fetch = async (url) => {
      calls++;
      assert.equal(
        String(url),
        "https://www.youtube.com/feeds/videos.xml?channel_id=" + channel,
      );
      return new Response(xml, {
        headers: { "Content-Type": "text/xml; charset=UTF-8" },
      });
    };
    try {
      assert.equal((await directVideos()).requested, 0);
      const seed = normalize("YouTube", {
        videoUrl: "https://www.youtube.com/watch?v=abcdefghijk",
        channel: "Test",
        channelId: channel,
        title: "Old story",
        published: date,
      });
      const run = randomUUID();
      await db.query(
        "insert into runs(id,slot,source,query,reserved,status,job) values($1,'ref','YouTube','test',1500,'completed','ref')",
        [run],
      );
      await db.query(
        "insert into posts(id,source,published,data,run) values($1,'YouTube',$2,$3,$4)",
        [seed.id, seed.date, seed, run],
      );
      const hits = await Promise.all([read(), read(), read()]);
      assert.equal(calls, 1);
      for (const result of hits)
        assert.ok(result.items.some((i) => i.post.id === "YouTube:" + video));
      assert.equal((await directVideos()).requested, 0);
      await age();
      assert.equal((await directVideos()).inserted, 0);
      assert.equal(calls, 2);
      assert.equal(
        (
          await db.query(
            "select * from posts p join runs r on p.run=r.id where " +
              verifiedReceipt,
          )
        ).rowCount,
        2,
      );
      assert.equal(
        (
          await db.query(
            "select * from write_window where person like 'member-refresh:%'",
          )
        ).rowCount,
        0,
      );
      await age();
      const {
        rows: [ticket],
      } = await db.query("select * from unfeed_claim_videos()");
      const submit = (post: object | null) =>
        db.query("select unfeed_finish_video($1,$2,$3)", [
          ticket.ticket,
          "atom:" + "a".repeat(64),
          post,
        ]);
      await assert.rejects(
        submit({ ...seed, creator: channel.replace("A", "B") }),
        /Invalid channel video/,
      );
      await assert.rejects(
        submit({ ...seed, url: "https://example.invalid" }),
        /Invalid channel video/,
      );
      await submit(null);
      await assert.rejects(submit(seed), /ticket/);
      await age();
      await db.query("insert into removed(target) values($1)", [seed.id]);
      assert.equal((await directVideos()).requested, 0);
      assert.equal(
        (await db.query("select sum(reserved) total from runs")).rows[0].total,
        "1500",
      );
    } finally {
      global.fetch = real;
      await db.end();
    }
  },
);
