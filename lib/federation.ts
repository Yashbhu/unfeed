import { z } from "zod";
import { SaxesParser } from "saxes";
import type { Post } from "./content";
import type { federation } from "./platforms";
import { publisherLink } from "./publications";
import { lowSignal } from "./post-quality";

type Network = (typeof federation)[number];
const limit = 20;
const snowflake = /^[1-9]\d{1,24}$/;
const count = z.number().int().nonnegative().safe();
const name = z.string().regex(/^[\w.-]{1,80}$/);
const time = z.iso
  .datetime({ offset: true })
  .transform((s) => new Date(s).toISOString());
const hashtag = (s: string) => s.toLowerCase().replace(/[ -]/g, "");
const offset = (s?: string) => {
  if (!s) return 0;
  if (!/^[1-9][0-9]{0,2}$/.test(s) || Number(s) > 140 || Number(s) % limit)
    throw Error("Invalid video offset");
  return Number(s);
};

export function federationURL(source: Network, term: string, cursor?: string) {
  if (source === "Mastodon") {
    const u = new URL(
      "https://mastodon.social/api/v1/timelines/tag/" +
        encodeURIComponent(hashtag(term)),
    );
    u.searchParams.set("local", "true");
    u.searchParams.set("limit", String(limit));
    if (cursor) {
      if (!snowflake.test(cursor)) throw Error("Invalid status cursor");
      u.searchParams.set("max_id", cursor);
    }
    return u;
  }
  const u = new URL("https://sepiasearch.org/api/v1/search/videos");
  u.search = new URLSearchParams({
    search: term,
    nsfw: "false",
    sort: "-publishedAt",
    count: String(limit),
    start: String(offset(cursor)),
  }).toString();
  return u;
}

// Keep text excerpts only. Never fetch, render or follow HTML, images, or
// links supplied by an account. Ignore malformed data and unsupported tags.
function excerpt(markup: string) {
  if (/<!|<\?/i.test(markup)) throw Error("Unsupported markup");
  const parser = new SaxesParser({ fragment: true });
  let text = "";
  parser.on("opentag", ({ name }) => {
    if (!["p", "span", "br", "a", "strong", "em", "code"].includes(name))
      throw Error("Unsupported tag");
    if (name === "p" || name === "br") text += " ";
  });
  parser.on("text", (part) => {
    text += part;
  });
  parser.write(markup.replace(/<br\s*>/gi, "<br/>")).close();
  return text
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

const status = z.object({
  id: z.string().regex(snowflake),
  url: z.string(),
  created_at: time,
  visibility: z.literal("public"),
  sensitive: z.literal(false),
  spoiler_text: z.literal(""),
  reblog: z.null(),
  in_reply_to_id: z.null(),
  content: z.string().max(20000),
  favourites_count: count,
  replies_count: count,
  tags: z.array(z.object({ name: z.string() })).max(30),
  account: z.object({
    id: z.string().regex(/^[1-9]\d{0,24}$/),
    username: z.string().regex(/^\w{1,30}$/),
    acct: z.string(),
    url: z.string(),
    indexable: z.literal(true),
    bot: z.literal(false),
    locked: z.literal(false),
    suspended: z.literal(false).optional(),
    limited: z.literal(false).optional(),
  }),
});
function mastodon(raw: unknown, term: string): Post | undefined {
  const v = status.parse(raw),
    a = v.account;
  if (
    a.username !== a.acct ||
    a.url !== "https://mastodon.social/@" + a.username ||
    v.url !== a.url + "/" + v.id ||
    !v.tags.some((t) => t.name.toLowerCase() === hashtag(term))
  )
    return;
  const text = excerpt(v.content);
  if (
    !text ||
    lowSignal("Mastodon", text) ||
    /^(?:\s*#[\p{L}\p{N}_-]+)+$/u.test(text) ||
    /\b(?:buy now|shop now|order now|use (?:my |our )?(?:coupon|promo|discount) code|affiliate link)\b/i.test(
      text,
    )
  )
    return;
  return {
    id: "Mastodon:" + v.id,
    source: "Mastodon",
    url: v.url,
    author: "@" + a.username,
    creator: "Mastodon:" + a.id,
    date: v.created_at,
    title: "",
    community: "",
    body: Array.from(text).slice(0, 400).join(""),
    likes: v.favourites_count,
    comments: v.replies_count,
    shares: 0,
    views: 0,
  };
}
const hostAccount = z.object({ host: z.string(), url: z.string(), name });
const video = z.object({
  uuid: z.uuid(),
  name: z.string().trim().min(1).max(450),
  description: z.string().nullish(),
  url: z.string(),
  privacy: z.object({ id: z.literal(1) }),
  nsfw: z.literal(false),
  isLive: z.literal(false),
  publishedAt: time,
  originallyPublishedAt: time.nullish(),
  likes: count,
  comments: count,
  views: count,
  account: hostAccount,
  channel: hostAccount.extend({
    displayName: z.string().trim().min(1).max(140),
  }),
});
function peerTube(raw: unknown): Post | undefined {
  const v = video.parse(raw),
    u = publisherLink(v.url);
  const channel = v.channel,
    account = v.account;
  if (
    v.url !== u.origin + "/videos/watch/" + v.uuid ||
    channel.host !== u.hostname ||
    account.host !== u.hostname ||
    channel.url !== u.origin + "/video-channels/" + channel.name ||
    account.url !== u.origin + "/accounts/" + account.name ||
    /[<>]/.test(v.name)
  )
    return;
  const body = (v.description ?? "")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
  if (/[<>]/.test(body) || lowSignal("PeerTube", v.name + " " + body)) return;
  return {
    id: "PeerTube:" + v.uuid,
    source: "PeerTube",
    url: v.url,
    author: channel.displayName,
    creator: "PeerTube:" + channel.name + "@" + u.hostname,
    date: v.originallyPublishedAt ?? v.publishedAt,
    title: v.name,
    community: "",
    body,
    likes: v.likes,
    comments: v.comments,
    views: v.views,
    shares: 0,
    media: { kind: "video", images: [] },
  };
}

const rows = z.array(z.unknown()).max(limit);
const videos = z.object({ data: rows, total: count });
export function federationItems(source: Network, term: string, raw: unknown) {
  const list = source === "Mastodon" ? rows.parse(raw) : videos.parse(raw).data;
  const result = new Map<string, Post>();
  for (const record of list) {
    try {
      const post =
        source === "Mastodon" ? mastodon(record, term) : peerTube(record);
      if (post) result.set(post.id, post);
    } catch {
      /* Reject individual private, malformed or unverified records. */
    }
  }
  return [...result.values()];
}
// Never follow a Link header or a URL in the search response.
export function nextFederationPage(
  source: Network,
  raw: unknown,
  cursor?: string,
) {
  if (source === "Mastodon") {
    const list = rows.parse(raw);
    const last = z
      .object({ id: z.string().regex(snowflake) })
      .safeParse(list.at(-1));
    return list.length === limit &&
      last.success &&
      (!cursor || BigInt(last.data.id) < BigInt(cursor))
      ? last.data.id
      : undefined;
  }
  const { total, data } = videos.parse(raw);
  const next = offset(cursor) + limit;
  return data.length === limit && next < total && next <= 140
    ? String(next)
    : undefined;
}
