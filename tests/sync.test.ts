import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { choices } from "../lib/source-selection";
import { service } from "../lib/service";
import { base } from "../lib/model";
import {
  approvedTopics,
  sourceLimits,
  reuseMinutes,
  worklist,
  scheduledBatch,
  demandProjection,
} from "../lib/sync-plan";
import { availableMicros, refresh, reserve, cost } from "../lib/worker";
import { endpoint, sources } from "../lib/content";
import contracts from "./contracts.json";
import samples from "./samples.json";

test("restricted and direct demand use the same definition", () => {
  assert.ok(
    readFileSync("scripts/grants.sql", "utf8").includes(
      "create or replace view public.feed_sync_demand as " +
        demandProjection +
        ";",
    ),
  );
});

test("normalize approved topics and reject invalid limits", () => {
  assert.deepEqual(
    approvedTopics(
      "  Open   source,Ｏpen Source,OPEN SOURCE,print,https://x.invalid",
    ),
    ["Open source", "print"],
  );
  assert.throws(() => approvedTopics("??"));
  assert.throws(() => sourceLimits("X=0"));
  assert.throws(() => sourceLimits("X=2,X=3"));
  assert.throws(() => sourceLimits("Invalid=1"));
  assert.deepEqual(sourceLimits("X=2, YouTube=4"), { X: 2, YouTube: 4 });
  const original = process.env.UNFEED_REUSE_HOURS;
  try {
    delete process.env.UNFEED_REUSE_HOURS;
    assert.deepEqual(
      ["YouTube", "X", "Instagram", "Reddit", "Telegram", "Weibo"].map((s) =>
        reuseMinutes(s as (typeof sources)[number]),
      ),
      [5, 10, 20, 360, 720, 1440],
    );
    process.env.UNFEED_REUSE_HOURS = "12";
    assert.equal(reuseMinutes("Reddit"), 720);
    assert.equal(reuseMinutes("Weibo"), 1440);
    process.env.UNFEED_REUSE_HOURS = "5";
    assert.throws(() => reuseMinutes("X"));
  } finally {
    if (original === undefined) delete process.env.UNFEED_REUSE_HOURS;
    else process.env.UNFEED_REUSE_HOURS = original;
  }
});

