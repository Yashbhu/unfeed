import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { POST } from "../app/api/route";
import { db } from "../lib/db";
import { personId } from "../lib/person";
import { sessionCookie } from "../lib/session-cookie";

// Run against a disposable local copy. Pin every API query to one rollback-only
// transaction. Only synthetic readers, no HTTP, no ingestion or model downloads.
async function main() {
  if (
    process.env.DATABASE_URL ||
    process.env.UNFEED_WEB_DATABASE_URL ||
    process.env.MINDCASE_API_KEY ||
    !/^uf_fast_\w+$/.test(process.env.PGDATABASE ?? "") ||
    !/^(?:localhost|127\.0\.0\.1|\/)/.test(process.env.PGHOST ?? "")
  )
    throw Error(
      "Use a local uf_fast_* database and unset URLs and provider credentials",
    );
  const client = await db.connect();
  const original = db.query;
  const clock = Date.now;
  try {
    await client.query("begin");
    const {
      rows: [meta],
    } = await client.query(
      "select current_database() name,count(*)::int total,max(published) newest from posts where run is not null",
    );
    if (meta.name !== process.env.PGDATABASE || !meta.total)
      throw Error("Missing benchmark data");
    const now = Number(
      process.env.BENCH_TIME ?? +new Date(meta.newest) + 86400000,
    );
    Date.now = () => now;
    const guest = "a".repeat(64),
      reader = "b".repeat(64);
    const feed = (
      await client.query(
        "select id from algorithms where public and owner='system' order by catalog_rank,id limit 1",
      )
    ).rows[0]?.id;
    if (!feed) throw Error("Run setup to index public feeds");
    await client.query("insert into profiles values($1,$2)", [
      personId(reader),
      { interests: ["AI", "Open source"], muted: [] },
    ]);
    await client.query(
      "insert into reactions(person,post,kind,updated,scope) select $1,id,'liked',to_timestamp($2),'home' from posts where run is not null order by id limit 8",
      [personId(reader), now / 1000 - 60],
    );
    let calls = 0,
      sql = 0;
    const query = client.query.bind(client);
    db.query = (async (text: string, args?: unknown[]) => {
      calls++;
      const start = performance.now();
      try {
        return await query(text, args);
      } finally {
        sql += performance.now() - start;
      }
    }) as typeof db.query;
    async function read(token: string, params: object) {
      const body = JSON.stringify({ op: "read", ...params });
      const request = new NextRequest("http://localhost/api", {
        method: "POST",
        body,
        headers: {
          "content-type": "application/json",
          "content-length": String(Buffer.byteLength(body)),
          host: "localhost",
          origin: "http://localhost",
          cookie: sessionCookie + "=" + token,
        },
      });
      const start = performance.now();
      const response = await POST(request);
      const bytes = await response.text();
      const ms = performance.now() - start;
      if (!response.ok)
        throw Error(String(response.status) + " " + bytes.slice(0, 120));
      return { bytes, ms };
    }
    const home = { home: true };
    const { syncVersion } = JSON.parse((await read(guest, home)).bytes);
    if (!syncVersion) throw Error("Expected a change token");
    console.log(meta.total, "posts, clock", now, "ms");
    for (const [name, token, params] of [
      ["home", guest, home],
      ["topic", guest, { id: feed }],
      ["personal", reader, home],
      ["unchanged", guest, { ...home, ifVersion: syncVersion }],
    ] as const) {
      const times: number[] = [],
        sqlTimes: number[] = [];
      const digest = new Set<string>();
      let size = 0;
      for (let i = -4; i < 24; i++) {
        if (i === -4)
          await query("delete from write_window where person=$1", [
            "read:" + personId(token),
          ]);
        calls = sql = 0;
        const { bytes, ms } = await read(token, params);
        const result = JSON.parse(bytes);
        if (
          name === "unchanged"
            ? !result.unchanged || result.syncVersion !== syncVersion
            : !result.items?.length || !result.semantic || result.samples
        )
          throw Error("Unexpected result for " + name);
        if (i < 0) continue;
        size = Buffer.byteLength(bytes);
        times.push(ms);
        sqlTimes.push(sql);
        // Corpus stamps and reaction tuple versions change across runs.
        delete result.syncVersion;
        digest.add(
          createHash("sha256")
            .update(JSON.stringify(result))
            .digest("hex")
            .slice(0, 20),
        );
      }
      const percentile = (a: number[], p: number) =>
        a.sort((x, y) => x - y)[Math.ceil(a.length * p) - 1].toFixed(2);
      console.log(
        name,
        "queries",
        calls,
        "median",
        percentile(times, 0.5),
        "p95",
        percentile(times, 0.95),
        "db median",
        percentile(sqlTimes, 0.5),
        "bytes",
        size,
        "digest",
        [...digest].join(","),
      );
    }
    if (process.env.BENCH_LEGACY === "1") return;
    const previous = JSON.parse(
      (await read(guest, { ...home, postKeys: [] })).bytes,
    );
    const { heldPosts } = await import("../lib/reader-session");
    const { postKeys, restore } = heldPosts(previous.items);
    const order = { ...home, order: "latest" };
    const full = await read(guest, order);
    const delta = await read(guest, { ...order, postKeys });
    const assembled = JSON.parse(delta.bytes);
    const reused = assembled.items.filter(
      (r: { post?: unknown }) => !r.post,
    ).length;
    restore(assembled.items);
    for (const item of assembled.items) delete item.postKey;
    assert.deepEqual(assembled, JSON.parse(full.bytes));
    console.log(
      "Change order:",
      reused,
      "reused,",
      Buffer.byteLength(full.bytes),
      "full bytes,",
      Buffer.byteLength(delta.bytes),
      "response bytes,",
      Buffer.byteLength(JSON.stringify({ postKeys })),
      "extra request bytes",
    );
  } finally {
    Date.now = clock;
    db.query = original;
    await client.query("rollback");
    client.release(true);
  }
}
main().finally(() => db.end());
