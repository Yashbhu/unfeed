import { verifiedReceipt } from "./provenance";
import { z } from "zod";
import { db } from "./db";
import { sources, platforms, type Source } from "./platforms";

// Only operator-approved labels can become search terms. No reader input is
// interpolated into SQL, written to a new queue, or forwarded to the provider.
export function approvedTopics(raw: string) {
  const list = new Map<string, string>();
  for (const value of raw.split(",")) {
    const label = value.normalize("NFKC").trim().replace(/\s+/gu, " ");
    if (!/^[\p{L}\p{N} ]{2,70}$/u.test(label)) continue;
    const key = label.toLowerCase();
    if (!list.has(key)) list.set(key, label);
    if (list.size === 30) break;
  }
  if (!list.size) throw Error("No approved topics");
  return [...list.values()];
}
// Compare connectors at the same three-row target. A partially covered
// request must not shorten the cooldown when reserving the remaining rows.
function referenceCost(source: Source) {
  const { price, fee } = platforms[source];
  return fee + 3 * price;
}
export function reuseMinutes(source: Source) {
  const micros = referenceCost(source);
  const tiers = [
    [2000, 5],
    [5000, 10],
    [10000, 20],
    [16000, 360],
    [30000, 720],
  ] as const;
  const minutes = tiers.find(([ceiling]) => micros <= ceiling)?.[1] ?? 1440;
  const floor = process.env.UNFEED_REUSE_HOURS?.trim();
  if (!floor) return minutes;
  return Math.max(
    minutes,
    60 * z.coerce.number().int().min(6).max(168).parse(floor),
  );
}
export type Limits = Partial<Record<Source, number>>;
export function sourceLimits(raw = process.env.UNFEED_SOURCE_LIMITS): Limits {
  const caps: Limits = {};
  if (!raw?.trim()) return caps;
  for (const item of raw.split(",")) {
    const fields = item.split("=").map((s) => s.trim());
    if (fields.length !== 2) throw Error("Expected source=rows");
    const s = z.enum(sources).parse(fields[0]);
    if (caps[s]) throw Error("Duplicate source cap");
    caps[s] = z.coerce.number().int().min(1).max(20).parse(fields[1]);
  }
  return caps;
}

// A live worklist derived from committed choices. Removing a saved preference,
// unfollowing or deleting a feed removes its contribution on the next run.
// The restricted worker sees aggregate counts and digests, never reader IDs.
// Only account activity counts. The member-refresh namespace excludes
// public demand left by guests before sign-in was required.
// Background reads, polls and previews never renew demand.
const normalize = (expr: string) =>
  `lower(btrim(regexp_replace(normalize(${expr}, NFKC),'[[:space:]]+', ' ', 'g')))`;
export const demandProjection = `
with choices as (
  select person, preferences->'interests' topics, preferences->'platforms' platforms
    from profiles where preferences->>'paused' is distinct from 'true'
  union all
  select x.person, a.config->'topics', a.config->'sources'
    from algorithms a left join accounts u on u.id::text=a.owner
    cross join lateral (
      select a.owner as person where a.owner<>'system'
      union all select person from follows where algorithm=a.id and a.public
    ) x
    where not exists(select from removed where target=a.id or target='@'||u.handle)
), per_reader as (
  select distinct c.person, sha256(convert_to(${normalize("term")},'UTF8')) as topic_key, platform
    from choices c
    join accounts reader on reader.id::text=c.person
    join write_window w on w.person='write:'||c.person and w.started>now()-interval '1 day'
    left join profiles p on p.person=c.person
    cross join lateral jsonb_array_elements_text(c.topics) term
    cross join lateral jsonb_array_elements_text(coalesce(c.platforms,'${JSON.stringify(sources)}'::jsonb)) platform
    where term<>'' and platform<>'' and p.preferences->>'paused' is distinct from 'true'
      and coalesce((p.preferences->'platforms') ? platform,true)
  union
  select distinct w.person, sha256(convert_to(lower(btrim(regexp_replace(normalize(term, NFKC),'[[:space:]]+', ' ', 'g'))),'UTF8')), platform
    from algorithms a left join accounts u on u.id::text=a.owner
    cross join lateral jsonb_array_elements_text(a.config->'topics') term
    cross join lateral jsonb_array_elements_text(a.config->'sources') platform
    join write_window w on w.person='member-refresh:'||a.id||':'||platform
    where a.public and term<>'' and platform<>'' and w.started>now()-interval '2 hours'
      and not exists(select from removed where target=a.id or target='@'||u.handle)
)
select topic_key,platform,count(*)::int as demand from per_reader group by 1,2`;

