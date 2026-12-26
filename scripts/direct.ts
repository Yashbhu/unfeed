import { db } from "../lib/db";
import { directStories } from "../lib/hn";
import { indexCatalog } from "../lib/catalog";
import { indexMissing } from "../lib/embed-posts";

async function main() {
  const outcome = await directStories();
  console.log("Hacker News", outcome);
  if (outcome.inserted) await indexCatalog();
  // Repair previously interrupted embeddings without repurchasing any rows.
  console.log("Embedded", await indexMissing());
}
main()
  .catch((e) => {
    console.error("Check direct import", e.code ?? e.name);
    process.exitCode = 1;
  })
  .finally(() => db.end());
