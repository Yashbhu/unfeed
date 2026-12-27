import { z } from "zod";
import { sources, type Source } from "./platforms";
import { searchIndex } from "./index-search";
import { safeKeyword } from "./topics";
import { warmLibrary } from "./topic-search";
import { configuredLookups } from "./topic-feeds";
import { db } from "./db";
import { verifiedReceipt } from "./provenance";
import type { Post } from "./content";

const input = z
  .object({
    topic: z.string().max(80).transform(safeKeyword).pipe(z.string()),
    sources: z.array(z.enum(sources)).min(1).max(sources.length).optional(),
    limit: z.number().int().min(1).max(100).default(25),
    refresh: z.boolean().default(false),
  })
  .strict();

// Server-side operator API. Reader actions remain on fillTopics, where only
// the member's committed, opted-in selection can be retrieved.
export async function retrievePublic(request: z.input<typeof input>) {
  const opts = input.parse(request);
  const selected: Source[] = [...new Set(opts.sources ?? sources)];
  const direct: readonly Source[] = configuredLookups();
  const coverage = selected.map((source) => ({
    source,
    mode: direct.includes(source)
      ? "topic"
      : source === "YouTube"
        ? "channels"
        : "index",
  }));
  const cached = await searchIndex(opts.topic, selected);
  // A full set of relevant recent hits per selected provider avoids even a
  // ticket claim. For a gap, SQL rechecks the requested source under lock.
  const due = coverage
    .filter(
      (c) =>
        c.mode !== "index" &&
        cached.filter(
          (p) =>
            p.source === c.source &&
            p.date &&
            Date.parse(p.date) > Date.now() - 86400000,
        ).length < opts.limit,
    )
    .map((c) => c.source);
  const checks =
    opts.refresh && due.length ? await warmLibrary([opts.topic], due, 1) : [];
  const hits = checks.length ? await searchIndex(opts.topic, selected) : cached;
  const ids = hits.slice(0, opts.limit).map((p) => p.id);
  const results = ids.length
    ? (
        await db.query<{ post: Post; provider: string; fetched: Date }>(
          `select p.data as post,r.provider,p.fetched from posts p join runs r on r.id=p.run
 where p.id=any($1::text[]) and ${verifiedReceipt} and not exists(select from removed where target=p.id)
 order by array_position($1::text[],p.id)`,
          [ids],
        )
      ).rows
    : [];
  return { topic: opts.topic, coverage, checks, results };
}
