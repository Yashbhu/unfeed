import { db } from "./db";
const limits = { read: 100, preview: 40, write: 40, profile: 12 } as const;
type Kind = keyof typeof limits;
let nextCleanup = 0;
export async function cleanCounters() {
  await db.query(`with expired as (select person from write_window where started<now()-interval '1 day' order by started limit 200 for update skip locked),
 cleared as (delete from write_window w using expired where w.person=expired.person)
 delete from auth_limits where bucket in (select bucket from auth_limits where until_time<now()-interval '1 day' order by until_time limit 200 for update skip locked)`);
}
export async function allowRequest(person: string, kind: Kind) {
  const { rowCount } = await db.query(
    `insert into write_window values($1,now(),1)
 on conflict(person) do update set hits=case when write_window.started<now()-interval '60 seconds' then 1 else write_window.hits+1 end,
 started=case when write_window.started<now()-interval '60 seconds' then now() else write_window.started end
 where write_window.hits<$2 or write_window.started<now()-interval '60 seconds' returning hits`,
    [kind + ":" + person, limits[kind]],
  );
  if (Date.now() >= nextCleanup) {
    nextCleanup = Date.now() + 300000;
    await cleanCounters().catch(() =>
      console.warn("Could not expire old counters"),
    );
  }
  return !!rowCount;
}
export const limited = () =>
  Response.json(
    { error: "Too many requests. Try again in a minute." },
    {
      status: 429,
      headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    },
  );
