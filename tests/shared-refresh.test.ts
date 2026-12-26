import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { db } from "../lib/db";
import { RefreshLoginRequired, service } from "../lib/service";
import { NextRequest } from "next/server";
import { POST } from "../app/api/route";
import { sessionCookie } from "../lib/session-cookie";
import { personId } from "../lib/person";
import { base } from "../lib/model";
import { directStories } from "../lib/hn";
import { worklist } from "../lib/sync-plan";
import { reserve } from "../lib/worker";
import type { State } from "../app/home";

test("a guest cannot request a source check, including through a preview", async () => {
  for (const person of ["guest", personId("guest")])
    for (const fields of [
      { home: true },
      { id: "public" },
      { home: true, preview: { ...base, name: "Draft" } },
    ])
      await assert.rejects(
        service(person, { op: "read", ...fields, refresh: true }),
        RefreshLoginRequired,
      );
});

test(
  "reader refresh and source costs",
  { skip: !process.env.TEST_DB },
  async (t) => {
    const real = global.fetch;
    let calls = 0;
    const user = randomUUID(),
      other = randomUUID();
    const home = { home: true, channel: "Hacker News" };
    const read = (person: string, b: object) =>
      service(person, { op: "read", ...b }) as Promise<
        State & { refreshUnavailable?: boolean }
      >;
    const tap = (person: string, b: object = home) =>
      read(person, { ...b, refresh: true });
    const publicFeed = {
      ...base,
      name: "Space",
      sources: ["Reddit", "X"],
      topics: ["Space"],
    };
    const due = () =>
      db.query(
        "update runs set created=created-interval '6 minutes',slot=id::text where provider='hn-firebase'",
      );
    const list = () =>
      worklist(
        ["Reddit", "X"].map((source) => ({
          source: source as "Reddit" | "X",
          topic: "Space",
          rows: 2,
        })),
        true,
        "cycle1",
      );
    global.fetch = async (input) => {
      calls++;
      const url = new URL(String(input));
      assert.equal(url.origin, "https://hacker-news.firebaseio.com");
      if (url.pathname === "/v0/topstories.json")
        return Response.json([41, 42, 43, 44, 45, 46, 47]);
      const id = Number(url.pathname.match(/item\/(\d+).json/)?.[1]);
      return Response.json({
        id,
        type: "story",
        by: "reader",
        title: "Space news " + id,
        score: id,
        time: Math.floor(Date.now() / 1000) - 10,
      });
    };
    try {
      await t.test(
        "only deliberate checks on eligible feeds can call the free endpoint",
        async () => {
          await tap(user);
          assert.equal(calls, 0); // Offline samples
          await directStories();
          assert.equal(calls, 3);
          await due();
          await read(user, home);
          await tap(user, { ...home, saved: true });
          await tap(user, { ...home, likedOnly: true });
          await tap(user, { ...home, directory: true });
          await tap(user, { ...home, preview: { ...base, name: "Draft" } });
          await tap(user, { ...home, channel: "Reddit" });
          await tap(user, { id: "unknown" });
          await db.query(
            "insert into algorithms(id,owner,config,public) values('public',$1,$2,true),('private',$1,$3,false)",
            [user, publicFeed, { ...base, name: "Private" }],
          );
          await tap(user, { id: "private" });
          await tap(other, { id: "private" });
          await db.query("insert into profiles values($1,$2)", [
            user,
            { interests: [], muted: [], platforms: ["X"] },
          ]);
          await tap(user);
          await db.query("delete from profiles where person=$1", [user]);
          assert.equal(calls, 3);
        },
      );
      await t.test(
        "only a live session can trigger source fetches or record refresh demand",
        async () => {
          const token = randomBytes(32).toString("hex");
          const post = (payload: object, cookie?: string) => {
            const body = JSON.stringify({ op: "read", ...payload });
            const origin = process.env.APP_ORIGIN || "http://localhost:3000";
            return POST(
              new NextRequest(origin + "/api", {
                method: "POST",
                headers: {
                  origin,
                  host: new URL(origin).host,
                  "content-type": "application/json",
                  "content-length": String(Buffer.byteLength(body)),
                  ...(cookie ? { cookie: sessionCookie + "=" + cookie } : {}),
                },
                body,
              }),
            );
          };
          const before = calls;
          assert.equal(
            (await post({ ...home, refresh: "active" })).status,
            401,
          );
          const guest = await post({ id: "public" });
          assert.equal(guest.status, 200);
          const { syncVersion } = await guest.json();
          for (const cookie of [undefined, token, "invalid"]) {
            for (const view of [
              home,
              { id: "public", channel: "Reddit", ifVersion: syncVersion },
            ]) {
              const denied = await post(
                { ...view, refresh: true, person: user, handle: "member" },
                cookie,
              );
              assert.equal(denied.status, 401);
              assert.match(
                denied.headers.get("cache-control") ?? "",
                /no-store/,
              );
            }
          }
          await db.query(
            "insert into accounts(id,handle,salt,verifier) values($1,'member','s','v')",
            [user],
          );
          await db.query(
            "insert into sessions values($1,$2,now()-interval '1 minute')",
            [personId(token), user],
          );
          assert.equal(
            (await post({ ...home, refresh: true }, token)).status,
            401,
          );
          assert.equal(calls, before);
          assert.ok((await list()).every((j) => j.state === "inactive"));
          await db.query(
            "update sessions set expires=now()+interval '5 minutes' where digest=$1",
            [personId(token)],
          );
          assert.equal(
            (await post({ ...home, refresh: true, channel: "Reddit" }, token))
              .status,
            200,
          );
          await db.query("delete from sessions where digest=$1", [
            personId(token),
          ]);
          assert.equal(
            (await post({ ...home, refresh: true }, token)).status,
            401,
          );
          assert.equal(calls, before);
        },
      );
      await t.test(
        "concurrent readers share one check, posts persist and prior private tokens change",
        async () => {
          const before = await read(user, home);
          assert.equal(before.items.length, 2);
          const first = await Promise.all([
            tap(user, { ...home, ifVersion: before.syncVersion }),
            tap(other),
          ]);
          assert.equal(calls, 6);
          for (const result of first) assert.equal(result.items.length, 4);
          const again = await tap(randomUUID());
          assert.equal(again.items.length, 4);
          assert.equal(calls, 6);
          assert.equal(
            (
              await db.query(
                "select count(*)::int n from runs where provider='mindcase'",
              )
            ).rows[0].n,
            0,
          );
        },
      );
      await t.test(
        "anonymous public demand is deduplicated and scoped to active source, private and removed feeds excluded",
        async () => {
          assert.ok((await list()).every((j) => j.state === "inactive"));
          await read(user, {
            id: "public",
            channel: "Reddit",
            refresh: "active",
          });
          assert.ok((await list()).every((j) => j.state === "inactive"));
          await Promise.all([
            tap(user, { id: "public", channel: "Reddit" }),
            tap(other, { id: "public", channel: "Reddit" }),
          ]);
          const jobs = await list();
          assert.equal(jobs.find((j) => j.source === "Reddit")?.demand, 1);
          assert.equal(jobs.find((j) => j.source === "X")?.demand, 0);
          await db.query("insert into removed values('public')");
          assert.ok((await list()).every((j) => j.state === "inactive"));
          assert.equal(calls, 6);
        },
      );
      await t.test(
        "database serializes claims across instances, rejects forged data and spent tickets",
        async () => {
          await due();
          const attempts = await Promise.all(
            Array.from({ length: 8 }, () =>
              db.query("select unfeed_claim_hn() ticket"),
            ),
          );
          const tickets = attempts.map((r) => r.rows[0].ticket).filter(Boolean);
          assert.equal(tickets.length, 1);
          const submit = (proof: string | null, items: unknown[]) =>
            db.query("select unfeed_finish_hn($1,$2,$3)", [
              tickets[0],
              proof,
              JSON.stringify(items),
            ]);
          const proof = "topstories:" + "a".repeat(64);
          const post = (await read(user, home)).items[0].post;
          await assert.rejects(
            submit(proof, [{ ...post, url: "https://other.invalid" }]),
            /Invalid story/,
          );
          await assert.rejects(
            submit(proof, [post, post, post]),
            /Invalid story receipt/,
          );
          await submit(null, []);
          await assert.rejects(submit(proof, [post]), /ticket/);
        },
      );
      await t.test(
        "outage returns stored posts and cools down without paid fallback",
        async () => {
          await due();
          global.fetch = async () => {
            calls++;
            throw Error("offline");
          };
          const data = await tap(user);
          assert.equal(data.refreshUnavailable, true);
          assert.equal(data.items.length, 4);
          await tap(other);
          assert.equal(calls, 7);
        },
      );
      await t.test(
        "planner and locked reservation agree on five-minute and six-hour eligibility",
        async () => {
          delete process.env.UNFEED_REUSE_HOURS;
          process.env.UNFEED_DAILY_MICROS = "250000";
          for (const source of ["Reddit", "YouTube"] as const) {
            const run = await reserve(source, "Space", 1, "first" + source);
            assert.ok(run);
            await db.query(
              "update runs set status='completed', created=now()-interval '6 minutes' where id=$1",
              [run],
            );
            const [j] = await worklist(
              [{ topic: "Space", source, rows: 3 }],
              false,
              "cycle2",
            );
            assert.equal(j.state, source === "Reddit" ? "warm" : "ready");
            assert.equal(
              !!(await reserve(source, "Space", 1, "cycle2" + source)),
              source === "YouTube",
            );
          }
          const id = await reserve("X", "Art", 1, "scheduled5X");
          assert.ok(id);
          await db.query(
            "update runs set status='completed',created=now()-interval '9 minutes' where id=$1",
            [id],
          );
          assert.equal(
            await reserve("X", "Other", 1, "scheduled6X"),
            undefined,
          );
          await db.query(
            "update runs set created=now()-interval '11 minutes' where id=$1",
            [id],
          );
          assert.ok(await reserve("X", "Other", 1, "scheduled7X"));
          const [cooling] = await worklist(
            [{ topic: "Mars", source: "Reddit", rows: 1 }],
            false,
            "scheduled3",
          );
          assert.equal(cooling.state, "warm");
          assert.equal(
            await reserve("Reddit", "Mars", 1, "scheduled3Reddit"),
            undefined,
          );
          await db.query(
            "update runs set created=now()-interval '361 minutes' where source='Reddit'",
          );
          assert.ok(await reserve("Reddit", "Mars", 1, "scheduled3Reddit"));
        },
      );
    } finally {
      global.fetch = real;
      await db.end();
    }
  },
);
