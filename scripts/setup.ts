import { mindcaseSchema } from "./mindcase-schema";
import { topicSchema } from "./topic-schema";
import { publisherSchema } from "./publisher-schema";
import { readFileSync } from "node:fs";
import { db } from "../lib/db";
import { ingest } from "../lib/import";
import { defaultSources as sources } from "../lib/content";
import { indexCatalog } from "../lib/catalog";
async function setup() {
  await db.query(readFileSync("scripts/schema.sql", "utf8"));
  await db.query(readFileSync("scripts/product-feedback.sql", "utf8"));
  await db.query(readFileSync("scripts/graph-revision.sql", "utf8"));
  await db.query(readFileSync("scripts/shared-refresh.sql", "utf8"));
  await db.query(readFileSync("scripts/youtube-feed.sql", "utf8"));
  await db.query(publisherSchema);
  await db.query(topicSchema);
  await db.query(mindcaseSchema);
  if (process.argv.includes("--samples")) {
    const samples = JSON.parse(readFileSync("tests/samples.json", "utf8"));
    for (const s of sources) console.log(s, await ingest(s, samples[s], null));
  }
  await indexCatalog();
}
setup().finally(() => db.end());
