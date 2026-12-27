import { contentWords } from "./search-document";
import { paidSources as sources } from "./platforms";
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

// The ranker accepts ordinary English singular/plural matches. Count those
// before requesting more videos, without turning "cats" into a substring.
export const videoTextMatch = (term: string) => `(
    p.document @@ phraseto_tsquery('simple',${term})
    or (${term} ~ '^[a-z]{3,}$' and p.document @@ plainto_tsquery('simple',
      case when ${term} ~ '[^sui]s$' then left(${term},-1) else ${term}||'s' end))
  )`;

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
        or ${contentWords("p.data")} @@ phraseto_tsquery('simple',${term})
        or (p.source='YouTube' and ${videoTextMatch(term)})
        or (strpos(${term},' ')>0 and p.document @@ plainto_tsquery('simple',replace(${term},' ',''))))
    limit ${target}
  ) hits)`;
