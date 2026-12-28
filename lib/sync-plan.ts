import {
  choices,
  coveredRows,
  normalTerm as normalize,
} from "./source-selection";
import type { PoolClient } from "pg";
import { configuredLookups } from "./topic-feeds";
import { z } from "zod";
import { db } from "./db";
import { paidConnector, type Source } from "./platforms";

// The scheduled worker only handles approved labels. It can compare them
// with live imports without obtaining any reader's actual topic words.
const sameSearch = (source: string, stored: string, term: string) => {
  const compact = (word: string) =>
    `case when ${source}='Instagram' then replace(${word},' ','') else ${word} end`;
  return `(${compact(stored)}=${compact(term)} or ${stored}='q:'||encode(sha256(convert_to(${compact(term)},'UTF8')),'hex'))`;
};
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
  const { price, fee } = paidConnector(source);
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
export { sourceLimits, type Limits } from "./source-selection";

// Only explicit saves and public refreshes create short-lived requests.
// Rejoin the live choices so cancelled selections immediately lose their vote.
export const demandProjection = `
with choices as (${choices}
    and reader.id::text in (
      select split_part(person,':',2) from write_window
      where person like 'pick:%' and started>now()-interval '2 hours'
    )
), per_reader as (
  select distinct c.person, sha256(convert_to(c.term,'UTF8')) as topic_key, platform
    from choices c join write_window w on w.person=c.marker
    where w.started>now()-interval '2 hours'
  union
  select distinct w.person, sha256(convert_to(lower(btrim(regexp_replace(normalize(term, NFKC),'[[:space:]]+', ' ', 'g'))),'UTF8')), platform
    from algorithms a left join accounts u on u.id::text=a.owner
    cross join lateral jsonb_array_elements_text(case when jsonb_array_length(a.config->'topics')>0 then a.config->'topics' else '[""]'::jsonb end) term
    cross join lateral jsonb_array_elements_text(a.config->'sources') platform
    join write_window w on w.person='member-refresh:'||a.id||':'||platform
    where a.public and platform<>'' and w.started>now()-interval '2 hours'
      and not exists(select from removed where target=a.id or target='@'||u.handle)
)
select topic_key,platform,count(*)::int as demand, true as selection_v1 from per_reader group by 1,2`;

export type Pair = {
  topic: string;
  source: import("./platforms").PaidSource;
  rows: number;
};
export type Work = Pair & {
  demand: number;
  recent: number;
  state: "ready" | "inactive" | "pending" | "warm" | "covered" | "slot";
};
export async function worklist(
  pairs: Pair[],
  scheduled: boolean,
  slot: string,
  starter?: string,
  client?: PoolClient,
): Promise<Work[]> {
  if (!pairs.length) return [];
  const demand = !scheduled
    ? "select null::bytea topic_key, null::text platform, 0 demand where false"
    : process.env.UNFEED_DEMAND_VIEW === "1"
      ? "select topic_key, platform, demand from feed_sync_demand where selection_v1"
      : demandProjection;
  const { rows } = await (client ?? db).query<Work>(
    `
    with interest as materialized (${demand}), requests as (
      select q.*, ${normalize("q.topic")} as term from jsonb_to_recordset($1::jsonb) q(topic text,source text,rows int,cooldown int,price int)
    ), ledger as materialized (
      select source, ${normalize("query")} as term, status, created from runs
      where provider='mindcase'
    ), votes as (
      select q.*,
        coalesce((select sum(demand)::int from interest where topic_key=sha256(convert_to(q.term,'UTF8')) and platform=q.source),0) as exact_votes,
        case when q.topic=$6 then coalesce((select sum(demand)::int from interest where topic_key=sha256(''::bytea) and platform=q.source),0) else 0 end as general_votes
      from requests q
    ), targets as (
      select v.*, case when exact_votes=0 and general_votes>0 then '' else term end wanted,
        exact_votes+general_votes as demand from votes v
    ), jobs as (
      select q.*,
        case when $2 and q.demand=0 then 0 else
          ${coveredRows("q.source", "q.wanted", "q.rows", "$2 or p.fetched>now()-q.cooldown*interval '1 minute'")}
        end as recent,
        (select case when bool_or(l.status in ('pending','queued','running')) then 'pending'
          when max(l.created)>now()-q.cooldown*interval '1 minute'
            or ($2 and bool_or(l.created>now()-interval '2 hours' and
              (${sameSearch("q.source", "l.term", "q.term")})))
            then 'warm' end from ledger l where l.source=q.source
          and ($5 or ${sameSearch("q.source", "l.term", "q.term")})) as cached
      from targets q
    )
    select topic,source,rows,demand,recent,
      case when $2 and demand=0 then 'inactive'
           when cached is not null then cached
           when recent>=rows then 'covered'
           -- Even an older demand marker must not bypass a free lookup that
           -- is pending, in backoff or hasn't run yet. Rechecked at reserve.
           when $2 and wanted<>'' and source=any($7::text[]) and
             not coalesce((select r.status='completed' from runs r
               where r.provider='topic-search' and r.source=source_name.source
               and r.query='q:'||encode(sha256(convert_to(source_name.term,'UTF8')),'hex')
               and r.created>now()-interval '4 hours'
               order by r.created desc limit 1),false)
             then 'inactive'
           when exists(select from runs where slot=$3||source_name.source) then 'slot'
           else 'ready' end state
    from jobs source_name order by
          (select max(created) from ledger l where l.source=source_name.source and ${sameSearch("source_name.source", "l.term", "source_name.term")}) asc nulls first,
          demand desc, recent asc, price,topic,
          array_position($4::text[],source)`,
    [
      JSON.stringify(
        pairs.map((p) => ({
          ...p,
          cooldown: slot.startsWith("shared-") ? 1440 : reuseMinutes(p.source),
          price: referenceCost(p.source),
        })),
      ),
      scheduled,
      slot,
      [...new Set(pairs.map((p) => p.source))],
      scheduled || /^scheduled[0-9]+$/.test(slot),
      starter ?? null,
      // News has one claim per independent publisher. It is handled at
      // demand capture, where the set of selected publishers is available.
      configuredLookups().filter((name) => name !== "News"),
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
    and (coalesce($8::text like 'scheduled%',false) or ${sameSearch("$2", normalize("prior.query"), normalize("$3::text"))})
)`;

// One scheduled batch per slot. A second invocation after a partially
// successful run waits until the following slot instead of buying a new batch.
export async function scheduledBatch(
  pairs: Pair[],
  slot: string,
  maxStarts: number,
  canFund: (pair: Pair) => boolean = () => true,
) {
  const jobs = await worklist(pairs, true, slot, pairs[0]?.topic);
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
