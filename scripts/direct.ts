import { db } from "../lib/db";
import { directStories } from "../lib/hn";
import { indexCatalog } from "../lib/catalog";
import { indexMissing } from "../lib/embed-posts";

async function main() {
  const outcome = await directStories().catch(() => {
    process.exitCode = 1;
    console.warn("Hacker News check failed. Continuing with pending posts.");
    return undefined;
  });
  if (outcome) console.log("Hacker News", outcome);

  // Repair previously interrupted embeddings without repurchasing any rows.
  const embedded = await indexMissing();
  if (outcome?.inserted || embedded) await indexCatalog();
  console.log("Embedded", embedded);
}
main()
  .catch((e) => {
    console.error("Check direct import", e.code ?? e.name);
    process.exitCode = 1;
  })
  .finally(() => db.end());
