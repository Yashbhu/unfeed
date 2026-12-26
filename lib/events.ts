import { db } from "./db";
import { personId } from "./person";
export async function record(person: string, event: string, feed = "") {
  if (person === "guest" || process.env.UNFEED_ANALYTICS === "off") return;
  await db.query(
    `insert into metrics(reader,event,feed) values($1,$2,coalesce((select id from algorithms where public and id=$3),'')) on conflict do nothing`,
    [personId("metrics:" + person), event, feed],
  );
}
