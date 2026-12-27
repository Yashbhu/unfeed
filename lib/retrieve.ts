import { contentWords } from "./search-document";
import { postCache, hydratePosts, digestSQL } from "./post-cache";
import { verifiedReceipt } from "./provenance";
import { channelMatch, channelTopics } from "./channels";
import { feedbackWeight, neighborFloor, type Tuning } from "./tuning";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { db } from "./db";
import type { Post } from "./content";
import type { Config } from "./model";
import type { Feedback } from "./graph";
import { encode, modelId, modelDir } from "./encoder";
import type { History } from "./rank";
import { windowCap } from "./reading-window";
import { expand, tokens } from "./topics";

export type Match = { topic: string; cosine: number };
export type Taste = {
  kind: Feedback["kind"];
  cosine: number;
  strength: number;
};
export type Features = {
  topics: Map<string, Match>;
  vectors: Map<string, number[]>;
  taste: Map<string, Taste>;
};
import { cosine } from "./vectors";
export { cosine };
const queries = new Map<string, Promise<number[]>>();
function queryVector(text: string) {
  const key = text.normalize("NFKC").trim().toLowerCase();
  let promise = queries.get(key);
  if (!promise) {
    if (queries.size >= 128) queries.delete(queries.keys().next().value!);
    promise = encode(key).catch((e) => {
      queries.delete(key);
      throw e;
    });
    queries.set(key, promise);
  }
  return promise;
}
export function clearQueries() {
  queries.clear();
}
export async function denseReady() {
  return (
    process.env.UNFEED_VECTORS !== "off" &&
    existsSync(join(modelDir, "model_quantized.onnx")) &&
    (await db.query("select to_regclass('post_semantics') is not null as ok"))
      .rows[0].ok
  );
}
// Only public, model-specific vectors are reusable. A post's row must still
// pass all visibility checks on every read. Each query sends row versions
// and only transfers vectors whose PostgreSQL tuple changed or was evicted.
const sharedVectors = new Map<
  string,
  { version: string; vector: number[]; expires: number }
>();
function rememberVector(
  post: string,
  version: string,
  value: string | null,
  cached?: number[],
) {
  if (!value) {
    if (!cached) throw Error("Missing post embedding");
    return cached;
  }
  const vector: number[] = JSON.parse(value);
  if (sharedVectors.size >= 512)
    sharedVectors.delete(sharedVectors.keys().next().value!);
  sharedVectors.set(post, { version, vector, expires: Date.now() + 120000 });
  return vector;
}
async function retained(ids: string[]) {
  const selected = [...new Set(ids)];
  if (!selected.length) return new Map<string, number[]>();
  // Snapshot the references in case another read evicts an entry while we wait.
  const now = Date.now();
  const local = selected.map((id) => {
    const hit = sharedVectors.get(id);
    return hit && hit.expires > now ? hit : undefined;
  });
  const rows = await db.query(
    `select s.post, k.ord::int i,
        concat_ws('/',s.tableoid,s.xmin,s.ctid) as version,
        case when k.version is distinct from concat_ws('/',s.tableoid,s.xmin,s.ctid)
             then s.embedding::text end as value
     from unnest($2::text[],$3::text[]) with ordinality as k(post,version,ord)
     join post_semantics s on s.post=k.post join posts p on p.id=s.post
     where s.model=$1 and p.run is not null and not exists(select from removed where target=s.post)`,
    [modelId, selected, local.map((item) => item?.version ?? null)],
  );
  const result = new Map<string, number[]>();
  for (const { post, i, version, value } of rows.rows) {
    result.set(
      post,
      rememberVector(post, version, value, local[i - 1]?.vector),
    );
  }
  return result;
}
export async function savedVectors(posts: Post[]) {
  if (!posts.length || !(await denseReady())) return;
  return retained(posts.slice(0, 60).map((x) => x.id));
}
// Share eligibility checks and limits with the lexical fallback.
const candidateSql = (
  picks: "$6" | "$13",
) => `with eligible as not materialized (select * from posts where source=any($1) and (run is null)=$2
 and published >= $5::timestamptz and not exists(select from removed where target=id)),
 pool as (
 (select id from eligible where $3<>'' order by embedding operator(unfeed_vectors.<->) feed_embedding(to_tsvector('english',$3)),id limit 48)
 union
 (select id from eligible where document @@ to_tsquery('simple',nullif($3,'')) order by ts_rank(document,to_tsquery('simple',nullif($3,''))) desc,published desc,id limit 160)
 union select hit.id from unnest(${picks}::text[]) q(value)
   cross join lateral (select id from eligible where document @@ plainto_tsquery('simple',q.value) or ${contentWords("data")} @@ plainto_tsquery('simple',q.value)
     order by (document @@ phraseto_tsquery('simple',q.value)) desc,
       ts_rank_cd(document,plainto_tsquery('simple',q.value),32) desc,published desc,id limit 16) hit
 union (select id from eligible where data->>'creator'=any($4) order by published desc,id limit 40)
 union (select id from eligible order by published desc,id limit ${windowCap + 1})
 union select x.id from unnest($1::text[]) s cross join lateral (select id from eligible where source=s order by published desc,id limit 40) x)`;

