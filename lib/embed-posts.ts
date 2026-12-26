import { db } from "./db";
import { encode, modelId, postText } from "./encoder";
import type { Post } from "./content";
export async function indexMissing() {
  const rows = await db.query<{ data: Post }>(
    `select p.data from posts p join runs r on p.run=r.id
 left join post_semantics s on s.post=p.id and s.model=$1
 where r.provider='mindcase' and r.status='completed' and r.job is not null and s.post is null and not exists(select from removed where target=p.id)
 order by p.published desc,p.id limit 500`,
    [modelId],
  );
  let count = 0;
  for (const { data } of rows.rows) {
    const text = postText(data);
    if (!text) continue;
    const v = await encode(text);
    // Serialize with edits and recheck provenance before writing a cached vector.
    const r = await db.query(
      `insert into post_semantics(post,model,embedding)
 select p.id,$2,$3::public.vector from posts p join runs r on p.run=r.id where p.id=$1 and p.data=$4 and r.provider='mindcase' and r.status='completed' and r.job is not null and not exists(select from removed where target=p.id) for share of p
 on conflict(post) do update set model=excluded.model,embedding=excluded.embedding where post_semantics.model<>excluded.model`,
      [data.id, modelId, JSON.stringify(v), data],
    );
    count += r.rowCount ?? 0;
  }
  return count;
}
