import type { Post } from "./content";
import { db } from "./db";

// Only choose from validated upstream records. Keep database caps in place.
export async function unseen(items: Post[], count: number) {
  if (!items.length) return [];
  const candidates = new Map(items.map((p) => [p.id, p]));
  const { rows } = await db.query<{ id: string }>(
    "select id from posts where id=any($1::text[]) union all select target as id from removed where target=any($1::text[])",
    [[...candidates.keys()]],
  );
  for (const row of rows) candidates.delete(row.id);
  return [...candidates.values()].slice(0, count);
}
