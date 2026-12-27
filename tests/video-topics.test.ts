import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { service } from "../lib/service";
import { db } from "../lib/db";
import { verifiedReceipt } from "../lib/provenance";
import { normalize } from "../lib/content";
import type { State } from "../app/home";
import type { Selection } from "../lib/source-selection";

test(
  "YouTube topics without a key use only relevant public channels and preserve the selected topic",
  { skip: !process.env.TEST_DB },
  async () => {
    const original = global.fetch,
      key = process.env.YOUTUBE_SEARCH_KEY;
    const account = randomUUID(),
      other = randomUUID(),
      guest = "f".repeat(64);
    delete process.env.YOUTUBE_SEARCH_KEY;
    const calls: string[] = [];
    const save = (person: string, word: string, topicSearch = true) =>
      service(person, {
        op: "settings",
        patch: { platforms: ["YouTube"], interests: [word], topicSearch },
        reader: { order: "personal" },
      }) as Promise<{ selection?: Selection; reader: State }>;
    const now = new Date(Date.now() - 60000).toISOString();
    const past = "UC" + "r".repeat(22);
    try {
      await db.query("delete from posts where run is null");
      await db.query(
        "insert into accounts(id,handle,salt,verifier) values($1,'reader','s','v'),($2,'second','s','v')",
        [account, other],
      );
      const id = randomUUID();
      const old = normalize("YouTube", {
        videoUrl: "https://www.youtube.com/watch?v=Abcd1234567",
        title: "Building a violin by hand",
        channelId: past,
        channel: "Maker",
        published: now,
      });
      await db.query(
        "insert into runs(id,slot,source,query,reserved,status,job) values($1,'ref','YouTube','test',1500,'completed','ref')",
        [id],
      );
      await db.query(
        "insert into posts(id,source,published,data,run) values($1,'YouTube',$2,$3,$4)",
        [old.id, old.date, old, id],
      );
      global.fetch = async (input, init) => {
        const url = new URL(String(input));
        const channel = url.searchParams.get("channel_id")!;
        assert.match(channel, /^UC[\w-]{22}$/);
        assert.equal(
          url.href,
          "https://www.youtube.com/feeds/videos.xml?channel_id=" + channel,
        );
        assert.equal(init?.redirect, "error");
        assert.ok(init?.signal);
        calls.push(channel);
        const link = "https://www.youtube.com/channel/" + channel;
        const post = (title: string, n: number) => {
          const vid = "Cat" + String(calls.length * 20 + n).padStart(8, "0");
          return `<entry><id>yt:video:${vid}</id><yt:channelId>${channel}</yt:channelId><yt:videoId>${vid}</yt:videoId><title>${title}</title><link rel="alternate" href="https://www.youtube.com/watch?v=${vid}"/><author><name>Channel ${calls.length}</name><uri>${link}</uri></author><published>${now}</published><media:group><media:community><media:statistics views="321"/></media:community></media:group></entry>`;
        };
        const titles =
          channel === past
            ? ["New violin strings"]
            : calls.length === 1 ? ["How cats land on their feet", "A rescue cat comes home"] : [
                "A cat in a hammock",
                "Two cats asleep",
                "Catering tips",
                "Bonus episode",
              ];
        return new Response(
          `<feed><author><uri>${link}</uri></author>${titles.map(post).join("")}</feed>`,
          { headers: { "Content-Type": "application/atom+xml" } },
        );
      };
      await save(guest, "cats");
      await save(account, "cats", false);
      assert.equal(calls.length, 0);
      await Promise.all([save(account, "cats"), save(other, "cats")]);
      assert.equal(new Set(calls).size, 2);
      assert.equal(calls.length, 2);
      const feed = (await service(account, {
        op: "read",
        home: true,
        channel: "YouTube",
      })) as State;
      assert.equal(feed.items.length, 4);
      for (const row of feed.items) {
        assert.equal(row.post.views, 321);
        assert.equal(row.post.source, "YouTube");
        assert.match(row.post.title, /\bcats?\b/);
        assert.ok(!row.discovery && row.matchedTopics?.includes("cats"));
      }
      const receipts = await db.query(
        "select r.charged,p.data->>'creator' creator,split_part(r.slot,':',3) desk from posts p join runs r on r.id=p.run where r.provider='topic-search' and " +
          verifiedReceipt,
      );
      assert.equal(receipts.rows.length, 4);
      assert.ok(
        receipts.rows.every(
          (x) => Number(x.charged) === 0 && x.desk === "@" + x.creator,
        ),
      );
      await save(other, "cats");
      assert.equal(calls.length, 2);
      assert.equal(
        (await save(account, "nonexistentword")).reader.items.length,
        0,
      );
      assert.equal(calls.length, 2);
      const learned = await save(account, "violin");
      assert.equal(calls[2], past);
      assert.ok(
        learned.reader.items.some(
          (row) => row.post.title === "New violin strings",
        ),
      );
      assert.equal(
        (
          await db.query(
            "select from runs where provider='mindcase' and id<>$1",
            [id],
          )
        ).rowCount,
        0,
      );
    } finally {
      global.fetch = original;
      if (key === undefined) delete process.env.YOUTUBE_SEARCH_KEY;
      else process.env.YOUTUBE_SEARCH_KEY = key;
      await db.end();
    }
  },
);
