import { db } from "./db";
// Scheduled crawling and reader searches share a single host cooldown.
// Only the owner function can touch a publisher's counter from a worker.
export async function reservePublisher(host: string) {
  const { rows } = await db.query(
    "select unfeed_publisher_window($1,null) allowed",
    [host],
  );
  if (!rows[0]?.allowed) throw Error("Publisher cooldown");
}
export async function deferPublisher(host: string, until: Date) {
  await db.query("select unfeed_publisher_window($1,$2)", [host, until]);
}
