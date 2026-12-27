import { db } from "./db";
import { discover } from "./discovery";
import { searchIndex } from "./index-search";
import type { Pref } from "./model";
import type { Source } from "./platforms";
import { configuredLookups } from "./topic-feeds";
import { fillTopics } from "./topic-search";
import { safeKeyword } from "./topics";

// Only the signed-in submit action reaches here. Typing, previews and public
// feed reads must never submit a term to a provider or enqueue paid work.
export async function findPosts(
  person: string,
  term: string,
  requested: Source[],
) {
  const word = safeKeyword(term);
  const {
    rows: [profile],
  } = await db.query<{ preferences: Pref }>(
    "select preferences from profiles where person=$1",
    [person],
  );
  const prefs = profile?.preferences;
  if (!word || prefs?.paused || prefs?.topicSearch === false)
    return { state: "disabled", entries: [] };

  const connected = new Set<Source>([...configuredLookups(), "YouTube"]);
  const selected = [...new Set(requested)].filter(
    (s) => !prefs?.platforms || prefs.platforms.includes(s),
  );
  const sources = selected.filter((s) => connected.has(s));
  if (!sources.length) return { state: "unsupported", entries: [] };

  // A second tab or another reader may have filled the gap during sign-in.
  // Apply the very same post matcher as Discover, not the feed-name matches.
  const matches = async () =>
    discover([], await searchIndex(word, selected), word).Posts;
  const cached = await matches();
  if (cached.length) return { state: "cached", entries: cached };
  const report = await fillTopics(person, "once:" + word, sources);
  const entries = await matches();
  const state = entries.length
    ? "found"
    : report.failed.length
      ? "incomplete"
      : report.checked.length
        ? "empty"
        : "skipped";
  return { state, entries, checked: report.checked, failed: report.failed };
}
