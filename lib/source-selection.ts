import { fillTopics, type SearchReport } from "./topic-search";
import { configuredLookups } from "./topic-feeds";
import { z } from "zod";
import { db } from "./db";
import { checkFreeSources } from "./refresh-library";
import { publicSources } from "./public-feeds";
import { isAccountViewer, validToken } from "./person";
import { type Source, archives, sources } from "./platforms";
import { choices, coveredRows } from "./topic-coverage";
export { choices, coveredRows, normalTerm } from "./topic-coverage";
export type Selection = {
  missing: Source[];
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

// Called after commit, never from a preview or passive read. Free imports and
// worker notifications must never turn a successful save into a failed save.
export async function requestSources(
  person: string,
  feed?: string,
  search: boolean | null = false,
): Promise<Selection | undefined> {
  if (search === null) return;
  if (!isAccountViewer(person) && (!search || !validToken(person))) return;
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
          ["Hacker News", ...publicSources, ...archives],
        ],
      );
      return rows.map((r) => r.source);
    };
    if (search) {
      const available: readonly Source[] = configuredLookups();
      // The reservation rechecks coverage inside the shared claim lock and
      // honors the selected date window. This path never signals paid demand.
      let result: SearchReport | undefined;
      try {
        result = await fillTopics(
          person,
          scope,
          undefined,
          Math.max(6, target),
        );
      } catch {
        console.warn("Could not check public topics");
      }
      // Public topic checks do not signal the paid scheduler, even on misses.
      const missing = isAccountViewer(person) ? await inspect(false) : [];
      return {
        missing,
        search: result,
        libraryOnly: missing.filter((s) => !available.includes(s)),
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
