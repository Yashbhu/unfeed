import { fillTopics } from "./topic-search";
import { directPublishers } from "./publishers";
import { publicSources } from "./public-feeds";
import { db } from "./db";
import { directStories } from "./hn";
import { directVideos } from "./youtube-feed";
import { archives, sources, type Source } from "./platforms";
import { feedVisible } from "./visibility";

// Active checks use only free adapters. Resolve the recipe
// and permissions server-side, before the normal reader snapshot and ETag.
export async function refreshLibrary(
  person: string,
  feed?: string,
  channel?: Source,
  manual = false,
) {
  const { rows } = await db.query<{ source: Source; topical: boolean }>(
    `
    with eligible as (
      select source, p0.preferences,
         case when $2::text is null then
            p0.preferences->>'topicSearch'='true' and jsonb_array_length(p0.preferences->'interests')>0
          else a.owner=$1 and a.config->>'topicSearch'='true' and jsonb_array_length(a.config->'topics')>0
         end topical
      from unnest($3::text[]) src(source)
      left join profiles p0 on p0.person=$1
      left join algorithms a on a.id=$2
      left join accounts u on u.id::text=a.owner
      where ($2::text is null or ((a.public or (a.owner=$1 and a.config->>'topicSearch'='true')) and ${feedVisible("$1")}))
        and p0.preferences->>'paused' is distinct from 'true'
        and (a.id is null or (a.config->'sources') ? source)
        and coalesce((p0.preferences->'platforms') ? source,true)
        and (exists(select from posts where run is not null) or not exists(select from posts))
    ), interest as (
      insert into write_window(person,started,hits)
        select 'member-refresh:'||$2||':'||source,now(),1 from eligible
        where $4::boolean and $2::text is not null and source<>all($5::text[])
          and exists(select from algorithms where id=$2 and public)
          and preferences->>'paused' is distinct from 'true'
          and not exists(select from write_window where person='member-refresh:'||$2||':'||source
            and started>=now()-interval '15 minutes')
        order by source
        on conflict(person) do update set started=now()
        where write_window.started<now()-interval '15 minutes'
    ) select source,topical from eligible`,
    [
      person,
      feed ?? null,
      channel ? [channel] : sources,
      manual,
      ["Hacker News", ...publicSources, ...archives],
    ],
  );
  const selected = rows.map((r) => r.source);
  if (!selected.length) return;
  if (rows.some((r) => r.topical)) {
    const result = await fillTopics(
      person,
      feed ? "feed-" + feed : "home",
      selected,
    );
    if (result.failed.length) throw Error("Some sources unavailable");
    return;
  }
  await checkFreeSources(selected);
}

export async function checkFreeSources(eligible: Source[]) {
  const checks: Promise<unknown>[] = [];
  if (eligible.includes("Hacker News")) checks.push(directStories());
  if (eligible.includes("YouTube")) checks.push(directVideos());
  const publishers = publicSources.filter((s) => eligible.includes(s));
  if (publishers.length)
    checks.push(
      directPublishers(publishers).then(({ failed, completed }) => {
        if (failed.length && !completed.length)
          throw Error("Publisher unavailable");
      }),
    );
  const outcomes = await Promise.allSettled(checks);
  if (outcomes.some((o) => o.status === "rejected"))
    throw Error("Free source unavailable");
}
