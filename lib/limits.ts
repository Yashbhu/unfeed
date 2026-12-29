import { isAccountViewer, personId } from "./person";
import { db } from "./db";
const limits = {
  read: 100,
  preview: 40,
  write: 40,
  event: 40,
  profile: 12,
  handle: 40,
} as const;
type Kind = keyof typeof limits;
let nextCleanup = 0;
export async function cleanCounters() {
  await db.query(`with expired as (select person from write_window where started<now()-interval '1 day' order by started limit 200 for update skip locked),
 cleared as (delete from write_window w using expired where w.person=expired.person)
 delete from auth_limits where bucket in (select bucket from auth_limits where until_time<now()-interval '1 day' order by until_time limit 200 for update skip locked)`);
}
const conflict = ` on conflict(person) do update set hits=case when write_window.started<now()-interval '60 seconds' then 1 else write_window.hits+1 end,
 started=case when write_window.started<now()-interval '60 seconds' then now() else write_window.started end
 where write_window.hits<$2 or write_window.started<now()-interval '60 seconds'`;
// Identical counter and expiry to API reads. Resolve the viewer atomically
// without an extra database round trip before every server render.
export async function pageViewer(
  token?: string,
  kind: "read" | "preview" = "read",
) {
  const { rows } = await db.query<{ viewer: string }>(
    `with who as (select coalesce(
   (select account::text from sessions where digest=$1 and expires>now()),
   $1::text,'guest') as viewer),
 counted as (insert into write_window select $3::text||':'||viewer,now(),1 from who where true
 ${conflict} returning hits)
 select viewer from who cross join counted`,
    [token ? personId(token) : null, limits[kind], kind],
  );
  return rows[0]?.viewer;
}
export async function allowRequest(person: string, kind: Kind) {
  // Rate counters never authorize imports. Explicit selections use separate markers.
  const bucket =
    kind === "write" && !isAccountViewer(person) ? "guest-write" : kind;
  const { rowCount } = await db.query(
    `insert into write_window values($1,now(),1)
 ${conflict} returning hits`,
    [bucket + ":" + person, limits[kind]],
  );
  await expireIfDue();
  return !!rowCount;
}
export async function expireIfDue() {
  if (Date.now() >= nextCleanup) {
    nextCleanup = Date.now() + 300000;
    await cleanCounters().catch(() =>
      console.warn("Could not expire old counters"),
    );
  }
}
export const limited = () =>
  Response.json(
    { error: "Too many requests. Try again in a minute." },
    {
      status: 429,
      headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    },
  );
