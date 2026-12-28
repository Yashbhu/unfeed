import { normalize, type Source, type Post } from "./content";
import { db } from "./db";
export interface ContentAdapter {
  provider: string;
  decode(source: Source, raw: unknown): Post;
}
export const mindcase: ContentAdapter = {
  provider: "mindcase",
  decode: normalize,
};
export function normalizedPosts(
  source: Source,
  rows: unknown[],
  adapter: ContentAdapter = mindcase,
) {
  const valid = new Map<string, Post>();
  for (const row of rows) {
    try {
      const p = adapter.decode(source, row);
      if (p.source !== source) continue;
      valid.set(p.id, p);
    } catch {
      continue;
    }
  }
  return valid;
}
export async function ingest(
  source: Source,
  rows: unknown[],
  run: string | null,
  adapter: ContentAdapter = mindcase,
) {
  const valid = normalizedPosts(source, rows, adapter);
  const result = await db.query(
    `insert into posts(id,source,published,data,run)
select item->>'id',$1,(item->>'date')::timestamptz,item,$2 from jsonb_array_elements($3::jsonb) item
where $2::uuid is null or exists(select from runs where id=$2 and source=$1 and provider=$4 and status='completed' and job is not null)
on conflict(id) do update set data=excluded.data,run=excluded.run,published=excluded.published,fetched=now()
where posts.run is null or excluded.run is not null`,
    [source, run, JSON.stringify([...valid.values()]), adapter.provider],
  );
  if (run && valid.size && !result.rowCount) throw Error("Unverified import");
  return result.rowCount ?? 0;
}
