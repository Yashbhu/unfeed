import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { db } from "../lib/db";
import { requestSources } from "../lib/source-selection";
import { findPosts } from "../lib/find-posts";
import { lookupSources } from "../lib/live-mindcase";
import { cost } from "../lib/mindcase";
import {
  platforms,
  paidSources,
  type Source,
  type PaidSource,
} from "../lib/platforms";
import { reserve } from "../lib/worker";
import { worklist } from "../lib/sync-plan";
import { service } from "../lib/service";
import contracts from "./contracts.json";
import samples from "./samples.json";

test(
  "live Mindcase fills shared gaps, never guest reads, and falls back under one budget",
  { skip: !process.env.TEST_DB },
  async (t) => {
    const viewer = randomUUID(),
      other = randomUUID();
    const real = global.fetch;
    const requests: string[] = [];
    const jobs: { network: PaidSource; params: any; key: string }[] = [];
    let drift = false,
      over = false;
    const settings = async (
      person: string,
      platforms: Source[],
      term: string,
      more = {},
    ) =>
      db.query(
        "insert into profiles values($1,$2) on conflict(person) do update set preferences=excluded.preferences",
        [
          person,
          {
            interests: [term],
            muted: [],
            platforms,
            topicSearch: true,
            ...more,
          },
        ],
      );
    const claim = async (source: Source, word: string) => {
      await settings(viewer, [source], word);
      return (
        await db.query(
          "select * from unfeed_live_claim($1,'home',$2,21200,null,null,3)",
          [viewer, [source]],
        )
      ).rows;
    };
    process.env.MINDCASE_API_KEY = "offline-fixture";
    process.env.UNFEED_LIVE_MICROS = "21200";
    process.env.UNFEED_DAILY_MICROS = "21200";
    global.fetch = async (input, init) => {
      const url = new URL(String(input));
      requests.push(url.host);
      if (url.hostname === "hn.algolia.com")
        return Response.json({ hits: [], page: 0, nbPages: 0 });
      assert.equal(url.hostname, "api.mindcase.co");
      if (url.pathname === "/v1/balance")
        return Response.json({ usd_remaining: 3 });
      const network = paidSources.find((s) =>
        url.pathname.startsWith("/v1/data/" + platforms[s].endpoint),
      )!;
      const cfg = platforms[network];
      if (!init?.body)
        return Response.json(
          drift ? {} : contracts[cfg.endpoint as keyof typeof contracts],
        );
      const params = JSON.parse(String(init.body)).params;
      const n = params[cfg.limit ?? "maxResults"];
      jobs.push({
        network,
        params,
        key: new Headers(init.headers).get("idempotency-key")!,
      });
      const data =
        network === "Instagram"
          ? Array.from({ length: n }, (_, i) => ({
              ...samples.Instagram[0],
              caption: "Eye makeup",
              posted: new Date().toISOString(),
              postUrl: "https://www.instagram.com/p/post_" + i + "/",
            }))
          : [];
      return Response.json({
        status: "completed",
        job_id: "offline" + jobs.length,
        agent: cfg.endpoint,
        data,
        row_count: data.length,
        usd_charged: (cost(network, n) + Number(over)) / 1e6,
      });
    };
    try {
      await db.query("delete from posts where run is null");
      await db.query(
        "insert into accounts(id,handle,salt,verifier) values($1,'liveuser','s','v'),($2,'otherlive','s','v')",
        [viewer, other],
      );
      await t.test(
        "all reviewed connectors can quote a saved, allowed topic offline",
        async () => {
          for (const s of paidSources) {
            assert.ok(lookupSources().includes(s));
            const [row] = await claim(s, "Eye makeup");
            assert.equal(row.network, s);
            assert.equal(row.amount, cost(s, row.remaining));
            assert.equal(row.ticket, null);
          }
        },
      );
      await t.test(
        "no guest, passive, disabled, paused, excluded or uncommitted spend",
        async () => {
          await settings(viewer, ["X"], "Eye makeup");
          await requestSources("a".repeat(64), undefined, true);
          await requestSources(viewer, undefined, true, ["X"]);
          await requestSources(viewer, undefined, true, ["X"], true);
          for (const options of [
            { topicSearch: false },
            { paused: true },
            { muted: ["makeup"] },
            { interests: ["@private"] },
          ]) {
            await settings(viewer, ["X"], "Eye makeup", options);
            await requestSources(viewer, undefined, true);
          }
          assert.equal(requests.length, 0);
        },
      );
      await t.test("deferred work rechecks saved consent", async () => {
        await settings(viewer, ["Instagram"], "eye makeup");
        const after: (() => Promise<void>)[] = [];
        const result = await service(viewer, { op: "checkTopics" }, (task) =>
          after.push(task),
        );
        assert.ok("selection" in result && result.selection?.background);
        assert.equal(after.length, 1);
        await settings(viewer, ["Instagram"], "eye makeup", { paused: true });
        await after[0]();
        assert.equal(requests.length, 0);
      });
      await t.test(
        "concurrent readers buy once and reuse verified rows",
        async () => {
          for (const who of [viewer, other])
            await settings(who, ["Instagram"], "Eye makeup");
          await Promise.all(
            [viewer, other].map((who) => requestSources(who, undefined, true)),
          );
          assert.equal(jobs.length, 1);
          assert.equal(jobs[0].network, "Instagram");
          assert.deepEqual(
            jobs[0].params[platforms.Instagram.field],
            platforms.Instagram.array ? ["eyemakeup"] : "eyemakeup",
          );
          const {
            rows: [receipt],
          } = await db.query("select * from runs where id=$1", [jobs[0].key]);
          assert.equal(receipt.status, "completed");
          assert.match(receipt.query, /^q:[a-f0-9]{64}$/);
          assert.equal(
            (await db.query("select * from posts where run=$1", [jobs[0].key]))
              .rowCount,
            3,
          );
          assert.equal(
            (
              await db.query(
                "select unfeed_live_finish($1,$2,'completed',0,'[]') n",
                [jobs[0].key, receipt.job],
              )
            ).rows[0].n,
            0,
          );
          const before = requests.length;
          await requestSources(viewer, undefined, true);
          assert.equal(requests.length, before);
          assert.equal(
            await reserve("Instagram", "eye makeup", 1, "testAgain"),
            undefined,
          );
          assert.equal(
            (
              await worklist(
                [{ source: "Instagram", topic: "eyemakeup", rows: 1 }],
                false,
                "testAgain",
              )
            )[0].state,
            "warm",
          );
          await db.query(
            "update runs set created=now()-interval '3 hours' where id=$1",
            [jobs[0].key],
          );
          assert.equal((await claim("Instagram", "Eye makeup")).length, 0);
          await db.query(
            "update posts set published=now()-interval '1 year' where run=$1 and id='Instagram:post_2'",
            [jobs[0].key],
          );
          assert.equal(
            (await claim("Instagram", "Eye makeup"))[0].remaining,
            1,
          );
        },
      );
      await t.test(
        "schema drift falls through to the direct adapter without reservation",
        async () => {
          drift = true;
          requests.length = 0;
          await settings(viewer, ["Hacker News"], "planets");
          await requestSources(viewer, undefined, true);
          assert.equal(requests[0], "api.mindcase.co");
          assert.ok(requests.includes("hn.algolia.com"));
          assert.equal(jobs.length, 1);
          drift = false;
        },
      );
      await t.test(
        "Discover buys a bounded missing term, reuses its cooldown and respects a tight daily limit",
        async () => {
          await settings(viewer, ["X"], "Astronomy");
          process.env.UNFEED_LIVE_MICROS = "12400";
          await findPosts(viewer, "galaxies", ["X"]);
          assert.equal(jobs.length, 2);
          assert.equal(jobs[1].params.query, "galaxies");
          assert.equal(jobs[1].params.maxResults, 1);
          const before = requests.length;
          await findPosts(viewer, "galaxies", ["X"]);
          await requestSources(viewer, undefined, true);
          assert.equal(requests.length, before);
        },
      );
      await t.test("billing overrun blocks further jobs", async () => {
        process.env.UNFEED_LIVE_MICROS = "21200";
        over = true;
        await requestSources(viewer, undefined, true);
        assert.equal(jobs.length, 3);
        assert.equal(
          (await db.query("select status from runs where id=$1", [jobs[2].key]))
            .rows[0].status,
          "overrun",
        );
        assert.equal((await claim("YouTube", "Space")).length, 0);
      });
    } finally {
      global.fetch = real;
      await db.end();
    }
  },
);
