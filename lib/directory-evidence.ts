import { availability } from "./availability";
import { channelMatch, channelTopics } from "./channels";
import { db } from "./db";
import type { Entry } from "./discovery";
import type { Algo, Pref } from "./model";
import { lowSignal } from "./post-quality";
import { verifiedReceipt } from "./provenance";
import { expand, tokens } from "./topics";

// Both Discover and the sitemap start with this bounded, receipt-checked
// sample. No reader accounts, provider requests or embedding jobs.
export function recentEntries(platforms: "$1" | "$6") {
  return `select recent.* from unnest(${platforms}::text[]) as sources(platform)
    cross join lateral (
      select p.id,p.source,p.data->>'author' author,p.data->>'creator' creator,
        p.data->>'community' community,p.data->>'url' url,p.data->>'date' date,p.data->'media'->>'kind' kind,
        case when length(p.data#>>'{media,images,0}') <= 384 then p.data#>>'{media,images,0}' end thumbnail,
        left(coalesce(nullif(p.data->>'title',''),p.data->>'body',''),320) excerpt,
        p.published
      from posts p join runs r on r.id=p.run and r.source=p.source
      where p.source=platform and ${verifiedReceipt} and not exists(select from removed where target=p.id)
      order by p.published desc,p.id limit 160
    ) recent order by recent.published desc,recent.id`;
}

type Listing = Pick<Algo, "config" | "public" | "matchingSources">;
// One bounded server-only projection, keyed by the library revision and
// public lookup terms. Never cache a reader's filters or matching decisions.
let last: { key: string; expires: number; rows: Entry[] } | undefined;
export async function markAvailable(
  feeds: Listing[],
  entries: Entry[],
  prefs: Pref,
  now: number,
  revision?: string | null,
) {
  const evidence = availability(entries, prefs, now);
  const missing: Listing[] = [];
  const terms = new Set<string>();
  for (const a of feeds) {
    if (!a.public) continue;
    a.matchingSources = evidence(a.config);
    if (a.matchingSources.length) continue;
    missing.push(a);
    const { topics, strict, required } = a.config;
    for (const term of [
      ...topics,
      ...required,
      ...(strict ? [] : expand(topics)),
    ]) {
      const text = tokens(term).join(" ");
      if (text && terms.size < 48) terms.add(text);
    }
  }
  const creators = Object.keys(channelTopics).filter((creator) =>
    missing.some(
      ({ config: c }) =>
        !c.strict &&
        c.sources.includes("YouTube") &&
        channelMatch(creator, c.topics),
    ),
  );
  if (!terms.size && !creators.length) return;
  const key = revision && JSON.stringify([revision, [...terms], creators]);
  let rows: Entry[];
  if (key && last?.key === key && last.expires > now) rows = last.rows;
  else {
    rows = await olderEntries([...terms], creators);
    if (key && Buffer.byteLength(JSON.stringify(rows)) <= 1024 * 1024)
      last = { key, rows, expires: now + 60000 };
  }
  const deeper = availability(rows, prefs, now);
  for (const a of missing) a.matchingSources = deeper(a.config);
}

async function olderEntries(terms: string[], creators: string[]) {
  // Recent titles can miss an older or body-only match. Probe the full-text
  // index once for the remaining topics, then enforce source, window, format,
  // required words and exclusions again. Never send these bodies to clients.
  const { rows } = await db.query<Entry>(
    `with hits as (
       select distinct hit.id from unnest($1::text[]) term(value)
       cross join lateral (
         select p.id from posts p
         where p.run is not null and p.document @@ plainto_tsquery('simple',term.value)
           and not exists(select from removed where target=p.id)
         order by (p.document @@ phraseto_tsquery('simple',term.value)) desc,
           ts_rank_cd(p.document,plainto_tsquery('simple',term.value),32) desc,p.published desc,p.id limit 16
       ) hit
       union
       select video.id from unnest($2::text[]) channel(creator)
       cross join lateral (
         select p.id from posts p
         where p.source='YouTube' and p.run is not null and p.data->>'creator'=channel.creator
           and not exists(select from removed where target=p.id)
         order by p.published desc,p.id limit 40
       ) video
     )
     select p.id,p.source,p.data->>'author' author,p.data->>'creator' creator,
       p.data->>'community' community,p.data->>'date' date,p.data->'media'->>'kind' kind,
       concat_ws(' ',p.data->>'title',p.data->>'body') excerpt
     from hits h join posts p on p.id=h.id join runs r on r.id=p.run where ${verifiedReceipt}`,
    [terms, creators],
  );
  return rows.filter((p) => !lowSignal(p.source, p.excerpt));
}
