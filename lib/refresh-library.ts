import { db } from "./db";
import { directStories } from "./hn";
import { sources, type Source } from "./platforms";
import { feedVisible } from "./visibility";

// Only the explicit refresh action gets this extra query. Resolve the recipe
// and permissions server-side, before the normal reader snapshot and ETag.
export async function refreshLibrary(
  person: string,
  feed?: string,
  channel?: Source,
) {
  const { rows } = await db.query<{ source: Source }>(
    `
    with eligible as (
      select source, p0.preferences
      from unnest($3::text[]) src(source)
      left join profiles p0 on p0.person=$1
      left join algorithms a on a.id=$2
      left join accounts u on u.id::text=a.owner
      where ($2::text is null or (a.public and ${feedVisible("$1")}))
        and (a.id is null or (a.config->'sources') ? source)
        and coalesce((p0.preferences->'platforms') ? source,true)
        and exists(select from posts where run is not null)
    ), interest as (
      insert into write_window(person,started,hits)
        select 'refresh:'||$2||':'||source,now(),1 from eligible
        where $2::text is not null and source<>'Hacker News'
          and preferences->>'paused' is distinct from 'true'
          and not exists(select from write_window where person='refresh:'||$2||':'||source
            and started>=now()-interval '15 minutes')
        order by source
        on conflict(person) do update set started=now()
        where write_window.started<now()-interval '15 minutes'
    ) select source from eligible`,
    [person, feed ?? null, channel ? [channel] : sources],
  );
  if (rows.some((r) => r.source === "Hacker News")) await directStories();
}