test(
  "shared sync and private refresh",
  { skip: !process.env.TEST_DB },
  async (t) => {
    const real = global.fetch;
    const now = Date.now;
    Date.now = () => Math.floor(now() / 900000) * 900000 + 100;
    const topic = "Space flight";
    const pair = { topic, source: "X" as const, rows: 2 };
    const pairs = [
      pair,
      { ...pair, source: "YouTube" as const },
      { ...pair, topic: "unwanted" },
    ];
    const list = () => scheduledBatch(pairs, "cycle26", 6);
    let requests = 0,
      starts = 0;
    process.env.UNFEED_DAILY_MICROS = "250000";
    process.env.UNFEED_REUSE_HOURS = "24";
    global.fetch = async (url, init) => {
      requests++;
      const path = String(url).split("/v1/")[1];
      if (path === "balance") return Response.json({ usd_remaining: 5 });
      if (path === "data/" + endpoint.X)
        return Response.json(contracts[endpoint.X as keyof typeof contracts]);
      assert.equal(path, "data/" + endpoint.X + "/run?wait=true");
      const { params } = JSON.parse(String(init?.body));
      assert.equal(params.maxResults, 2);
      starts++;
      return Response.json({
        job_id: "job" + starts,
        agent: endpoint.X,
        status: "completed",
        row_count: 1,
        usd_charged: cost("X", 1) / 1e6,
        data: [
          {
            ...samples.X[0],
            postedDate: new Date(Date.now() - 60000).toISOString(),
            tweetText: "Moon rover lands safely",
          },
        ],
      });
    };
    try {
      await t.test(
        "demand is distinct per reader and platform, excludes removed, paused and unrequested topics",
        async () => {
          assert.equal((await list()).batch.length, 0);
          const [a, b, c, d] = Array.from({ length: 4 }, () => randomUUID());
          for (const id of [a, b, c, d])
            await db.query(
              "insert into accounts(id,handle,salt,verifier) values ($1,$2,'s','v')",
              [id, id],
            );
          await db.query(
            "insert into profiles values($1,$4),($2,$4),($3,$5),('guest',$4)",
            [
              a,
              b,
              c,
              {
                interests: ["Space   flight", "SPACE FLIGHT", "private text"],
                muted: [],
                platforms: ["X"],
              },
              { interests: [topic], muted: [], paused: true },
            ],
          );
          await db.query(
            "insert into algorithms(id,owner,config,public) values('space',$1,$2,true)",
            [a, { ...base, topics: [topic], name: "Space", sources: ["X"] }],
          );
          await db.query(
            "insert into follows values ($1,'space'),('guest','space')",
            [d],
          );
          // Pre-login guest counters and old public refresh markers cannot qualify a job.
          await db.query(
            `insert into write_window values
            ('write:guest',now(),1),('refresh:space:X',now(),1),
            ('write:'||$1,now(),20),('write:'||$2,now(),1),('write:'||$3,now(),1),
            ('write:'||$4,now()-interval '25 hours',1),('read:'||$4,now(),50)`,
            [a, b, c, d],
          );
          assert.equal((await list()).batch.length, 0); // unrelated writes never authorize imports
          await db.query(
            `insert into write_window select distinct marker,
            case when person=$1 then now()-interval '3 hours' else now() end,1
            from (${choices}) c`,
            [d],
          );
          assert.equal((await list()).batch[0].demand, 2);
          await db.query(
            "update write_window set started=now() where person like $1",
            ["pick:" + d + ":%"],
          );
          const { jobs, batch } = await list();
          assert.equal(jobs.length, 3);
          assert.deepEqual(batch, [
            { ...pair, demand: 3, state: "ready", recent: 0 },
          ]);
          assert.equal(requests, 0);
          await db.query("create view feed_sync_demand as " + demandProjection);
          process.env.UNFEED_DEMAND_VIEW = "1";
          assert.deepEqual((await list()).batch, batch);
          await db.query("delete from follows where person=$1", [d]);
          await db.query("delete from profiles where person=$1", [b]);
          assert.equal((await list()).batch[0].demand, 1);
          await db.query("insert into removed(target) values('space')");
          await db.query("delete from profiles where person=$1", [a]);
          assert.equal((await list()).batch.length, 0);
          delete process.env.UNFEED_DEMAND_VIEW;
        },
      );
      await t.test(
        "overlapping workers and slot changes share one paid job, even with case and spacing differences",
        async () => {
          await Promise.all(
            Array.from({ length: 8 }, (_, i) =>
              refresh(
                "fixture",
                i % 2 ? topic : "SPACE    Flight",
                "race" + i,
                5,
                undefined,
                ["X"],
                { X: 2 },
              ),
            ),
          );
          assert.equal(starts, 1);
          const before = requests;
          await refresh("fixture", topic, "later", 3, undefined, ["X"]);
          assert.equal(requests, before);
          process.env.UNFEED_DAILY_MICROS = "1";
          assert.equal(await availableMicros(), 0);
          await refresh("fixture", "Unaffordable", "tiny", 2, undefined, ["X"]);
          assert.equal(requests, before);
          process.env.UNFEED_DAILY_MICROS = "250000";
          assert.equal(await availableMicros(), 250000 - cost("X", 2));
          assert.equal(
            (await worklist([pair], false, "later"))[0].state,
            "warm",
          );
          assert.equal(
            (
              await worklist(
                [{ ...pair, topic: "moon rover", rows: 1 }],
                false,
                "later",
              )
            )[0].state,
            "covered",
          );
          await db.query(
            "update runs set created=now()-interval '25 hours';update posts set fetched=now()-interval '25 hours'",
          );
          assert.equal(
            (await worklist([pair], false, "later"))[0].state,
            "ready",
          );
          await refresh("fixture", topic, "cycle26", 2, undefined, ["X"]);
          assert.equal(starts, 2);
          assert.equal(
            (
              await db.query(
                "select count(*)::int n from posts where run is not null",
              )
            ).rows[0].n,
            1,
          );
          assert.equal((await list()).used, true);
          assert.equal(
            await reserve("Reddit", "Different", 1, "cycle26Reddit"),
            undefined,
          );
        },
      );
      await t.test(
        "empty results cool down and unresolved charges block repeat reservations",
        async () => {
          const id = await reserve("Instagram", "street art", 1, "empty");
          assert.ok(id);
          await db.query(
            "update runs set status='completed',job='none',charged=0 where id=$1",
            [id],
          );
          assert.equal(
            await reserve("Instagram", "StreetArt", 1, "other"),
            undefined,
          );
          const pending = await reserve("X", "late", 1, "held");
          assert.ok(pending);
          await db.query(
            "update runs set created=now()-interval '8 days' where id=$1",
            [pending],
          );
          assert.equal(await reserve("X", "late", 1, "retry"), undefined);
        },
      );
      await t.test(
        "unchanged polls skip ranking and invalidate on reader, feedback, preference, import or removal changes",
        async () => {
          const before = requests;
          const read = (person: string, ifVersion?: string) =>
            service(person, {
              op: "read",
              home: true,
              ifVersion,
            }) as Promise<any>;
          const first = await read("j");
          assert.equal(first.items.length, 1);
          const v = first.syncVersion;
          assert.ok(v);
          assert.deepEqual(await read("j", v), {
            unchanged: true,
            syncVersion: v,
          });
          const other = await read("k", v);
          assert.notEqual(v, other.syncVersion);
          const post = first.items[0].post.id;
          await service("j", {
            op: "react",
            id: post,
            kind: "liked",
            on: true,
          });
          const liked = await read("j", v);
          assert.notEqual(v, liked.syncVersion);
          assert.deepEqual(liked.history.liked, [post]);
          assert.ok((await read("k", other.syncVersion)).unchanged);
          await service("j", {
            op: "prefs",
            prefs: { interests: ["moon"], muted: [] },
          });
          const p = await read("j", liked.syncVersion);
          assert.notEqual(p.syncVersion, liked.syncVersion);
          await db.query("update posts set fetched=now() where id=$1", [post]);
          const fresh = await read("j", p.syncVersion);
          assert.notEqual(fresh.syncVersion, p.syncVersion);
          await db.query("insert into removed(target) values($1)", [post]);
          assert.equal((await read("j", fresh.syncVersion)).items.length, 0);
          assert.equal(before, requests);
        },
      );
    } finally {
      Date.now = now;
      global.fetch = real;
      await db.end();
    }
  },
);
