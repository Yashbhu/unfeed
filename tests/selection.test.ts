import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST } from "../app/api/route";
import { db } from "../lib/db";
import { sessionCookie } from "../lib/session-cookie";
import { personId } from "../lib/person";
import { base } from "../lib/model";
import { service } from "../lib/service";
import { ingest } from "../lib/import";
import { publicFeeds, publicSources } from "../lib/public-feeds";
import {
  paidSources as sources,
  platforms,
  type PaidSource as Source,
} from "../lib/platforms";
import { scheduledBatch, worklist, demandProjection } from "../lib/sync-plan";
import { refresh, cost } from "../lib/worker";
import samples from "./samples.json";
import contracts from "./contracts.json";

test(
  "signed-in selection fills shared gaps only",
  { skip: !process.env.TEST_DB },
  async (t) => {
    const real = global.fetch;
    const user = randomUUID(),
      other = randomUUID();
    const cookie = randomBytes(32).toString("hex");
    const topic = "Rockets";
    const paid = sources.filter(
      (s) => s !== "Hacker News" && !(s in publicFeeds),
    );
    const publishers = new Set<string>();
    const jobs: { source: Source; rows: number }[] = [];
    let checks = 0,
      free = 0,
      onSchema: (() => Promise<void>) | undefined;
    const pairs = (
      target: number,
      list: readonly Source[] = paid,
      search = topic,
    ) => list.map((source) => ({ source, topic: search, rows: target }));
    const plan = (
      target: number,
      slot = "scheduled123",
      list: readonly Source[] = paid,
    ) => scheduledBatch(pairs(target, list), slot, 6);
    const run = (selected: readonly Source[], cap: number, slot: string) =>
      refresh(
        "fixture",
        topic,
        slot,
        cap,
        undefined,
        selected,
        {},
        { starter: topic },
      );
    async function save(patch: object, token?: string) {
      const origin = process.env.APP_ORIGIN || "http://localhost:3000";
      const body = JSON.stringify({ op: "settings", patch, person: user });
      const response = await POST(
        new NextRequest(origin + "/api", {
          method: "POST",
          headers: {
            origin,
            host: new URL(origin).host,
            "content-type": "application/json",
            "content-length": String(Buffer.byteLength(body)),
            ...(token ? { cookie: sessionCookie + "=" + token } : {}),
          },
          body,
        }),
      );
      assert.equal(response.status, 200);
      return response.json();
    }
    const importedAt = Date.now();
    const post = (i: number) => ({
      ...samples.X[i],
      postedDate: new Date(
        importedAt - (i === 2 ? 1 : 10) * 86400000,
      ).toISOString(),
      tweetText: [
        "Rockets on the launch pad",
        "Rockets carry the lunar telescope",
        "Rockets return from a polar orbit",
      ][i],
    });
    const seed = async (i: number) => {
      const id = randomUUID();
      await db.query(
        "insert into runs(id,source,query,reserved,slot,status,job,created) values($1,'X','older',0,$2,'completed','test',now()-interval '9 days')",
        [id, id],
      );
      await ingest("X", [post(i)], id);
      await db.query(
        "update posts set fetched=now()-interval '9 days' where run=$1",
        [id],
      );
    };
    global.fetch = async (input, init) => {
      const url = new URL(String(input));
      if (url.origin === "https://hacker-news.firebaseio.com") {
        free++;
        return Response.json(
          url.pathname.includes("topstories")
            ? [1234]
            : {
                id: 1234,
                type: "story",
                by: "demo",
                score: 10,
                title: "Rockets seen in the sky",
                time: Math.floor(Date.now() / 1000),
              },
        );
      }
      const direct = publicSources.find((s) =>
        publicFeeds[s].urls.some((address) => url.href.startsWith(address)),
      );
      if (direct) {
        publishers.add(direct);
        return new Response("unavailable", { status: 503 });
      }
      checks++;
      assert.equal(url.origin, "https://api.mindcase.co");
      if (url.pathname === "/v1/balance")
        return Response.json({ usd_remaining: 5 });
      const source = paid.find((s) =>
        url.pathname.startsWith("/v1/data/" + platforms[s].endpoint),
      );
      assert.ok(source);
      const cfg = platforms[source];
      if (!init?.body) {
        await onSchema?.();
        return Response.json(contracts[cfg.endpoint as keyof typeof contracts]);
      }
      const { params } = JSON.parse(String(init.body));
      assert.deepEqual(params[cfg.field], cfg.array ? [topic] : topic);
      const rows = params[cfg.limit ?? "maxResults"];
      jobs.push({ source, rows });
      const data = source === "X" ? [post(2)] : [];
      return Response.json({
        agent: cfg.endpoint,
        job_id: "fixture" + jobs.length,
        status: "completed",
        row_count: data.length,
        usd_charged: cost(source, rows) / 1e6,
        data,
      });
    };
    process.env.UNFEED_DAILY_MICROS = "250000";
    process.env.UNFEED_ROWS_PER_SOURCE = "3";
    delete process.env.UNFEED_SOURCE_LIMITS;
    delete process.env.UNFEED_REUSE_HOURS;
    try {
      await db.query(
        "insert into accounts(id,handle,salt,verifier) values($1,'member','s','v'),($2,'other','s','v')",
        [user, other],
      );
      await db.query(
        "insert into sessions values($1,$2,now()-interval '1 minute')",
        [personId(cookie), user],
      );
      await t.test(
        "guests, expired sessions, previews and samples cannot start imports",
        async () => {
          for (const key of [undefined, cookie]) {
            assert.equal(
              (await save({ platforms: [...sources] }, key)).selection,
              undefined,
            );
          }
          await db.query("update sessions set expires=now()+interval '1 day'");
          await service(user, {
            op: "read",
            preview: { ...base, name: "preview" },
          });
          assert.deepEqual(
            (await save({ platforms: [...sources] }, cookie)).selection
              ?.missing,
            [],
          );
          assert.equal((await plan(3)).batch.length, 0);
          assert.equal(checks + free, 0);
        },
      );
      await service(user, { op: "prefs", prefs: { interests: [], muted: [] } });
      await seed(0);
      await t.test(
        "implicit platform defaults cannot buy the catalog and overrides set per-source targets",
        async () => {
          process.env.UNFEED_SOURCE_LIMITS = "X=1";
          const hit = await save({ interests: [topic] }, cookie);
          assert.deepEqual(hit.selection.missing, []);
          assert.equal((await plan(3)).batch.length, 0);
          delete process.env.UNFEED_SOURCE_LIMITS;
          const partial = await save({ interests: [topic] }, cookie);
          assert.deepEqual(partial.selection.missing, ["X"]);
          await save({ muted: ["ROCKETS"] }, cookie);
          assert.equal((await plan(3)).batch.length, 0);
          await save({ muted: [], interests: [] }, cookie);
          assert.equal(checks + free, 0);
        },
      );
      await t.test(
        "only selected sources, only approved topics, cancellation follows committed settings",
        async () => {
          const selection = await save(
            { platforms: ["Instagram"], interests: ["Private diary"] },
            cookie,
          );
          assert.deepEqual(selection.selection?.missing, ["Instagram"]);
          assert.equal((await plan(3)).batch.length, 0);
          const listener = await db.connect();
          try {
            await listener.query("listen unfeed_selection");
            const signal = new Promise<string | undefined>(
              (resolve, reject) => {
                const timer = setTimeout(
                  () => reject(Error("worker wake not delivered")),
                  2000,
                );
                listener.once("notification", (msg) => {
                  clearTimeout(timer);
                  resolve(msg.payload);
                });
              },
            );
            await save({ interests: ["  Ｒockets "] }, cookie);
            assert.ok(!(await signal));
          } finally {
            await listener.query("unlisten unfeed_selection");
            listener.release();
          }
          assert.deepEqual(
            (await plan(3)).batch.map((j) => j.source),
            ["Instagram"],
          );
          await save({ paused: true }, cookie);
          assert.equal((await plan(3)).batch.length, 0);
          await save({ paused: false, platforms: ["X"] }, cookie);
          assert.deepEqual(
            (await plan(3)).batch.map((j) => j.source),
            ["X"],
          );
          await service(other, {
            op: "settings",
            patch: { platforms: ["X"], interests: [topic] },
          });
          assert.equal((await plan(3)).batch[0].demand, 2);
          assert.equal(checks + free, 0);
        },
      );
      await t.test(
        "old shared hits count, racing import shrinks the bill, a second worker pays nothing",
        async () => {
          assert.equal((await plan(3)).batch[0].rows, 2);
          onSchema = async () => {
            onSchema = undefined;
            await seed(1);
          };
          await run(["X"], 3, "scheduled123");
          assert.deepEqual(jobs, [{ source: "X", rows: 1 }]);
          const before = checks;
          await run(["X"], 3, "scheduled124");
          assert.equal(checks, before);
          assert.deepEqual(
            (await save({ platforms: ["X"] }, cookie)).selection?.missing,
            [],
          );
          const home = (await service(user, { op: "read", home: true })) as any;
          assert.equal(home.samples, false);
          assert.equal(
            home.items.length,
            1,
            "Archive hits reduce spend but stay outside the Home window",
          );
          assert.ok(
            home.items.some((r: any) => r.post.id === "X:" + post(2).tweetId),
          );
          await db.query(
            "update runs set created=now()-interval '1 day' where source='X'",
          );
          assert.equal((await plan(3, "scheduled125", ["X"])).batch.length, 0);
          await db.query("insert into removed(target) values($1)", [
            "X:" + post(1).tweetId,
          ]);
          assert.equal((await plan(3, "scheduled125", ["X"])).batch[0].rows, 1);
        },
      );
      await t.test(
        "a private algorithm creates demand on save and cancels on delete",
        async () => {
          await save(
            { platforms: ["X", "Pinterest"], interests: ["Private diary"] },
            cookie,
          );
          const { id } = (await service(user, {
            op: "save",
            publish: false,
            config: {
              ...base,
              name: "R",
              topics: [topic],
              sources: ["Pinterest"],
            },
          })) as any;
          assert.equal(
            (await plan(1, "scheduled125", ["Pinterest"])).batch.length,
            1,
          );
          const renamed = await service(user, {
            op: "save",
            id,
            publish: false,
            revision: 1,
            config: {
              ...base,
              name: "Renamed",
              topics: [topic],
              sources: ["Pinterest"],
            },
          });
          assert.equal(
            (renamed as { selection?: unknown }).selection,
            undefined,
          );
          await service(user, { op: "delete", id });
          assert.equal(
            (await plan(1, "scheduled125", ["Pinterest"])).batch.length,
            0,
          );
        },
      );
      await t.test(
        "platform-only saves respect free check caps and one approved starter per empty paid connector",
        async () => {
          // A prior background run enables two foreground publisher checks.
          await db.query(
            `insert into runs(id,slot,source,query,reserved,status,provider,created)
            values(gen_random_uuid(),'public:seed','Medium',$1,0,'completed','public-feed',now()-interval '2 days')`,
            [publicFeeds.Medium.urls[0]],
          );
          const result = await save(
            { platforms: [...sources], interests: [] },
            cookie,
          );
          assert.equal(free, 2);
          assert.equal(publishers.size, 2);
          assert.equal(
            (await plan(1, "scheduled199", publicSources)).batch.length,
            0,
          );
          assert.ok(result.selection.missing.includes("TikTok"));
          const first = await scheduledBatch(
            [...pairs(1), ...pairs(1, paid, "Second")],
            "scheduled200",
            6,
          );
          assert.deepEqual(
            first.jobs
              .filter((j) => j.state === "ready")
              .map((j) => j.source)
              .sort(),
            paid.filter((s) => s !== "X").sort(),
          );
          assert.ok(
            first.jobs
              .filter((j) => j.topic === "Second")
              .every((j) => j.state === "inactive"),
          );
          const before = checks;
          process.env.UNFEED_DAILY_MICROS = "0";
          await assert.rejects(run(["Reddit"], 1, "scheduled200"), /disabled/);
          assert.equal(before, checks);
          process.env.UNFEED_DAILY_MICROS = "250000";
          for (let i = 0; i < 6; i++) {
            const slot = "scheduled" + (200 + i);
            const { batch } = await plan(1, slot);
            if (!batch.length) break;
            assert.ok(batch.length <= 6);
            const selected = batch.map((j) => j.source);
            await Promise.all([run(selected, 1, slot), run(selected, 1, slot)]);
            // Simulate the next worker slot inside the isolated test schema.
            await db.query(
              "update runs set created=now()-interval '6 minutes' where slot like $1",
              [slot + "%"],
            );
          }
          assert.deepEqual(jobs.map((j) => j.source).sort(), [...paid].sort());
          assert.ok(jobs.every((j) => j.rows === 1));
          assert.equal((await plan(1, "scheduled299")).batch.length, 0);
          assert.equal(
            (
              await worklist(pairs(1, ["YouTube"]), true, "scheduled299", topic)
            )[0].state,
            "warm",
          );
          await db.query("create view feed_sync_demand as " + demandProjection);
          process.env.UNFEED_DEMAND_VIEW = "1";
          assert.equal((await plan(1, "scheduled299")).batch.length, 0);
        },
      );
    } finally {
      global.fetch = real;
      await db.end();
    }
  },
);
