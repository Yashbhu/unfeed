import { createHash } from "node:crypto";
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

// A local burst awaits the same result. Across instances the database issues
// one ticket to either a reader or the scheduled backup, never both.
let pending: ReturnType<typeof importStories> | undefined;
export function directStories() {
  return (pending ??= importStories().finally(() => {
    pending = undefined;
  }));
}

async function importStories() {
  const {
    rows: [{ ticket }],
  } = await db.query<{ ticket: string | null }>(
    "select unfeed_claim_hn() ticket",
  );
  if (!ticket) return { state: "reused", requested: 0, inserted: 0 };
  const finish = async (proof: string | null, posts: Post[]) => {
    const result = await db.query<{ added: number }>(
      "select unfeed_finish_hn($1,$2,$3) added",
      [ticket, proof, JSON.stringify(posts)],
    );
    return result.rows[0].added;
  };
  try {
    const stop = AbortSignal.timeout(3000);
    const ids = [
      ...new Set(
        z
          .array(id)
          .min(1)
          .max(500)
          .parse(await get("topstories", stop)),
      ),
    ].slice(0, 20);
    const proof =
      "topstories:" +
      createHash("sha256").update(JSON.stringify(ids)).digest("hex");
    const candidates = await db.query<{ n: string }>(
      `select q.n from unnest($1::bigint[]) with ordinality q(n,pos)
       where not exists(select from posts where id='Hacker News:'||q.n)
         and not exists(select from removed where target='Hacker News:'||q.n)
       order by pos limit 2`,
      [ids],
    );
    const items = await Promise.allSettled(
      candidates.rows.map(async ({ n }) =>
        story(Number(n), await get("item/" + n, stop)),
      ),
    );
    const posts = items.flatMap((i) =>
      i.status === "fulfilled" && i.value ? [i.value] : [],
    );
    if (!posts.length && items.some((i) => i.status === "rejected"))
      throw Error("Story detail unavailable");
    return {
      state: "completed",
      requested: items.length,
      inserted: await finish(proof, posts),
    };
  } catch (e) {
    await finish(null, []).catch(() => {});
    throw e;
  }
}
