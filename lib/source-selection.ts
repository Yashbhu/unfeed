import { z } from "zod";
import { db } from "./db";
import { checkFreeSources } from "./refresh-library";
import { publicSources } from "./public-feeds";
import { isAccountViewer } from "./person";
import { type Source, sources } from "./platforms";
import { verifiedReceipt } from "./provenance";
import { feedVisible } from "./visibility";

// Resolve only committed choices. A saved algorithm cannot override a muted
// platform, and its marker stops matching on edit, unfollow or removal.
export const normalTerm = (expr: string) =>
  `lower(btrim(regexp_replace(normalize(${expr}, NFKC),'[[:space:]]+', ' ', 'g')))`;

export const choices = `
  select distinct reader.id::text person, c.scope, platform,
    ${normalTerm("term")} term,
    'pick:'||reader.id||':'||c.scope||':'||platform||':'||
      encode(sha256(convert_to(${normalTerm("term")},'UTF8')),'hex') marker
  from accounts reader
  left join profiles p on p.person=reader.id::text
  cross join lateral (
    select 'home' scope, p.preferences->'interests' topics, p.preferences->'platforms' platforms
      where p.preferences is not null
    union all
    select 'feed-'||a.id, a.config->'topics', a.config->'sources'
      from algorithms a left join accounts u on u.id::text=a.owner
      where (a.owner=reader.id::text or exists(select from follows f where f.person=reader.id::text and f.algorithm=a.id))
        and ${feedVisible("reader.id::text")}
  ) c
  cross join lateral jsonb_array_elements_text(case when jsonb_array_length(c.topics)>0 then c.topics else '[""]'::jsonb end) term
  cross join lateral jsonb_array_elements_text(coalesce(c.platforms,'${JSON.stringify(sources)}'::jsonb)) platform
  where p.preferences->>'paused' is distinct from 'true'
    and coalesce((p.preferences->'platforms') ? platform,true)
    and (c.platforms is not null or exists(select from posts stored where stored.source=platform and stored.run is not null))
    and not exists (select from jsonb_array_elements_text(p.preferences->'muted') muted
      where ${normalTerm("muted")}=${normalTerm("term")})`;

// A topic-less selection counts any verified post on that platform. Include
// the hashtag spelling used by search adapters for multi-word topics.
export const coveredRows = (
  source: string,
  term: string,
  target: string,
  fresh = "true",
) =>
  `(select count(*)::int from (
    select 1 from posts p join runs r on r.id=p.run
    where p.source=${source} and (${fresh}) and ${verifiedReceipt}
      and not exists(select from removed where target=p.id)
      and (${term}='' or p.document @@ phraseto_tsquery('simple',${term})
        or (strpos(${term},' ')>0 and p.document @@ plainto_tsquery('simple',replace(${term},' ',''))))
    limit ${target}
  ) hits)`;

export type Selection = { missing: Source[]; unavailable?: boolean };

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

export function selectionTarget() {
  const n = Number(process.env.UNFEED_ROWS_PER_SOURCE?.trim() || 3);
  if (!Number.isInteger(n) || n < 1 || n > 20)
    throw Error("Invalid selection target");
  return n;
}

// Called after commit, never from a preview or passive read. Free imports and
// worker notifications must never turn a successful save into a failed save.
export async function requestSources(
  person: string,
  feed?: string,
): Promise<Selection | undefined> {
  if (!isAccountViewer(person)) return;
  const scope = feed ? "feed-" + feed : "home";
  try {
    const limits = JSON.stringify(sourceLimits());
    const target = selectionTarget();
    const inspect = async (record: boolean) => {
      const { rows } = await db.query<{ source: Source }>(
        `
        with gaps as materialized (
          select platform source, marker from (${choices}) c
          cross join lateral (select coalesce(($5::jsonb->>c.platform)::int,$3::int) as wanted) cap
          where person=$1 and scope=$2
            and (exists(select from posts where run is not null) or not exists(select from posts))
            and ${coveredRows("c.platform", "c.term", "cap.wanted")}<cap.wanted
        ), recorded as (
          insert into write_window(person,started,hits)
          select marker,now(),1 from gaps where $4 and source<>all($6::text[]) order by marker
          on conflict(person) do update set started=excluded.started
          where write_window.started < now()-interval '15 minutes'
          returning 1
        ), wake as materialized (
          select pg_notify('unfeed_selection','') where exists(select from recorded)
        )
        select distinct source from gaps left join wake on true order by source`,
        [
          person,
          scope,
          target,
          record,
          limits,
          ["Hacker News", ...publicSources],
        ],
      );
      return rows.map((r) => r.source);
    };
    const gaps = await inspect(false);
    if (!gaps.length) return { missing: [] };
    let unavailable = false;
    try {
      await checkFreeSources(gaps);
    } catch {
      unavailable = true;
    }
    return { missing: await inspect(true), unavailable };
  } catch {
    console.warn("Source check unavailable after save");
    return { missing: [], unavailable: true };
  }
}
