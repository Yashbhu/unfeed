import { addTopics, containsLabel } from "./tour";
import type { Entry } from "./discovery";
import { libraryExample } from "./onboarding";
import { lowSignal, postQuality } from "./post-quality";
import { withoutTags } from "./topics";

// Share only the terms the reader can see. Keep them in the fragment so an
// opening request doesn't put them in server logs or a social preview.
export function topicInvite(topics: string[]) {
  const result = addTopics([], topics.join(","));
  if (!result.topics?.length || result.topics.length !== topics.length) return;
  return (
    "/?view=Discover#topics=" + encodeURIComponent(result.topics.join(", "))
  );
}
export function invitedTopics(hash: string) {
  if (!hash.startsWith("#topics=") || hash.length > 5400) return;
  try {
    const text = decodeURIComponent(hash.slice(8));
    if (/[\p{Cc}\p{Cf}]/u.test(text)) return;
    return addTopics([], text).topics?.join(", ") || undefined;
  } catch {
    return;
  }
}

// A short preview should make its match clear before the excerpt cuts off.
// Keep the directory’s permissions, source filter and mute rules in one place.
export function inviteExamples(
  entries: Entry[],
  topics: string[],
  platforms: Entry["source"][],
  mutes: string[],
) {
  const normalize = (s: string) =>
    s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  const terms = topics.map(normalize).filter(Boolean);
  const candidates = entries
    .flatMap((post) => {
      const lead = normalize(
        withoutTags(post.excerpt.slice(0, 96)).replace(
          /https?:\/\/\S+|@\S+/gu,
          " ",
        ),
      );
      const matches = terms.filter((t) => containsLabel(lead, t));
      if (!matches.length || lowSignal(post.source, post.excerpt)) return [];
      const { promo, spam, quality } = postQuality("", post.excerpt);
      return promo || spam ? [] : [{ post, matches, quality }];
    })
    .sort((a, b) => b.quality - a.quality);
  const picks: Entry[] = [];
  const remaining = new Set(terms);
  for (let i = 0; i < 3; i++) {
    const eligible = candidates.filter(
      ({ post }) =>
        !picks.some((p) => p.source === post.source || p.url === post.url),
    );
    const fresh = eligible.filter((c) =>
      c.matches.some((t) => remaining.has(t)),
    );
    const pick = (pool: typeof eligible) =>
      libraryExample(
        pool.map((c) => c.post),
        topics,
        platforms,
        mutes,
      );
    const found =
      pick(fresh) ??
      (fresh.length !== eligible.length ? pick(eligible) : undefined);
    if (!found) break;
    picks.push(found);
    for (const t of eligible.find((c) => c.post === found)!.matches)
      remaining.delete(t);
  }
  return picks;
}
