import { importCollection } from "../lib/collection";
import { warmLibrary } from "../lib/topic-search";
import { approvedTopics } from "../lib/sync-plan";
import { importChannels } from "./channel-library";
import { directPublishers } from "../lib/publishers";
import { directVideos } from "../lib/youtube-feed";
import { db } from "../lib/db";
import { directStories } from "../lib/hn";
import { indexCatalog } from "../lib/catalog";
import { indexMissing } from "../lib/embed-posts";

async function main() {
  let inserted = 0;
  const collection = process.env.UNFEED_PUBLIC_COLLECTION?.trim();
  if (collection) {
    try {
      inserted += await importCollection(collection);
      console.log("Public collection", inserted);
    } catch {
      process.exitCode = 1;
      console.warn("Approved collection failed validation or download");
    }
  }
  const labels = [process.env.UNFEED_PUBLIC_TOPICS, process.env.UNFEED_TOPICS]
    .filter(Boolean)
    .join(",")
    .trim();
  if (labels) {
    try {
      const topics = approvedTopics(labels);
      const start = (Math.floor(Date.now() / 300000) * 8) % topics.length;
      const batch = [...topics.slice(start), ...topics.slice(0, start)].slice(
        0,
        8,
      );
      const passes = await warmLibrary(batch);
      for (const pass of passes) {
        inserted += pass.added;
        console.log("Public topic pass", pass);
      }
      if (passes.length && !passes.some((pass) => pass.checked.length))
        process.exitCode = 1;
    } catch (err) {
      process.exitCode = 1;
      console.warn(
        "Public topics failed",
        err instanceof Error &&
          "code" in err &&
          /^[A-Z0-9]{5}$/.test(String(err.code))
          ? err.code
          : "check failed",
      );
    }
  }
  const [stories, videos, publishers] = await Promise.allSettled([
    directStories(),
    directVideos(),
    directPublishers(),
  ]);
  if (publishers.status === "fulfilled") {
    const { completed, failed } = publishers.value;
    inserted += publishers.value.inserted;
    for (const result of completed)
      console.log(
        "Public feed",
        result.source,
        result.requested,
        result.inserted,
      );
    for (const name of failed) console.warn("Public feed unavailable", name);
    if (failed.length && !completed.length) process.exitCode = 1;
  } else {
    process.exitCode = 1;
    console.warn("Public feed checks failed");
  }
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
  try {
    const channels = await importChannels();
    inserted += channels.inserted;
    console.log("YouTube library", channels);
    if (channels.requested && channels.failed === channels.requested)
      process.exitCode = 1;
  } catch (err) {
    process.exitCode = 1;
    console.warn(
      "Channel library unavailable",
      err instanceof Error &&
        "code" in err &&
        /^[A-Z0-9]{5}$/.test(String(err.code))
        ? err.code
        : "check failed",
    );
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