export type Pair = { topic: string; source: Source; rows: number };
export type Work = Pair & {
  demand: number;
  recent: number;
  state: "ready" | "inactive" | "pending" | "warm" | "covered" | "slot";
};
export async function worklist(
  pairs: Pair[],
  scheduled: boolean,
  slot: string,
): Promise<Work[]> {
  if (!pairs.length) return [];
  const demand = !scheduled
    ? "select null::bytea topic_key, null::text platform, 0 demand where false"
    : process.env.UNFEED_DEMAND_VIEW === "1"
      ? "select * from feed_sync_demand"
      : demandProjection;
  const { rows } = await db.query<Work>(
    `
    with interest as materialized (${demand}), requests as (
      select q.*, ${normalize("q.topic")} as term from jsonb_to_recordset($1::jsonb) q(topic text,source text,rows int,cooldown int,price int)
    ), ledger as materialized (
      select source, ${normalize("query")} as term, status, created from runs
      where provider='mindcase'
    ), jobs as (
      select q.*,
        coalesce((select sum(demand)::int from interest where topic_key=sha256(convert_to(q.term,'UTF8')) and platform=q.source),0) as demand,
        (select count(*)::int from (
          select 1 from posts p join runs r on r.id=p.run
          where p.source=q.source and p.fetched>now()-q.cooldown*interval '1 minute'
          and ${verifiedReceipt}
          and not exists(select from removed where target=p.id)
          and p.document @@ phraseto_tsquery('simple',q.term) limit q.rows
        ) hits) as recent,
        (select case when bool_or(l.status in ('pending','queued','running')) then 'pending'
          when max(l.created)>now()-q.cooldown*interval '1 minute' then 'warm' end from ledger l where l.source=q.source
          and ($5 or case when q.source='Instagram' then replace(l.term,' ','')=replace(q.term,' ','') else l.term=q.term end)) as cached
      from requests q
    )
    select topic,source,rows,demand,recent,
      case when $2 and demand=0 then 'inactive'
           when cached is not null then cached
           when recent>=rows then 'covered'
           when exists(select from runs where slot=$3||source_name.source) then 'slot'
           else 'ready' end state
    from jobs source_name order by
          (select max(created) from ledger l where l.source=source_name.source and l.term=source_name.term) asc nulls first,
          demand desc, recent asc, price,topic,
          array_position($4::text[],source)`,
    [
      JSON.stringify(
        pairs.map((p) => ({
          ...p,
          cooldown: reuseMinutes(p.source),
          price: referenceCost(p.source),
        })),
      ),
      scheduled,
      slot,
      [...new Set(pairs.map((p) => p.source))],
      scheduled || /^scheduled[0-9]+$/.test(slot),
    ],
  );
  return rows;
}

// Scheduled imports cool down the whole connector, even for different topics.
// Manual requests keep the per-query check. Rechecked under the budget lock. Even if two workers planned the same
// search on opposite sides of a slot boundary, only one may reserve it.
export const unclaimed = `not exists (
  select from runs prior where prior.provider='mindcase' and prior.source=$2
    and (prior.status in ('pending','queued','running') or prior.created>now()-$7::int*interval '1 minute')
    and (coalesce($8::text like 'scheduled%',false) or case when $2='Instagram'
      then replace(${normalize("prior.query")},' ','')=replace(${normalize("$3::text")},' ','')
      else ${normalize("prior.query")}=${normalize("$3::text")} end)
)`;

// One scheduled batch per slot. A second invocation after a partially
// successful run waits until the following slot instead of buying a new batch.
export async function scheduledBatch(
  pairs: Pair[],
  slot: string,
  maxStarts: number,
  canFund: (pair: Pair) => boolean = () => true,
) {
  const jobs = await worklist(pairs, true, slot);
  const used = (
    await db.query(
      "select 1 from runs where left(slot,length($1))=$1 limit 1",
      [slot],
    )
  ).rowCount;
  // An overlapping import may already supply some of a topic's target.
  // Pay only for the missing capacity. Providers can still return old IDs.
  const ready = jobs
    .filter((j) => j.state === "ready")
    .map((j) => ({ ...j, rows: j.rows - j.recent }))
    .filter(canFund);
  const batch = used
    ? []
    : ready.filter((j) => j.topic === ready[0].topic).slice(0, maxStarts);
  return { jobs, batch, used: !!used };
}
