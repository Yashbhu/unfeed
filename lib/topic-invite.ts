import { addTopics } from "./tour";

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
