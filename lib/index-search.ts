import { contentWords } from "./search-document";
import { windowCap } from "./reading-window";
import { lowSignal } from "./post-quality";
import { db } from "./db";
import type { Entry } from "./discovery";
import type { Source } from "./platforms";
import { expand, tokens } from "./topics";
import { verifiedReceipt } from "./provenance";

// Search the full verified index, including stories outside the initial recent window.
// The browser supplies plain words only. Never forward them to a provider here.
export async function searchIndex(
  term: string,
  source?: Source | readonly Source[],
): Promise<Entry[]> {
  const parts = tokens(term);
  const words = [...new Set(parts)];
  if (!words.length || words.length > 12) return [];
  const allWords = words
    .map((w) => "(" + [w, ...expand([w])].join(" | ") + ")")
    .join(" & ");
  // Match the same joined hashtag spelling as the ranker, e.g. #IndieGames.
  const full =
    parts.length > 1 ? "(" + allWords + ") | " + parts.join("") : allWords;
  const { rows } = await db.query<Entry>(
    `
  with q as (select to_tsquery('simple',$1) terms, phraseto_tsquery('simple',$2) phrase),
  ranked as (
    select p.id,p.data,p.source,p.published,
    (${contentWords("p.data")} @@ q.phrase)::int + ts_rank_cd(${contentWords("p.data")},q.terms,32) as relevance
    from posts p join runs r on r.id=p.run cross join q
    where ($3::text[] is null or p.source=any($3)) and (p.document @@ q.terms or ${contentWords("p.data")} @@ q.terms)
    and not exists(select from removed where target=p.id)
    and ${verifiedReceipt}
    order by relevance desc,p.published desc,p.id limit $4
  )
  select id,source,data->>'author' author,data->>'creator' creator,data->>'community' community,
    data->>'url' url,data->>'date' date,data#>>'{media,kind}' kind,
    left(ts_headline('simple',concat_ws(' ',data->>'title',data->>'body'),q.terms,
    'StartSel="", StopSel="", MaxWords=42, MinWords=12, MaxFragments=2'),400) excerpt
  from ranked cross join q order by relevance desc,published desc,id`,
    [
      full,
      term,
      typeof source === "string" ? [source] : (source ?? null),
      windowCap,
    ],
  );
  return rows.filter((p) => !lowSignal(p.source, p.excerpt));
}
