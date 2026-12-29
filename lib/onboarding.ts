import { z } from "zod";
import { sources, type Source } from "./platforms";
import type { Entry } from "./discovery";
import { subject, expand, tokens } from "./topics";
import { addTopics, initialMix, type Mix } from "./tour";
import type { Pref } from "./model";

// A visit to the front page must never silently replace someone's For you
// choices. A mixer recipe belongs in the editor, separate from personal tuning.
export function firstAction(
  mix: Mix,
  prefs: Pick<Pref, "interests" | "paused">,
) {
  const changed =
    mix.freshness !== initialMix.freshness ||
    mix.quality !== initialMix.quality ||
    mix.variety !== initialMix.variety;
  if (changed || (prefs.paused && mix.topics.length))
    return { kind: "editor", label: "Preview feed" } as const;
  const added = addTopics(prefs.interests, mix.topics.join(","));
  if (
    !mix.topics.length ||
    (added.topics && added.topics.length === prefs.interests.length)
  )
    return { kind: "browse", label: "Show my feed" } as const;
  if (!added.topics) return { kind: "editor", label: "Preview feed" } as const;
  return {
    kind: "save",
    label: prefs.interests.length ? "Add to feed" : "Generate feed",
    interests: [...added.topics],
  } as const;
}

export const setupDraft = z.object({
  // A saved second step from the original wizard opens the optional filters.
  step: z.union([z.literal(0), z.literal(1)]),
  extra: z.string().max(410),
  muted: z.string().max(640),
  interests: z.array(z.string().min(1).max(50)).max(12),
  platforms: z.array(z.enum(sources)).max(sources.length),
  offset: z.number().int().nonnegative().default(0),
});

export function topicChoices(
  ideas: string[],
  selected: string[],
  offset: number,
  pageSize = 8,
) {
  const start = offset % (ideas.length || 1);
  const page = ideas
    .slice(start)
    .concat(ideas.slice(0, start))
    .slice(0, Math.min(8, pageSize));
  // Reserve a slot for every pick, including typed topics and earlier pages.
  // Tapping a suggestion in the current set keeps it in place.
  const picked = new Set(selected.map((t) => t.toLowerCase()));
  let free = Math.max(0, 8 - picked.size);
  const visible = new Set(page.map((t) => t.toLowerCase()));
  const keep = page.filter((t) => {
    if (picked.has(t.toLowerCase())) return true;
    if (free === 0) return false;
    free--;
    return true;
  });
  return keep.concat(selected.filter((t) => !visible.has(t.toLowerCase())));
}

export function setupValues(selected: string[], extra: string, muted: string) {
  const added = addTopics(selected, extra);
  const blocked = new Map<string, string>();
  for (const term of muted
    .split(/[,，]/)
    .map((v) => v.trim())
    .filter(Boolean))
    blocked.set(term.toLowerCase(), term);
  const mutes = [...blocked.values()];
  return {
    interests: added.topics ? [...added.topics] : selected,
    topicIssue: added.error,
    mutes,
    muteIssue:
      mutes.length > 12 || mutes.some((t) => t.length > 50)
        ? "Use up to 12 mutes, each 50 characters or fewer."
        : undefined,
  };
}

// One illustrative link from the verified public directory, never a prediction
// about rank. Keep matching local even while the reader is typing.
export function libraryExample(
  entries: Entry[],
  interests: string[],
  platforms: Source[],
  mutes: string[],
) {
  if (!interests.length || !platforms.length) return;
  const phrase = (text: string) => tokens(text).join(" ");
  const muted = mutes.map(phrase).filter(Boolean);
  const wanted = [...interests].reverse().map(phrase).filter(Boolean);
  const rows = entries.flatMap((post) => {
    if (
      !platforms.includes(post.source) ||
      !post.excerpt?.trim() ||
      !post.url.startsWith("https://")
    )
      return [];
    const text = subject([post.community, post.excerpt].join(" "));
    const doc = text + phrase([post.author, post.creator].join(" ")) + " ";
    return muted.some((m) => doc.includes(" " + m + " "))
      ? []
      : [{ text, post }];
  });
  for (const key of [...wanted, ...expand(wanted)]) {
    // A standalone post makes more sense than a reply without its thread.
    const matches = rows.filter((r) => r.text.includes(" " + key + " "));
    const hit =
      matches.find(
        ({ post }) => !/^\s*(?:@|https?:\/\/|RT @)/i.test(post.excerpt),
      ) ?? matches[0];
    if (hit) return hit.post;
  }
}
