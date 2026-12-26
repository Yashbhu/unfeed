import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { normalize, type Post } from "./content";
import { db } from "./db";

const source = "Hacker News";
const root = "https://hacker-news.firebaseio.com/v0/";
const id = z.number().int().positive().safe();
const schema = z.object({
  id,
  type: z.literal("story"),
  by: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(300),
  time: id,
  dead: z.literal(false).optional(),
  deleted: z.literal(false).optional(),
  score: z.number().int().nonnegative(),
  descendants: z.number().int().nonnegative().optional(),
});

export function story(expected: number, input: unknown): Post | undefined {
  const parsed = schema.safeParse(input);
  if (!parsed.success || parsed.data.id !== expected) return;
  const s = parsed.data;
  if (
    s.time * 1000 > Date.now() + 300000 ||
    s.time * 1000 < Date.now() - 7 * 86400000
  )
    return;
  // Source identity is the discussion. Never fetch linked sites or store story HTML.
  try {
    return normalize(source, {
      hnId: String(expected),
      hnUrl: "https://news.ycombinator.com/item?id=" + expected,
      author: s.by,
      title: s.title,
      posted: new Date(s.time * 1000).toISOString(),
      points: s.score,
      commentCount: s.descendants ?? 0,
    });
  } catch {
    return;
  }
}

async function get(path: string, stop: AbortSignal): Promise<unknown> {
  const r = await fetch(root + path + ".json", {
    signal: AbortSignal.any([stop, AbortSignal.timeout(6000)]),
    redirect: "error",
    headers: { Accept: "application/json" },
  });
  if (!r.ok || !r.body) throw Error("Hacker News HTTP " + r.status);
  const reader = r.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    if ((size += part.value.length) > 65536) {
      await reader.cancel();
      throw Error("Hacker News response too large");
    }
    chunks.push(part.value);
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}

// One reservation per six-hour DB clock slot, even across machines and retries.
// A failed worker never blocks a future slot or spends a Mindcase reservation.
export async function directStories() {
  const run = randomUUID();
  const claim = await db.query(
    `insert into runs(id,slot,source,query,reserved,status,provider)
    values($1,'hn:top:'||floor(extract(epoch from now())/21600),$2,'topstories',0,'pending','hn-firebase')
    on conflict(slot) do nothing returning id`,
    [run, source],
  );
  if (!claim.rowCount) return { state: "reused", requested: 0, inserted: 0 };
  try {
    const stop = AbortSignal.timeout(25000);
    const ids = [
      ...new Set(
        z
          .array(id)
          .min(1)
          .max(500)
          .parse(await get("topstories", stop)),
      ),
    ].slice(0, 60);
    const receipt =
      "topstories:" +
      createHash("sha256").update(JSON.stringify(ids)).digest("hex");
    const candidates = await db.query<{ n: string }>(
      `select q.n from unnest($1::bigint[]) with ordinality q(n,pos)
      where not exists(select from posts where id='Hacker News:'||q.n and run is not null)
        and not exists(select from removed where target='Hacker News:'||q.n)
      order by pos limit 5`,
      [ids],
    );
    const posts: Post[] = [];
    for (const { n } of candidates.rows) {
      const p = story(Number(n), await get("item/" + n, stop));
      if (p) posts.push(p);
    }
    const result = await db.query(
      `with receipt as (
      update runs set job=$1,status='completed',charged=0
      where id=$2 and provider='hn-firebase' and source=$3 and status='pending' returning id
    )
    insert into posts(id,source,published,data,run)
    select item->>'id',$3,(item->>'date')::timestamptz,item,receipt.id
    from jsonb_array_elements($4::jsonb) item cross join receipt
    where not exists(select from removed where target=item->>'id')
    on conflict(id) do update set data=excluded.data,run=excluded.run,published=excluded.published,fetched=now()
    where posts.run is null`,
      [receipt, run, source, JSON.stringify(posts)],
    );
    return {
      state: "completed",
      requested: candidates.rows.length,
      inserted: result.rowCount ?? 0,
    };
  } catch (e) {
    await db.query(
      "update runs set status='failed' where id=$1 and status='pending'",
      [run],
    );
    throw e;
  }
}
