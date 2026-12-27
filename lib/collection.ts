import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { normalize, type Post } from "./content";
import { paidSources, type PaidSource } from "./platforms";
import { db } from "./db";
import { lowSignal } from "./post-quality";

// A provider or publisher may supply a licensed public metadata snapshot
// without a search API. Pin the reviewed revision. No private query, auth
// header or user-controlled URL ever reaches the host.
const revision =
  /^https:\/\/raw\.githubusercontent\.com\/[\w-]+\/[\w.-]+\/[a-f0-9]{40}\/(?:[\w-]+\/)*[\w-]+\.json$/;
const bundle = z
  .array(
    z.object({
      source: z.enum(paidSources),
      public: z.literal(true),
      record: z.record(z.string(), z.unknown()),
    }),
  )
  .min(1)
  .max(250);
export function collectionItems(bytes: Buffer) {
  const rows = bundle.parse(
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
  );
  const groups = new Map<PaidSource, Map<string, Post>>();
  for (const { record, source } of rows) {
    // Reject the whole revision on a bad identity rather than blessing a
    // partial snapshot. Archives require evidence from their own APIs.
    const post = normalize(source, record);
    if (
      Date.parse(post.date) < Date.now() - 604800000 ||
      lowSignal(source, post.title + " " + post.body)
    )
      continue;
    const items = groups.get(source) ?? new Map<string, Post>();
    items.set(post.id, post);
    groups.set(source, items);
  }
  return groups;
}

export async function importCollection(url: string) {
  if (url.length > 512 || !revision.test(url) || new URL(url).href !== url)
    throw Error("Expected a pinned public collection");
  const hash = (input: Buffer | string) =>
    createHash("sha256").update(input).digest("hex");
  const key = "collection:" + hash(url);
  if (
    (
      await db.query(
        "select 1 from runs where provider='collection' and query=$1 and status='completed' limit 1",
        [url],
      )
    ).rowCount
  )
    return 0;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(7000),
    redirect: "error",
    cache: "no-store",
  });
  if (!res.ok || !res.body) throw Error("Collection unavailable");
  let size = 0;
  const chunks: Uint8Array[] = [];
  const reader = res.body.getReader();
  for (;;) {
    const { done, value: chunk } = await reader.read();
    if (done) break;
    size += chunk.length;
    if (size > 1048576) {
      await reader.cancel();
      throw Error("Oversized collection");
    }
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const proof = "snapshot:" + hash(bytes);
  const groups = collectionItems(bytes);
  if (!groups.size) throw Error("No current public records");
  const client = await db.connect();
  try {
    await client.query("begin");
    let total = 0;
    for (const [source, items] of groups) {
      const run = randomUUID();
      const claimed = await client.query(
        "insert into runs(id,slot,provider,query,source,reserved,charged,status,job) values ($1,$2,'collection',$3,$4,0,0,'completed',$5) on conflict(slot) do nothing",
        [run, key + ":" + source, url, source, proof],
      );
      if (!claimed.rowCount) continue;
      const write = await client.query(
        `insert into posts(id,source,published,data,run)
        select item->>'id',$1,(item->>'date')::timestamptz,item,$2
        from jsonb_array_elements($3::jsonb) item
        where not exists(select from removed where target=item->>'id')
        on conflict(id) do nothing`,
        [source, run, JSON.stringify([...items.values()])],
      );
      total += write.rowCount ?? 0;
    }
    await client.query("commit");
    return total;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
