import { db } from "../lib/db";
import { publisherSchema } from "./publisher-schema";
import { topicSchema } from "./topic-schema";

// Upgrade existing installations as schema owner, without seeding the library.
async function upgrade() {
  const client = await db.connect();
  try {
    await client.query("begin");
    await client.query("set local lock_timeout='2s'");
    await client.query(publisherSchema);
    await client.query(topicSchema);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
upgrade()
  .catch((error: Error) => {
    console.error("Search upgrade failed", error.message);
    process.exitCode = 1;
  })
  .finally(() => db.end());