// Combine IDs before fetching JSON. Each candidate travels once even if
// it matched multiple topics, history seeds and full-text search.
// Feedback outside the selected channels supplies vectors only.
const hybridSql = (shared: boolean) => `${candidateSql("$13")},
  hits as (
    select k.ord,h.post,h.distance
    from unnest($7::text[]) with ordinality k(v,ord)
    cross join lateral (
      select s.post,s.embedding operator(public.<=>) k.v::public.vector as distance
      from post_semantics s join eligible p on p.id=s.post
      where s.model=$6
      order by s.embedding operator(public.<=>) k.v::public.vector limit 48
    ) h
  ), best as (
    select distinct on (post) post, (ord-1)::int idx, 1-distance similarity
    from hits where distance<=0.75 order by post,distance,ord
  ), neighbors as (
    select neighbor.post from post_semantics seed
    cross join lateral (
      select s.post,s.embedding operator(public.<=>) seed.embedding as distance
      from post_semantics s where s.model=$6 and s.post<>seed.post
      order by s.embedding operator(public.<=>) seed.embedding limit 12
    ) neighbor
    where seed.post=any($8::text[]) and seed.model=$6 and neighbor.distance<=$9
  ), wanted as (
    select id,bool_or(original) as baseline,bool_or(candidate) as candidate
    from (
      select id,true original,true candidate from pool
      union all select post,false,true from best
      union all select p.id,false,true from neighbors n join eligible p on p.id=n.post
      union all select unnest($10::text[]),false,false
    ) ids group by id
  )
  select w.id, ${shared ? "null::jsonb data,case when w.candidate then " + digestSQL + " end fingerprint" : "case when w.candidate then p.data end data"},w.baseline,b.idx,b.similarity,
    case when s.post is not null then concat_ws('/',s.tableoid,s.xmin,s.ctid) end version,
    case when k.version is distinct from concat_ws('/',s.tableoid,s.xmin,s.ctid)
      then s.embedding::text end value
  from wanted w join posts p on p.id=w.id
  left join best b on b.post=w.id
  left join post_semantics s on s.post=w.id and s.model=$6
  left join unnest($11::text[],$12::text[]) k(post,version) on k.post=w.id
  where p.run is not null and not exists(select from removed where target=w.id)
  ${shared ? "and exists(select from runs r where r.id=p.run and " + verifiedReceipt + ")" : ""}`;

