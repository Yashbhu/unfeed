import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { db } from "../lib/db";
import { verifiedReceipt } from "../lib/provenance";

// The test runner receives an isolated copy of posts and their import receipts.
// No reader, session, profile, credentials or preference rows are copied.
async function main() {
  const schema = "unfeed_graph_" + randomUUID().replaceAll("-", "");
  const c = await db.connect();
  let created = false;
  try {
    await c.query("create schema " + schema);
    created = true;
    await c.query("set search_path to " + schema);
    await c.query(readFileSync("scripts/schema.sql", "utf8"));
    await c.query(readFileSync("scripts/semantic.sql", "utf8"));
    await c.query(`insert into runs(id,slot,source,query,reserved,status,job,provider,charged)
      select id,slot,source,query,reserved,status,job,provider,charged from public.runs
      where provider in ('mindcase','hn-firebase','youtube-atom','public-feed') and job is not null and status='completed'`);
    const r =
      await c.query(`insert into posts(id,source,published,data,run,fetched)
      select p.id,p.source,p.published,p.data,p.run,p.fetched from public.posts p join runs r on r.id=p.run
      where ${verifiedReceipt} and not exists(select from public.removed where target=p.id)`);
    if (!r.rowCount)
      throw Error("This integration test requires retained posts");
    for (const args of [
      ["scripts/embed.ts"],
      ["scripts/check-ranking-cost.ts"],
      ["scripts/check-personal.ts"],
      ["--test", "tests/semantic.test.ts"],
      ["--test", "tests/public-cache.test.ts"],
    ]) {
      const child = spawnSync(process.execPath, ["--import", "tsx", ...args], {
        env: {
          ...process.env,
          MINDCASE_API_KEY: "",
          UNFEED_ANALYTICS: "off",
          UNFEED_DAILY_MICROS: "0",
          PGOPTIONS: "-c search_path=" + schema,
          TEST_GRAPH_DB: "1",
        },
        stdio: "inherit",
        timeout: 60000,
      });
      if (child.status !== 0) throw Error("Graph test failed");
    }
  } finally {
    try {
      if (created) await c.query("drop schema " + schema + " cascade");
    } finally {
      c.release(true);
    }
  }
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.end());
