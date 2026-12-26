import { directVideos } from "../lib/youtube-feed";
import { db } from "../lib/db";
import { directStories } from "../lib/hn";
import { indexCatalog } from "../lib/catalog";
import { indexMissing } from "../lib/embed-posts";

async function main() {
  const [stories, videos] = await Promise.allSettled([
    directStories(),
    directVideos(),
  ]);
  let inserted = 0;
  for (const [name, check] of [
    ["Hacker News", stories],
    ["YouTube", videos],
  ] as const) {
    if (check.status === "fulfilled") {
      inserted += check.value.inserted;
      console.log(name, check.value);
    } else {
      process.exitCode = 1;
      console.warn(name, "check failed. Continuing with pending posts.");
    }
  }
  // Repair previously interrupted embeddings without repurchasing any rows.
  const embedded = await indexMissing();
  if (inserted || embedded) await indexCatalog();
  console.log("Embedded", embedded);
}
main()
  .catch((e) => {
    console.error("Check direct import", e.code ?? e.name);
    process.exitCode = 1;
  })
  .finally(() => db.end());
