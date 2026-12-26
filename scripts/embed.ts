import { db } from "../lib/db";
import { readFileSync } from "node:fs";
import { indexMissing } from "../lib/embed-posts";
async function main() {
  await db.query(readFileSync("scripts/semantic.sql", "utf8"));
  await db.query(readFileSync("scripts/graph-revision.sql", "utf8"));
  console.log("Embedded", await indexMissing(), "verified posts locally");
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.end());
