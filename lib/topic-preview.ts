import type { Entry } from "./discovery";
import { inviteExamples } from "./topic-invite";
import { libraryExample } from "./onboarding";
import { postImage, type Source } from "./platforms";
import { allowedImage } from "./media";
import { lowSignal, postQuality } from "./post-quality";

const hasImage = (p: Entry) =>
  !!postImage(p) || allowedImage(p.source, p.thumbnail);

export type TopicPreview = { topic: string; posts: Entry[] };

// The directory already includes receipt-checked posts. Build a few tabs
// locally and never issue a request, save an interest or begin a build here.
export function topicPreviews(
  entries: Entry[],
  terms: string[],
  sources: Source[],
  muted: string[],
) {
  const groups: TopicPreview[] = [];
  const used = new Set<string>();
  const docs = entries.map((post) => ({
    post,
    text: post.excerpt.normalize("NFKC").toLowerCase(),
  }));
  for (const topic of terms.slice(0, 12)) {
    const needle = topic.normalize("NFKC").toLowerCase();
    const candidates = docs.flatMap(({ post, text }) => {
      if (
        used.has(post.url) ||
        !text.includes(needle) ||
        lowSignal(post.source, post.excerpt)
      )
        return [];
      const { spam, promo } = postQuality("", post.excerpt);
      return spam || promo ? [] : [post];
    });
    const matches = inviteExamples(candidates, [topic], sources, muted);
    if (!matches.length) {
      const hit = libraryExample(candidates, [topic], sources, muted);
      if (hit) matches.push(hit);
    }
    const posts = matches
      .sort((a, b) => Number(hasImage(b)) - Number(hasImage(a)))
      .slice(0, 2);
    if (!posts.length) continue;
    groups.push({ topic, posts });
    posts.forEach((p) => used.add(p.url));
    if (groups.length === 9) break;
  }
  // Lead with a visibly relevant cross-source pair. Keep the daily
  // topic order for the remaining tabs instead of favoring video sites.
  groups.sort((a, b) => b.posts.length - a.posts.length);
  const lead = groups.findIndex(
    ({ topic, posts }) =>
      posts.length === 2 &&
      posts.some(
        (p) =>
          hasImage(p) &&
          p.excerpt.slice(0, 48).toLowerCase().includes(topic.toLowerCase()),
      ),
  );
  if (lead > 0) groups.unshift(...groups.splice(lead, 1));
  return groups;
}
