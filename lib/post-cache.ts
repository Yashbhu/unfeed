import { createHash } from "node:crypto";
import type { Post } from "./content";
import { db } from "./db";
import { verifiedReceipt } from "./provenance";

// SQL authorizes membership on every read, including cache hits. Only the
// immutable public payload is shared, never a reader, query, score or ordering.
type Row = { id: string; data: Post | null; fingerprint?: string | null };
export type Cache = {
  read(keys: string[]): Promise<(string | null)[]>;
  store(pairs: [string, string][]): Promise<void>;
};

let downUntil = 0;
export function postCache(): Cache | undefined {
  const {
    KV_REST_API_URL,
    KV_REST_API_TOKEN,
    UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN,
  } = process.env;
  const base = UPSTASH_REDIS_REST_URL || KV_REST_API_URL;
  const token = UPSTASH_REDIS_REST_TOKEN || KV_REST_API_TOKEN;
  if (
    !base ||
    !token ||
    Date.now() < downUntil ||
    !/^https:\/\/[a-z0-9.-]+\.upstash\.io\/?$/i.test(base)
  )
    return;
  async function send(path: string, commands: unknown) {
    try {
      const reply = await fetch(new URL(path, base), {
        method: "POST",
        redirect: "error",
        cache: "no-store",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + token,
        },
        body: JSON.stringify(commands),
        signal: AbortSignal.timeout(450),
      });
      if (!reply.ok || Number(reply.headers.get("content-length")) > 4_000_000)
        throw Error("Redis unavailable");
      return await reply.json();
    } catch {
      downUntil = Date.now() + 30000;
      throw Error("Cache unavailable");
    }
  }
  return {
    async read(keys) {
      const { result } = await send("/", ["MGET", ...keys]);
      if (!Array.isArray(result) || result.length !== keys.length)
        throw Error("Cache miss");
      return result;
    },
    async store(pairs) {
      await send(
        "/pipeline",
        pairs.map(([key, data]) => ["SET", key, data, "EX", 900, "NX"]),
      );
    },
  };
}
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const digestSQL =
  "encode(sha256(convert_to(p.data::text,'UTF8')),'hex')";

// Missing and corrupt entries fall through to a single bounded SQL query.
// Every response must match the exact bytes PostgreSQL selected. An edit
// changes the key, and a takedown removes the row from the next candidate set.
export async function hydratePosts(rows: Row[], cache: Cache) {
  const pending = rows.filter((r) => r.fingerprint && !r.data);
  const key = (r: Row) => "unfeed:post:1:" + r.fingerprint;
  for (let offset = 0; offset < pending.length; offset += 160) {
    const batch = pending.slice(offset, offset + 160);
    try {
      const result = await cache.read(batch.map(key));
      batch.forEach((r, i) => {
        const raw = result[i];
        if (typeof raw === "string" && hash(raw) === r.fingerprint) {
          const p = JSON.parse(raw);
          if (p.id === r.id) r.data = p;
        }
      });
    } catch {
      break;
    }
  }
  const missing = pending.filter((r) => !r.data);
  if (!missing.length) return;
  const { rows: found } = await db.query<{ id: string; raw: string }>(
    `select p.id,p.data::text raw from posts p join runs r on r.id=p.run
   where p.id=any($1::text[]) and not exists(select from removed where target=p.id)
   and ${verifiedReceipt}`,
    [missing.map((r) => r.id)],
  );
  const bodies = new Map(found.map((r) => [r.id, r.raw]));
  const writes: [string, string][] = [];
  for (const r of missing) {
    const raw = bodies.get(r.id);
    if (!raw || hash(raw) !== r.fingerprint) continue;
    r.data = JSON.parse(raw);
    if (writes.length < 80 && Buffer.byteLength(raw) <= 16000)
      writes.push([key(r), raw]);
  }
  if (writes.length) await cache.store(writes).catch(() => {});
}
