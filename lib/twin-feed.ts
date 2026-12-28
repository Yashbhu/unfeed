import type { Post } from "./content";
import { db } from "./db";
import { excerpt } from "./excerpt";
import { emptyHistory } from "./feed-ranking";
import { base, type Pref } from "./model";
import { verifiedReceipt } from "./provenance";
import { rank } from "./rank";
import { keyOf } from "./twins";

type Candidate = { data: Post; mindcase: boolean };
export type TwinPost = Pick<Post, "url" | "source" | "author"> & {
  title: string;
  topic: string;
  mindcase: boolean;
};

export function rankTwinPosts(
  rows: Candidate[],
  topics: string[],
  muted: string[],
  common: Set<string>,
): TwinPost[] {
  const receipts = new Map(rows.map((r) => [r.data.id, r]));
  const prefs = { interests: [], muted };
  const ranked = rank(
    [...receipts.values()].map((r) => r.data),
    { ...base, topics, strict: true },
    prefs,
    emptyHistory(),
    Date.now(),
    "relevance",
  );
  // Prioritize a common interest, then a verified Mindcase match. Preserve
  // Unfeed's ranking and source diversity within each group.
  const priority = (r: (typeof ranked)[number]) =>
    Number(r.hits.some((t) => common.has(keyOf(t)))) * 2 +
    Number(receipts.get(r.post.id)?.mindcase);
  return ranked
    .sort((a, b) => priority(b) - priority(a))
    .slice(0, 3)
    .map(({ post, hits }) => ({
      url: post.url,
      source: post.source,
      author: post.author,
      title: excerpt(post.title || post.body).slice(0, 160),
      topic: hits.find((t) => common.has(keyOf(t))) ?? hits[0],
      mindcase: receipts.get(post.id)!.mindcase,
    }));
}

// One bounded library lookup. No upstream search, paid run or profile write.
// The worker already validated and normalized the provider's rows at ingestion.
export async function twinFeed(
  person: string,
  picks: string[],
  friend: string[] = [],
) {
  const chosen = new Set(picks.map(keyOf));
  const common = new Set(friend.map(keyOf).filter((t) => chosen.has(t)));
  const topics = [...picks, ...friend.filter((t) => !chosen.has(keyOf(t)))];
  const {
    rows: [prefs],
  } = await db.query<Pick<Pref, "muted" | "platforms">>(
    "select preferences->'muted' muted,preferences->'platforms' platforms from profiles where person=$1",
    [person],
  );
  const { rows } = await db.query<Candidate>(
    `
    select hit.* from unnest($1::text[]) as terms(topic)
    cross join lateral (
      select p.data,r.provider='mindcase' as mindcase
      from posts p join runs r on r.id=p.run
      where p.document @@ plainto_tsquery('simple',terms.topic)
      and ($2::text[] is null or p.source=any($2))
      and ${verifiedReceipt}
      and not exists(select from removed where target=p.id)
      and not exists(select from reactions where person=$3 and post=p.id and kind='hidden')
      order by mindcase desc, p.published desc,p.id limit 12
    ) hit`,
    [topics, prefs?.platforms ?? null, person],
  );
  return { posts: rankTwinPosts(rows, topics, prefs?.muted ?? [], common) };
}
