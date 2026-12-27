import { test } from "node:test";
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { importChannels } from "../scripts/channel-library";
import { channelSubscriptions } from "../lib/channels";
import { verifiedReceipt } from "../lib/provenance";

test(
  "channel importer is bounded, deduplicated and skips removed records without buying content",
  { skip: !process.env.TEST_DB },
  async () => {
    const orig = global.fetch;
    let calls = 0;
    const channels = Object.keys(channelSubscriptions);
    const removed = "YouTube:00000000001";
    await db.query("insert into removed(target) values($1)", [removed]);
    global.fetch = async (url, opts) => {
      calls++;
      const id = new URL(String(url)).searchParams.get("channel_id")!;
      const idx = channels.indexOf(id);
      assert.ok(idx >= 0);
      assert.equal(opts?.redirect, "error");
      const author =
        "<author><name>Author</name><uri>https://www.youtube.com/channel/" +
        id +
        "</uri></author>";
      const xml =
        "<feed>" +
        author +
        Array.from({ length: 17 }, (_, i) => {
          const v = (20 * idx + i + 1).toString().padStart(11, "0");
          return (
            "<entry><id>yt:video:" +
            v +
            "</id><yt:channelId>" +
            id +
            "</yt:channelId><yt:videoId>" +
            v +
            "</yt:videoId><title>Game " +
            v +
            '</title><link rel="alternate" href="https://www.youtube.com/watch?v=' +
            v +
            '"/>' +
            author +
            "<published>" +
            new Date(Date.now() - 100000 - i * 1000).toISOString() +
            "</published></entry>"
          );
        }).join("") +
        "</feed>";
      return new Response(xml, {
        headers: { "content-type": "application/atom+xml" },
      });
    };
    try {
      const first = await importChannels();
      assert.deepEqual(first, { requested: 8, inserted: 120, failed: 0 });
      for (let remaining = channels.length - 8; remaining > 0; remaining -= 8) {
        const page = await importChannels();
        assert.equal(page.requested, Math.min(remaining, 8));
        assert.equal(page.inserted, page.requested * 15);
      }
      assert.equal((await importChannels()).requested, 0);
      assert.equal(calls, channels.length);
      assert.equal(
        (await db.query("select * from posts where id=$1", [removed])).rowCount,
        0,
      );
      assert.equal(
        (
          await db.query(
            "select p.id from posts p join runs r on r.id=p.run where " +
              verifiedReceipt,
          )
        ).rowCount,
        channels.length * 15,
      );
      await db.query(
        "update runs set created=created-interval '32 minutes',slot=id::text",
      );
      assert.equal((await importChannels()).inserted, 15);
      assert.equal(
        (await db.query("select * from runs where reserved>0 or charged>0"))
          .rowCount,
        0,
      );
    } finally {
      global.fetch = orig;
      await db.end();
    }
  },
);