export async function retrieve(
  c: Config,
  interests: string[],
  history: History,
  samples: boolean,
  feedback: Feedback[],
  now: number,
  mode: "auto" | "baseline" | "hybrid" = "auto",
  tuning?: Tuning,
  hasIndex?: boolean,
) {
  const terms =
    [...c.topics, ...interests, ...expand(c.topics), ...history.words]
      .join(" ")
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? [];
  // Protect small interests from the combined full-text cutoff.
  const picks =
    c.topics.length > 0
      ? [
          ...new Set(
            [...c.topics, ...(c.strict ? [] : expand(c.topics))]
              .map((t) => tokens(t).join(" "))
              .filter(Boolean),
          ),
        ].slice(0, 24)
      : [];
  const params = [
    c.sources,
    samples,
    terms.slice(0, 120).join(" | "),
    !c.strict && c.sources.includes("YouTube")
      ? [
          ...history.authors,
          ...Object.keys(channelTopics).filter((k) =>
            channelMatch(k, c.topics),
          ),
        ]
      : history.authors,
    c.windowHours ? new Date(now - c.windowHours * 36e5) : "-infinity",
  ];
  const cache = samples ? undefined : postCache();
  const plain = async () => {
    if (cache) {
      const { rows } = await db.query<{
        id: string;
        data: Post | null;
        fingerprint: string;
      }>(
        `${candidateSql("$6")} select p.id,null::jsonb data,${digestSQL} fingerprint
          from pool join posts p using(id) join runs r on r.id=p.run where ${verifiedReceipt}`,
        [...params, picks],
      );
      await hydratePosts(rows, cache);
      return {
        posts: rows.flatMap((r) => (r.data ? [r.data] : [])),
        dense: undefined,
      };
    }
    const { rows } = await db.query<{ data: Post }>(
      `${candidateSql("$6")} select data from pool join posts using(id)`,
      [...params, picks],
    );
    return { posts: rows.map((r) => r.data), dense: undefined };
  };
  if (samples || mode === "baseline") return plain();
  try {
    const available =
      process.env.UNFEED_VECTORS !== "off" &&
      existsSync(join(modelDir, "model_quantized.onnx")) &&
      (hasIndex ?? (await denseReady()));
    if (!available) {
      if (mode === "hybrid")
        throw Error("Run npm run model and npm run embed before benchmarking");
      return plain();
    }
    const termsToEmbed = c.strict ? [] : [...new Set(c.topics)].slice(0, 8);
    const encoded: string[] = [];
    for (const term of termsToEmbed)
      encoded.push(JSON.stringify(await queryVector(term)));
    const events = new Map<string, Feedback>();
    for (const e of feedback.slice(0, 80)) {
      if (history.hidden.includes(e.data.id)) continue;
      if (!events.has(e.data.id) || events.get(e.data.id)?.kind === "saved")
        events.set(e.data.id, e);
    }
    // Look outside the recent pool for neighbors of this reader's positive feedback.
    // The caller has already scoped the events to one person and feed.
    const seeds = [...events]
      .filter(
        ([, event]) =>
          event.kind !== "less" &&
          now - event.updated.getTime() <=
            4 * (tuning?.halfLife ?? 14) * 86400000,
      )
      .slice(0, 6)
      .map(([id]) => id);
    const pool = new Map<string, Post>();
    const topics = new Map<string, Match>();
    const vectors = new Map<string, number[]>();
    const baseline: Post[] = [];
    // Snapshot references so another read can evict entries safely while
    // this query runs. Send only public IDs and tuple versions.
    const cached = new Map<string, { version: string; vector: number[] }>();
    const at = Date.now();
    for (const [id, entry] of sharedVectors)
      if (entry.expires > at) cached.set(id, entry);
    const { rows } = await db.query<{
      id: string;
      data: Post | null;
      baseline: boolean;
      idx: number | null;
      similarity: number;
      version: string | null;
      value: string | null;
    }>(hybridSql(!!cache), [
      ...params,
      modelId,
      encoded,
      seeds,
      1 - neighborFloor(tuning),
      [...events.keys()],
      [...cached.keys()],
      [...cached.values()].map((v) => v.version),
      picks,
    ]);
    if (cache) await hydratePosts(rows, cache);
    for (const {
      id,
      data,
      baseline: original,
      idx,
      similarity,
      version,
      value,
    } of rows) {
      if (data) {
        pool.set(id, data);
        if (original) baseline.push(data);
        if (idx !== null)
          topics.set(id, { topic: termsToEmbed[idx], cosine: similarity });
      }
      if (version)
        vectors.set(
          id,
          rememberVector(id, version, value, cached.get(id)?.vector),
        );
    }
    if (mode === "hybrid" && baseline.some((p) => !vectors.has(p.id)))
      throw Error("Incomplete index");
    if (!vectors.size) return { posts: baseline, dense: undefined };
    const taste = new Map<string, Taste>();
    // Retain the strongest signed neighbor, once per reacted-to post. Avoid self boosts.
    for (const [seed, e] of events) {
      const a = vectors.get(seed);
      if (!a) continue;
      const vote = feedbackWeight(e.kind, now - e.updated.getTime(), tuning);
      for (const [id, b] of vectors) {
        if (id === seed || !pool.has(id)) continue;
        const similarity = cosine(a, b);
        if (similarity < neighborFloor(tuning)) continue;
        const strength =
          vote *
          Math.min(
            0.32,
            (similarity - Math.min(0.34, neighborFloor(tuning) - 0.04)) * 0.95,
          );
        if (Math.abs(strength) > Math.abs(taste.get(id)?.strength ?? 0))
          taste.set(id, { kind: e.kind, cosine: similarity, strength });
      }
    }
    return { posts: [...pool.values()], dense: { topics, vectors, taste } };
  } catch (e) {
    if (mode === "hybrid") throw e;
    console.warn("Local vector retrieval unavailable, using lexical ranking");
    return { ...(await plain()), degraded: true };
  }
}
