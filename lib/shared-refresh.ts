import { db } from "./db";
import { defaultSources, type PaidSource } from "./platforms";
import { worklist, type Limits } from "./sync-plan";
import { availableMicros, cost, refresh } from "./worker";

// Only previously curated subjects that are still on the operator's list.
export async function sharedRefresh(
  key: string | undefined,
  topics: string[],
  selected: readonly PaidSource[],
  target: number,
  limits: Limits,
) {
  const funds = await availableMicros();
  if (!funds) return;
  const sources = defaultSources.filter((s) => selected.includes(s));
  const day = Math.floor(Date.now() / 86400000);
  for (const [id, topic] of [
    "open source",
    "AI research",
    "indie games",
  ].entries()) {
    if (!topics.some((t) => t.toLowerCase() === topic.toLowerCase())) continue;
    const slot = "shared-" + day + "-" + id + "-";
    const pairs = sources.map((source) => ({
      source,
      topic,
      rows: Math.min(3, limits[source] ?? target),
    }));
    const jobs = await worklist(pairs, false, slot);
    if (
      !jobs.some(
        (j) =>
          j.state === "ready" && cost(j.source, j.rows - j.recent) <= funds,
      )
    )
      continue;
    if (!key) throw Error("Missing MINDCASE_API_KEY in the worker");
    return refresh(
      key,
      topic,
      slot,
      3,
      undefined,
      sources,
      Object.fromEntries(pairs.map((p) => [p.source, p.rows])),
      { starter: topic, shared: true },
    );
  }
  console.log("No eligible shared gaps within budget");
}

export async function reportUsage() {
  const { rows } =
    await db.query(`select coalesce(to_char(created at time zone 'UTC','YYYY-MM-DD'),'lifetime') as period,
 count(*) as jobs,count(*) filter(where status='completed') as completed,
 sum(reserved)/1000000.0 as reserved_usd,sum(charged) as reported_usd,
 count(*) filter(where charged is null) as unpriced
 from runs where provider='mindcase'
 group by grouping sets ((to_char(created at time zone 'UTC','YYYY-MM-DD')),())
 order by period desc limit 8`);
  console.table(rows);
  return rows;
}
