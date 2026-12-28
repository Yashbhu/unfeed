import { z } from "zod";
import { db } from "./db";
import { isAccountViewer } from "./person";
import { configuredLookups } from "./topic-feeds";
import type { Post } from "./content";
import { postImage, sources } from "./platforms";
import { allowedImage } from "./media";
import { verifiedReceipt } from "./provenance";
import { base, type Pref } from "./model";
import { emptyHistory } from "./feed-ranking";
import { rank } from "./rank";
import { excerpt } from "./excerpt";
import { lowSignal, postQuality } from "./post-quality";
import { languageFilter } from "./language";
import { subject, expand, topicEvidence } from "./topics";
import { knownTerms, mixPicks, mixTopic, keyOf, lane } from "./twins";
import type { TwinPost } from "./twin-feed";

export type PickPost = TwinPost & { image?: string; video: boolean };
type Row = { data: Post; mindcase: boolean };
const group = z.array(z.string().max(32)).min(3).max(8).refine(mixPicks);
export const deckRequest = z
  .object({ op: z.literal("twinDeck"), page: z.number().int().min(0).max(3) })
  .strict();
export const mixRequest = z
  .object({
    op: z.literal("twinMix"),
    picks: group,
    friend: group.optional(),
    diversity: z
      .union([z.literal(40), z.literal(68), z.literal(85), z.literal(96)])
      .optional(),
  })
  .strict();

// The deck uses the indexed recent window of each platform. Check visibility
// before returning anything. Sample rows have no completed provider receipt.
const visible = `p.id=p.data->>'id' and p.source=p.data->>'source' and p.data->>'url' like 'https://%'
 and ${verifiedReceipt}
 and not exists (select from removed where target=p.id)
 and not exists (select from reactions where person=$1 and post=p.id and kind='hidden')`;
async function settings(person: string) {
  const {
    rows: [prefs],
  } = await db.query<Pick<Pref, "muted" | "platforms" | "language" | "paused">>(
    "select preferences->'muted' muted,preferences->'platforms' platforms,preferences->>'language' language, preferences->'paused' paused from profiles where person=$1",
    [person],
  );
  const lang =
    prefs?.language && prefs.language !== "all"
      ? await languageFilter(prefs.language)
      : undefined;
  return {
    canSearch: isAccountViewer(person) && !prefs?.paused,
    accepts: (r: Row) => !lang || lang.matches(r.data),
    platforms: prefs?.platforms ?? [...sources],
    muted: prefs?.muted ?? [],
  };
}

const catalogue = knownTerms.map((topic) => ({
  topic,
  needle: subject(topic),
}));
// Give the player the same evidence the classifier sees. Repository names
// alone rarely tell a reader what a project does.
function headline(p: Post) {
  return excerpt(
    p.source === "GitHub" && p.body
      ? p.title + " — " + p.body
      : p.title || p.body,
  )
    .replace(/\s+/gu, " ")
    .trim()
    .slice(0, 240);
}
function eligiblePost(p: Post) {
  const text = p.title + " " + p.body;
  if (lowSignal(p.source, text) || /\b(?:nsfw|porn|gore|xxx)\b/i.test(text))
    return false;
  if (
    p.source === "GitHub" &&
    /\b(?:auto[\s_-]?(?:farm|lockpick)|free[\s_-]?(?:pets|robux)|(?:roblox|script)[\s_-]?executor|aimbot|keyless[\s_-]?(?:script|executor)|stealth[\s_-]?bot)\b/i.test(
      text,
    )
  )
    return false;
  const q = postQuality(p.title, p.body);
  return !(q.promo || q.spam || q.repetitive);
}

// Hashtags and actual communities can introduce interests outside the
// catalogue. Repetition alone is weak evidence ("before", dates, etc).
const packaging =
  /^(?:daily|shorts?|news|trending|viral|fyp|video|youtube|tiktok|twitter|reddit|official|highlights?|update|breaking|live|trailer|photos?|instagram|funny|explore|reels?|fy|foryou|forYouPage|subscribe|promo|sponsored|before|after)$/i;
