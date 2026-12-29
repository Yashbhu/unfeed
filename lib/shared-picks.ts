import { z } from "zod";
import { db } from "./db";
import type { Post } from "./content";
import { verifiedReceipt } from "./provenance";
import { sources } from "./platforms";
import { excerpt } from "./excerpt";
import { postTopic } from "./twin-library";
import { suggestible, safeKeyword, topicEvidence, expand } from "./topics";

export const pickIds = z
  .array(
    z
      .string()
      .max(300)
      .regex(/^[^:\x00-\x1f]+:[^\x00-\x1f]+$/),
  )
  .min(1)
  .max(5)
  .refine(
    (ids) =>
      new Set(ids).size === ids.length &&
      ids.every((id) => sources.some((src) => id.startsWith(src + ":"))),
  );

// The public card and its social preview resolve the same ordered subset.
// No remote fetch, free-form URLs, sample rows or private feed data.
export async function sharedPicks(input: unknown) {
  const parsed = pickIds.safeParse(input);
  if (!parsed.success) return [];
  const { rows } = await db.query<{ data: Post }>(
    `
   select p.data from posts p join runs r on r.id=p.run
   where p.id=any($1::text[]) and p.id=p.data->>'id' and p.source=p.data->>'source'
     and p.data->>'url' like 'https://%' and ${verifiedReceipt}
     and not exists(select from removed where target=p.id)
   order by array_position($1::text[],p.id) limit 5`,
    [parsed.data],
  );
  return rows.map(({ data: p }) => {
    const topic = postTopic(p);
    return {
      id: p.id,
      source: p.source,
      author: p.community || p.author,
      headline:
        excerpt(p.title || p.body)
          .replace(/\s+/g, " ")
          .slice(0, 220) || p.author,
      url: p.url,
      topic:
        topic && suggestible(topic) && safeKeyword(topic) ? topic : undefined,
    };
  });
}
export type SharedPick = Awaited<ReturnType<typeof sharedPicks>>[number];

// Count distinct supporting posts, never occurrences within one caption.
// A collection can have several recurring interests or no dominant theme.
export function sharedSubjects(
  picks: Pick<SharedPick, "headline" | "topic">[],
) {
  const candidates: string[] = [];
  for (const { topic } of picks) {
    if (!topic) continue;
    const variants = [topic, ...expand([topic])].map((x) => x.toLowerCase());
    if (!candidates.some((t) => variants.includes(t.toLowerCase())))
      candidates.push(topic);
  }
  const ranked = candidates
    .map((topic) => ({
      topic,
      count: picks.filter(
        (p) =>
          p.topic?.toLowerCase() === topic.toLowerCase() ||
          topicEvidence({ title: p.headline, body: "", community: "" }, topic),
      ).length,
    }))
    .sort((a, b) => b.count - a.count);
  const recurring = ranked.filter((x) => x.count >= 2);
  return (recurring.length ? recurring : ranked).map((x) => x.topic);
}
