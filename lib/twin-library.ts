import { z } from "zod";
import { db } from "./db";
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
import { topicGroups, subject, expand, topicEvidence } from "./topics";
import { knownTerms, mixPicks, mixTopic, keyOf, lane } from "./twins";
import type { TwinPost } from "./twin-feed";

export type PickPost = TwinPost & { image?: string; video: boolean };
type Row = { data: Post; mindcase: boolean };
const group = z.array(z.string().max(32)).min(3).max(8).refine(mixPicks);
export const deckRequest = z
  .object({ op: z.literal("twinDeck"), page: z.number().int().min(0).max(3) })
  .strict();
export const mixRequest = z
  .object({ op: z.literal("twinMix"), picks: group, friend: group.optional() })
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
  } = await db.query<Pick<Pref, "muted" | "platforms" | "language">>(
    "select preferences->'muted' muted,preferences->'platforms' platforms,preferences->>'language' language from profiles where person=$1",
    [person],
  );
  const lang =
    prefs?.language && prefs.language !== "all"
      ? await languageFilter(prefs.language)
      : undefined;
  return {
    accepts: (r: Row) => !lang || lang.matches(r.data),
    platforms: prefs?.platforms ?? [...sources],
    muted: prefs?.muted ?? [],
  };
}

const catalogue = knownTerms.map((topic) => ({
  topic,
  needle: subject(topic),
}));
const generic =
  /^(?:new|today|look|good|great|just|first|last|video|watch|free|here|right|really|best|full|more|daily|latest|top|shorts|viral|breaking|trending|news|world|update|big|live|show|someone|happy|makes?|post|people|off|back|down|does|anyone|go|went|another|every|work|time|years?|day|read|why|million|only|things?|watching|game|photo|image|story|using|help|check|want|love|biggest|better|stuff|try)( |$)/i;
export function postTopic(p: Post, repeated: string[] = []) {
  const headline = subject((p.title || p.body).slice(0, 220));
  const text = subject([p.title, p.body.slice(0, 440), p.community].join(" "));
  // Prefer an actual phrase on the post over a broad inference about its author.
  const known =
    catalogue.find((t) => headline.includes(t.needle)) ??
    catalogue.find((t) => text.includes(t.needle));
  if (known) return known.topic;
  // Unfamiliar interests need an explicit tag, community or corroboration
  // from other creators. A random word from the headline makes a poor choice.
  const tagged = Array.from(
    (p.title + " " + p.body.slice(0, 440)).matchAll(
      /(?:^|\s)#([\p{L}\p{N}_]{3,32})/gu,
    ),
    (m) => m[1],
  );
  const community = p.community?.replace(/^r\//i, "");
  return [...tagged, community, ...repeated].find(
    (t) =>
      t &&
      mixTopic(t) &&
      /\p{L}{3}/u.test(t) &&
      !generic.test(t) &&
      text.includes(subject(t)),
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
    title: excerpt(p.title || p.body)
      .replace(/\s+/gu, " ")
      .trim()
      .slice(0, 240),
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
  const eligible = rows.filter(({ data: p }) => {
    const text = p.title + " " + p.body;
    if (lowSignal(p.source, text) || /\b(nsfw|porn|gore|xxx)\b/i.test(text))
      return false;
    const content = subject([text, p.community, p.author, p.creator].join(" "));
    if (mutedTerms.some((t) => content.includes(t))) return false;
    const q = postQuality(p.title, p.body);
    return !(q.promo || q.spam || q.repetitive);
  });
  const repeated = new Map<string, string[]>();
  for (const group of topicGroups(
    eligible.map((r) => r.data),
    48,
  )) {
    for (const id of group.ids)
      repeated.set(id, [...(repeated.get(id) ?? []), group.label]);
  }
  const candidates = eligible
    .flatMap((row) => {
      const p = row.data;
      const topic = postTopic(p, repeated.get(p.id));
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
export async function twinDeck(person: string, page: number) {
  const { platforms, muted, accepts } = await settings(person);
  const { rows } = await db.query<Row>(
    `
    select hit.* from unnest($2::text[]) as channels(platform)
    cross join lateral (
      select p.data, r.provider='mindcase' as mindcase
      from (select id,run,source,data,published from posts where source=channels.platform
        order by published desc,id limit 18 offset $3) p
      join runs r on r.id=p.run where ${visible}
    ) hit`,
    [person, platforms, page * 18],
  );
  return {
    posts: pickDeck(rows.filter(accepts), muted),
    more: page < 3 && rows.length >= 18,
  };
}

export async function twinMix(
  person: string,
  picks: string[],
  friend: string[] = [],
) {
  const { platforms, muted, accepts } = await settings(person);
  const shared = new Set(friend.map(keyOf));
  const topics = Array.from(
    new Map(picks.concat(friend).map((t) => [keyOf(t), t])).values(),
  );
  const common = new Set(picks.map(keyOf).filter((key) => shared.has(key)));
  const { rows } = await db.query<Row>(
    `
    select hit.* from unnest($3::text[],$4::text[]) as terms(topic,variant)
    cross join lateral (
      select p.data,r.provider='mindcase' as mindcase from posts p join runs r on r.id=p.run
      where p.source=any($2::text[]) and (p.document @@ plainto_tsquery('simple',terms.topic)
        or (terms.variant<>'' and p.document @@ plainto_tsquery('simple',terms.variant))) and ${visible}
      order by p.published desc,p.id limit 16
    ) hit`,
    [person, platforms, topics, topics.map((t) => expand([t])[0] ?? "")],
  );
  const indexed = new Map(
    rows.filter(accepts).map((row) => [row.data.id, row]),
  );
  const ranked = rank(
    [...indexed.values()].map((r) => r.data),
    { ...base, topics, diversity: 85 },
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
  return { posts, platforms };
}