export function postTopic(p: Post) {
  const shown = headline(p);
  const text = subject(shown);
  const known = catalogue.find((t) => text.includes(t.needle));
  if (known) return known.topic;
  const tags = Array.from(
    shown.matchAll(/(?:^|\s)#([\p{L}\p{N}_]{3,32})(?![\p{L}\p{N}_])/gu),
    (m) => m[1],
  );
  const community =
    p.source === "Reddit" ? p.community?.replace(/^r\//i, "") : "";
  return [...tags, community].find(
    (t) => t && mixTopic(t) && /\p{L}{3}/u.test(t) && !packaging.test(t),
  );
}
function present(row: Row, topic: string): PickPost {
  const p = row.data;
  const image =
    postImage(p) ?? p.media?.images.find((src) => allowedImage(p.source, src));
  return {
    source: p.source,
    url: p.url,
    author: p.author.slice(0, 80),
    title: headline(p),
    topic,
    mindcase: row.mindcase,
    video:
      p.source === "YouTube" ||
      p.media?.kind === "video" ||
      p.media?.kind === "reel",
    ...(image ? { image } : {}),
  };
}

export function pickDeck(rows: Row[], muted: string[]) {
  const mutedTerms = muted.map(subject).filter((t) => t.trim());
  const seen = new Set<string>();
  const candidates = rows
    .flatMap((row) => {
      const p = row.data;
      if (!eligiblePost(p)) return [];
      const content = subject(
        [p.title, p.body, p.community, p.author, p.creator].join(" "),
      );
      if (mutedTerms.some((t) => content.includes(t))) return [];
      const topic = postTopic(p);
      if (!topic) return [];
      const post = present(row, topic);
      const cleaned = post.title
        .replace(/https?:\/\/\S+|#[^ ]+|@[^ ]+/gu, "")
        .trim();
      if (
        cleaned.length < 12 ||
        !/\p{L}/u.test(cleaned) ||
        seen.has(keyOf(cleaned))
      )
        return [];
      seen.add(keyOf(cleaned));
      const weight =
        postQuality(p.title, p.body).quality +
        Number(!!post.image) * 0.65 +
        Number(!!lane(topic)) * 0.45 +
        Math.min(0.25, Math.log1p(Math.max(0, p.likes) + p.comments) / 38);
      return [{ post, weight }];
    })
    .sort(
      (a, b) => b.weight - a.weight || a.post.url.localeCompare(b.post.url),
    );
  const tags = new Set<string>(),
    creators = new Set<string>(),
    posts: PickPost[] = [];
  for (const { post } of candidates) {
    const tag = keyOf(post.topic);
    const creator = post.source + "|" + post.author;
    if (creators.has(creator) || tags.has(tag)) continue;
    tags.add(tag);
    creators.add(creator);
    posts.push(post);
    if (posts.length >= 64) break;
  }
  return posts;
}
// Larger recent window lets a player get a fresh choice on replay without
// loading additional pages or calling a provider.
const windowSize = 36;
export async function twinDeck(person: string, page: number) {
  const { platforms, muted, accepts } = await settings(person);
  const { rows } = await db.query<Row>(
    `
    select hit.* from unnest($2::text[]) as channels(platform)
    cross join lateral (
      select p.data, r.provider='mindcase' as mindcase
      from (select id,run,source,data,published from posts where source=channels.platform
        order by published desc,id limit $4 offset $3) p
      join runs r on r.id=p.run where ${visible}
    ) hit`,
    [person, platforms, page * windowSize, windowSize],
  );
  return {
    posts: pickDeck(rows.filter(accepts), muted),
    more: page < 3 && rows.length >= windowSize,
  };
}

// Read recent matches and a small extra window from completed Mindcase
// imports. A fast-moving source can otherwise displace every social post
// before ranking. Both windows use the same provenance and viewer checks.
const candidatesForInterest = `
      select p.data,r.provider='mindcase' as mindcase from posts p join runs r on r.id=p.run
      where p.source=any($2::text[]) and (p.document @@ plainto_tsquery('simple',terms.topic)
        or (terms.variant<>'' and p.document @@ plainto_tsquery('simple',terms.variant))) and ${visible}`;

export async function twinMix(
  person: string,
  picks: string[],
  friend: string[] = [],
  diversity = 85,
) {
  const { platforms, muted, accepts, canSearch } = await settings(person);
  const shared = new Set(friend.map(keyOf));
  const topics = Array.from(
    new Map(picks.concat(friend).map((t) => [keyOf(t), t])).values(),
  );
  const common = new Set(picks.map(keyOf).filter((key) => shared.has(key)));
  const { rows } = await db.query<Row>(
    `
    select hit.* from unnest($3::text[],$4::text[]) as terms(topic,variant)
    cross join lateral (
      (${candidatesForInterest} order by p.published desc,p.id limit 16)
      union all
      (${candidatesForInterest} and r.provider='mindcase'
        order by p.published desc,p.id limit 4)
    ) hit`,
    [person, platforms, topics, topics.map((t) => expand([t])[0] ?? "")],
  );
  const indexed = new Map(
    rows
      .filter((r) => accepts(r) && eligiblePost(r.data))
      .map((row) => [row.data.id, row]),
  );
  const ranked = rank(
    [...indexed.values()].map((r) => r.data),
    { ...base, topics, diversity },
    { interests: [], muted },
    emptyHistory(),
    Date.now(),
  );
  const posts: PickPost[] = [];
  for (const { post, matchedTopics, topicSpot } of ranked) {
    const candidates = [
      ...new Set([
        ...(topicSpot ? [topicSpot] : []),
        ...matchedTopics,
        ...topics,
      ]),
    ];
    const label = candidates.find((t) => topicEvidence(post, t));
    if (label) posts.push(present(indexed.get(post.id)!, label));
    if (posts.length === 24) break;
  }
  // Surface one mutual find first, then retain the ranker's topic and source diversity.
  const first = posts.findIndex((post) => common.has(keyOf(post.topic)));
  if (first > 0) posts.unshift(...posts.splice(first, 1));
  return {
    posts,
    platforms,
    topicProviders: canSearch ? configuredLookups() : null,
  };
}
