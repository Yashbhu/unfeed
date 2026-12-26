import { feedbackWeight, neighborFloor, type Tuning } from "./tuning";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { db } from "./db";
import type { Post } from "./content";
import type { Config } from "./model";
import type { Feedback } from "./graph";
import { encode, modelId, modelDir } from "./encoder";
import type { History } from "./rank";
import { expand } from "./topics";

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
export const cosine = (a: number[], b: number[]) =>
  Math.min(
    1,
    a.reduce((s, w, i) => s + w * b[i], 0),
  );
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
    const vector = value ? JSON.parse(value) : local[i - 1]?.vector;
    if (!vector) throw Error("Missing post embedding");
    if (value) {
      if (sharedVectors.size >= 512)
        sharedVectors.delete(sharedVectors.keys().next().value!);
      sharedVectors.set(post, { version, vector, expires: now + 120000 });
    }
    result.set(post, vector);
  }
  return result;
}
export async function savedVectors(posts: Post[]) {
  if (!posts.length || !(await denseReady())) return;
  return retained(posts.slice(0, 60).map((x) => x.id));
}
export async function retrieve(
  c: Config,
  interests: string[],
  history: History,
  samples: boolean,
  feedback: Feedback[],
  now: number,
  mode: "auto" | "baseline" | "hybrid" = "auto",
  tuning?: Tuning,
) {
  const terms =
    [...c.topics, ...interests, ...expand(c.topics), ...history.words]
      .join(" ")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? [];
  const rows = await db.query(
    `with eligible as not materialized (select * from posts where source=any($1) and (run is null)=$2 and not exists(select from removed where target=id)),
 pool as (
 (select id from eligible where $3<>'' order by embedding operator(unfeed_vectors.<->) feed_embedding(to_tsvector('english',$3)),id limit 48)
 union
 (select id from eligible where document @@ to_tsquery('simple',nullif($3,'')) order by ts_rank(document,to_tsquery('simple',nullif($3,''))) desc,published desc,id limit 160)
 union (select id from eligible where data->>'creator'=any($4) order by published desc,id limit 40)
 union select x.id from unnest($1::text[]) s cross join lateral (select id from eligible where source=s order by published desc,id limit 40) x)
 select data, (select to_regclass('post_semantics') is not null) as has_index from pool join posts using(id)`,
    [c.sources, samples, terms.slice(0, 120).join(" | "), history.authors],
  );
  const baseline = rows.rows.map((r) => r.data as Post);
  const plain = { posts: baseline, dense: undefined };
  if (samples || mode === "baseline") return plain;
  try {
    const available =
      process.env.UNFEED_VECTORS !== "off" &&
      existsSync(join(modelDir, "model_quantized.onnx")) &&
      (rows.rows[0]?.has_index ?? (await denseReady()));
    if (!available) {
      if (mode === "hybrid")
        throw Error("Run npm run model and npm run embed before benchmarking");
      return plain;
    }
    const pool = new Map(baseline.map((p) => [p.id, p]));
    const topics = new Map<string, Match>();
    // Keep the per-topic limit and original tie order. Transfer each matching
    // post once, in one database round trip even for an eight-topic feed.
    const termsToEmbed = c.strict ? [] : [...new Set(c.topics)].slice(0, 8);
    if (termsToEmbed.length) {
      const encoded: string[] = [];
      for (const topic of termsToEmbed)
        encoded.push(JSON.stringify(await queryVector(topic)));
      const { rows: hits } = await db.query(
        `with candidates as (
          select k.ord, h.post, h.distance
          from unnest($1::text[]) with ordinality k(v,ord)
          cross join lateral (
            select s.post, s.embedding operator(public.<=>) k.v::public.vector as distance
            from post_semantics s join posts p on p.id=s.post
            where s.model=$2 and p.source=any($3) and p.run is not null
              and not exists(select from removed where target=s.post)
            order by s.embedding operator(public.<=>) k.v::public.vector limit 48
          ) h
        ), best as (
          select distinct on (post) post, ord, distance from candidates
          where distance<=0.75 order by post, distance, ord
        )
        select p.data, (b.ord-1)::int idx, 1-b.distance similarity
        from best b join posts p on p.id=b.post order by b.ord,b.distance,b.post`,
        [encoded, modelId, c.sources],
      );
      for (const { data, idx, similarity } of hits) {
        pool.set(data.id, data);
        topics.set(data.id, { topic: termsToEmbed[idx], cosine: similarity });
      }
    }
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
    if (seeds.length) {
      const { rows: related } = await db.query(
        `select p.data from (
          select distinct neighbor.post from post_semantics seed
          cross join lateral (
            select s.post, s.embedding operator(public.<=>) seed.embedding as distance
            from post_semantics s
            where s.model=$1 and s.post<>seed.post
            order by s.embedding operator(public.<=>) seed.embedding limit 12
          ) neighbor
          where seed.post=any($2) and seed.model=$1 and neighbor.distance<=$4
        ) nearby join posts p on p.id=nearby.post
        where p.source=any($3) and p.run is not null and not exists(select from removed where target=p.id)
        order by p.id`,
        [modelId, seeds, c.sources, 1 - neighborFloor(tuning)],
      );
      for (const { data } of related) pool.set(data.id, data);
    }
    const vectors = await retained([...pool.keys(), ...events.keys()]);
    if (mode === "hybrid" && baseline.some((p) => !vectors.has(p.id)))
      throw Error("Incomplete index");
    if (!vectors.size) return plain;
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
    return { ...plain, degraded: true };
  }
}
