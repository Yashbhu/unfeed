import { createHash } from "node:crypto";
import { computeRanking, defaultHome } from "./feed-ranking";
import { modelId } from "./encoder";
import type { Algo, Pref } from "./model";

export const rankingWindow = 15 * 60_000;
type Ranking = Awaited<ReturnType<typeof computeRanking>>["result"];
type RecordEntry = { result: Ranking; expires: number; bytes: number };

// Bounded per warm server process. Never store a shell, viewer, feedback,
// draft, session cookie or response. PostgreSQL authorizes each read first.
const ready = new Map<string, RecordEntry>();
const inFlight = new Map<string, Promise<Ranking>>();
const maxBytes = 6 * 1024 * 1024;
let bytes = 0;

function forget(key: string) {
  const entry = ready.get(key);
  if (entry) bytes -= entry.bytes;
  ready.delete(key);
}

export function neutralReader(p: Pref) {
  return (
    (p.homeHours === undefined || p.homeHours === defaultHome.windowHours) &&
    !p.qualityOnly &&
    !p.interests.length &&
    !p.muted.length &&
    !p.platforms &&
    !p.tuning &&
    !p.paused &&
    (!p.language || p.language === "all")
  );
}

type Recipe = Pick<Algo, "public" | "config" | "revision" | "id">;
export function publicRanks(
  corpus: string,
  now: number,
  recipe?: Recipe,
  warm = false,
  hasIndex?: boolean,
): Promise<Ranking> | undefined {
  const config = recipe?.config ?? defaultHome;
  if (
    process.env.UNFEED_RANK_CACHE === "off" ||
    !corpus ||
    (recipe && !recipe.public) ||
    (recipe && config.windowHours)
  )
    return;
  const bucket = Math.floor(now / rankingWindow);
  const key = createHash("sha256")
    .update(
      JSON.stringify([
        corpus,
        modelId,
        hasIndex,
        process.env.UNFEED_VECTORS !== "off",
        bucket,
        recipe?.id,
        recipe?.revision,
        config,
      ]),
    )
    .digest("hex");
  const hit = ready.get(key);
  if (hit && hit.expires > now) {
    if (warm) return;
    ready.delete(key);
    ready.set(key, hit);
    return Promise.resolve(structuredClone(hit.result));
  }
  if (hit) forget(key);
  const pending = inFlight.get(key);
  if (pending)
    return warm ? undefined : pending.then((value) => structuredClone(value));
  // Busy instances prioritize actual reads. Never queue speculative work.
  if (inFlight.size >= (warm ? 1 : 8)) return;
  const job = computeRanking(config, now, false, undefined, hasIndex)
    .then(({ result, degraded }) => {
      if (!degraded) {
        const size = Buffer.byteLength(JSON.stringify(result));
        if (size <= maxBytes / 4) {
          while (ready.size >= 32 || bytes + size > maxBytes)
            forget(ready.keys().next().value!);
          ready.set(key, {
            result,
            bytes: size,
            expires: (bucket + 1) * rankingWindow,
          });
          bytes += size;
        }
      }
      return result;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, job);
  return warm ? job : job.then((value) => structuredClone(value));
}
