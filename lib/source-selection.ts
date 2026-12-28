import { liveEnabled, searchTopics } from "./live-mindcase";
import { type SearchReport } from "./topic-search";
import { configuredLookups } from "./topic-feeds";
import { z } from "zod";
import { db } from "./db";
import { checkFreeSources } from "./free-feeds";
import { publicSources } from "./public-feeds";
import { isAccountViewer } from "./person";
import { type Source, directOnly, sources } from "./platforms";
import { choices, coveredRows } from "./topic-coverage";
export { choices, coveredRows, normalTerm } from "./topic-coverage";
export type Selection = {
  missing: Source[];
  checking?: boolean;
  background?: boolean;
  unavailable?: boolean;
  search?: SearchReport;
  libraryOnly?: Source[];
};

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

// Called after commit, never from a preview. Provider imports and
// worker notifications must never turn a successful save into a failed save.
export async function requestSources(
  person: string,
  feed?: string,
  search: boolean | null = false,
  only?: Source[],
  advancing = false,
  explicit = !only,
  defer?: (task: () => Promise<void>) => void,
): Promise<Selection | undefined> {
  if (search === null) return;
  if (!isAccountViewer(person)) return;
  if (search && explicit && !advancing && defer && liveEnabled()) {
    defer(async () => {
      await requestSources(person, feed, true, only, false, true);
    });
    return { missing: [], background: true };
  }
  const scope = feed ? "feed-" + feed : "home";
  try {
    const limits = JSON.stringify(sourceLimits());
    const target = selectionTarget();
    const inspect = async (
      record: boolean,
      exclude: readonly Source[] = [
        "Hacker News",
        ...publicSources,
        ...directOnly,
      ],
    ) => {
      const { rows } = await db.query<{ source: Source }>(
        `
        with gaps as materialized (
          select platform source, marker from (${choices}) c
          cross join lateral (select coalesce(($5::jsonb->>c.platform)::int,$3::int) as wanted) cap
          where person=$1 and scope=$2 and c.platform=any($7::text[])
            and (not $8::boolean or (
              c.term<>'' and c.term !~ '[0-9]{4}' and c.term ~ '^[[:alpha:]][[:alnum:]]*( [[:alnum:]]+){0,4}$'
              and length(c.term) between 2 and 48
              and exists(select from profiles pp left join algorithms aa on 'feed-'||aa.id=$2 and aa.owner=$1
                where pp.person=$1 and (case when $2='home' then pp.preferences else aa.config end)->>'topicSearch'='true'
                and not exists(select from jsonb_array_elements_text(coalesce(pp.preferences->'muted','[]')||coalesce(aa.config->'exclude','[]')) x
                  where x<>'' and strpos(' '||c.term||' ',' '||lower(x)||' ')>0))
            ))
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
          exclude,
          only ?? sources,
          !!search,
        ],
      );
      return rows.map((r) => r.source);
    };
    if (search) {
      const available: readonly Source[] = configuredLookups();
      // The reservation rechecks coverage inside the shared claim lock and
      // honors the selected date window. Static publishers have no topic endpoint.
      let result: SearchReport | undefined;
      try {
        const topics = await searchTopics(
          person,
          scope,
          only,
          advancing,
          explicit,
        );
        result = topics;
        const initial = await inspect(false);
        const fixed = initial.filter(
          (s) => publicSources.some((p) => p === s) && !available.includes(s),
        );
        if (fixed.length) {
          try {
            await checkFreeSources(fixed);
            result.checked.push(...fixed);
          } catch {
            result.failed.push(...fixed);
          }
        }
      } catch {
        console.warn("Could not check public topics");
      }
      // Live mode owns topic gaps. Never queue a second paid job for them.
      const deferredSources = sources.filter(
        (s) =>
          (available.includes(s) && !result?.checked.includes(s)) ||
          (s === "YouTube" && !available.includes(s) && !advancing) ||
          result?.continuing?.includes(s),
      );
      const missing = await inspect(!!result && !liveEnabled(), [
        ...directOnly,
        ...deferredSources,
        ...(result?.failed ?? []),
      ]);
      return {
        missing,
        search: result,
        libraryOnly: missing.filter(
          (s) => !available.includes(s) && !result?.checked.includes(s),
        ),
        unavailable: !result || !!result.failed.length,
      };
    }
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
