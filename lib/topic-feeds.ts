import { createHash } from "node:crypto";
import { z } from "zod";
import { normalize, type Source, type Post } from "./content";
import { readMedia } from "./media";
import { candidates } from "./publishers";
import { topicEvidence } from "./topics";
import { archiveItems, archiveURL } from "./open-images";

export const publicLookups = [
  "Wikimedia Commons",
  "Medium",
  "Hacker News",
  "Art Institute of Chicago",
  "GitHub",
] as const;
export const topicProviders = [
  "Instagram",
  "Pinterest",
  "YouTube",
  "Threads",
  ...publicLookups,
] as const;
export type TopicProvider = (typeof topicProviders)[number];
function instagramAccount() {
  const {
    IG_SEARCH_TOKEN: token,
    IG_SEARCH_USER_ID: user,
    IG_GRAPH_VERSION: version,
  } = process.env;
  return token &&
    user &&
    /^\d{5,26}$/.test(user) &&
    version &&
    /^v\d{1,2}\.0$/.test(version)
    ? { token, user, version }
    : undefined;
}
export function configuredLookups(): TopicProvider[] {
  return topicProviders.filter((s) => {
    switch (s) {
      case "Instagram":
        return !!instagramAccount();
      case "Pinterest":
        return !!process.env.PINTEREST_SEARCH_TOKEN;
      case "YouTube":
        return !!process.env.YOUTUBE_SEARCH_KEY;
      case "Threads":
        return !!process.env.THREADS_SEARCH_TOKEN;
      default:
        return true;
    }
  });
}
// Never turn handles, URLs, arbitrary query operators, IDs or long pasted text
// into upstream searches. Only committed, opted-in choices qualify.
export function safeKeyword(term: string) {
  const s = term.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
  if (
    !/^(?=.{2,48}$)\p{L}[\p{L}\p{M}\p{N}]*(?:[ -][\p{L}\p{M}\p{N}]+){0,4}$/u.test(
      s,
    ) ||
    /\d{4}/.test(s)
  )
    return;
  return s;
}

export class SourceBackoff extends Error {
  constructor(readonly until: Date) {
    super("Source requested a pause");
  }
}
const MAX = 1048576;
function url(path: string, params: Record<string, string>) {
  const u = new URL(path);
  u.search = new URLSearchParams(params).toString();
  return u;
}
async function get(
  u: URL,
  signal: AbortSignal,
  headers: Record<string, string> = {},
) {
  const r = await fetch(u, {
    headers: {
      "User-Agent": "Unfeed/1.0 (+https://unfeed.yaxh.tech)",
      ...headers,
    },
    cache: "no-store",
    redirect: "error",
    signal,
  });
  if (
    r.status === 429 ||
    r.status === 403 ||
    r.status === 503 ||
    (!r.ok && r.headers.has("retry-after"))
  ) {
    await r.body?.cancel();
    const hint = r.headers.get("retry-after") ?? "";
    const until = /^\d+$/.test(hint)
      ? Date.now() + Number(hint) * 1000
      : Date.parse(hint);
    const min = Date.now() + (r.status === 403 ? 86400000 : 900000);
    throw new SourceBackoff(
      new Date(
        Number.isFinite(until) && until <= 8.64e15 ? Math.max(until, min) : min,
      ),
    );
  }
  const type = r.headers.get("content-type") ?? "";
  if (
    !r.ok ||
    !r.body ||
    !/(?:xml|json)/i.test(type) ||
    Number(r.headers.get("content-length")) > MAX
  ) {
    await r.body?.cancel();
    throw Error("Source unavailable");
  }
  const reader = r.body.getReader(),
    chunks: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if ((n += value.length) > MAX) {
      await reader.cancel();
      throw Error("Oversized source response");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}
const auth = (token: string) => ({ Authorization: "Bearer " + token });
async function download(
  source: TopicProvider,
  term: string,
  signal: AbortSignal,
) {
  switch (source) {
    case "Medium":
      return get(
        new URL(
          "https://medium.com/feed/tag/" +
            encodeURIComponent(term.replaceAll(" ", "-")),
        ),
        signal,
      );
    case "Wikimedia Commons":
    case "Art Institute of Chicago":
      return get(
        archiveURL(source, term),
        signal,
        source === "Art Institute of Chicago"
          ? {
              "AIC-User-Agent":
                "Unfeed (" +
                (process.env.AIC_CONTACT ||
                  "https://github.com/Yashbhu/unfeed/issues") +
                ")",
            }
          : {},
      );
    case "GitHub":
      return get(
        url("https://api.github.com/search/repositories", {
          q: '"' + term + '" in:name,description stars:>=20 fork:false',
          sort: "updated",
          per_page: "12",
        }),
        signal,
      );
    case "Hacker News":
      return get(
        url("https://hn.algolia.com/api/v1/search_by_date", {
          tags: "story",
          query: term,
          hitsPerPage: "20",
        }),
        signal,
      );
    case "YouTube":
      return get(
        url("https://www.googleapis.com/youtube/v3/search", {
          part: "snippet",
          type: "video",
          q: term,
          maxResults: "12",
          safeSearch: "strict",
          publishedAfter: new Date(Date.now() - 604800000).toISOString(),
        }),
        signal,
        { "X-Goog-Api-Key": process.env.YOUTUBE_SEARCH_KEY! },
      );
    case "Threads":
      return get(
        url("https://graph.threads.net/keyword_search", {
          q: term,
          search_type: "RECENT",
          fields: "id,username,permalink,text,timestamp,shortcode",
          limit: "10",
        }),
        signal,
        auth(process.env.THREADS_SEARCH_TOKEN!),
      );
    case "Pinterest":
      return get(
        url("https://api.pinterest.com/v5/search/partner/pins", {
          term,
          country_code: "US",
          limit: "10",
        }),
        signal,
        auth(process.env.PINTEREST_SEARCH_TOKEN!),
      );
    case "Instagram": {
      const settings = instagramAccount()!;
      const base = "https://graph.facebook.com/" + settings.version + "/";
      const headers = auth(settings.token);
      const response = await get(
        url(base + "ig_hashtag_search", {
          user_id: settings.user,
          q: term.replace(/[ -]/g, ""),
        }),
        signal,
        headers,
      );
      const id = z
        .string()
        .regex(/^\d{1,30}$/)
        .parse(JSON.parse(response.toString()).data[0].id);
      return get(
        url(base + id + "/recent_media", {
          user_id: settings.user,
          fields: "id,caption,media_type,media_url,permalink,timestamp",
          limit: "12",
        }),
        signal,
        headers,
      );
    }
  }
}

const id = z.string().regex(/^\d{5,30}$/);
const iso = z.iso.datetime({ offset: true });
const caption = z.string().trim().min(1);
const image = z.object({ url: z.string() }).optional();
function parseItem(s: Source, raw: unknown, observed: number): Post {
  switch (s) {
    case "Hacker News": {
      const r = z
        .object({
          objectID: id,
          title: caption,
          created_at: iso,
          author: caption,
          points: z.number().nullish(),
          num_comments: z.number().nullish(),
        })
        .parse(raw);
      return normalize(s, {
        hnId: r.objectID,
        hnUrl: "https://news.ycombinator.com/item?id=" + r.objectID,
        title: r.title,
        posted: r.created_at,
        author: r.author,
        points: r.points,
        commentCount: r.num_comments,
      });
    }
    case "YouTube": {
      const r = z
        .object({
          id: z.object({ videoId: z.string().regex(/^[\w-]{11}$/) }),
          snippet: z.object({
            title: caption,
            publishedAt: iso,
            channelId: z.string().regex(/^UC[\w-]{22}$/),
            channelTitle: caption,
          }),
        })
        .parse(raw);
      return normalize(s, {
        videoUrl: "https://www.youtube.com/watch?v=" + r.id.videoId,
        title: r.snippet.title,
        published: r.snippet.publishedAt,
        channel: r.snippet.channelTitle,
        channelId: r.snippet.channelId,
      });
    }
    case "Threads": {
      const r = z
        .object({
          username: caption,
          permalink: caption,
          shortcode: caption,
          text: caption,
          timestamp: caption,
        })
        .parse(raw);
      const p = normalize(s, {
        authorUsername: r.username,
        postUrl: r.permalink,
        posted: r.timestamp,
        text: r.text,
      });
      if (p.id !== "Threads:" + r.shortcode)
        throw Error("Thread identity mismatch");
      return p;
    }
    case "Pinterest": {
      const r = z
        .object({
          id,
          title: z.string().nullish(),
          description: z.string().nullish(),
          alt_text: z.string().nullish(),
          created_at: iso.nullish(),
          board_owner: z.object({ username: caption }).nullish(),
          media: z
            .object({
              images: z
                .object({ "600x": image, "400x300": image, originals: image })
                .optional(),
            })
            .nullish(),
        })
        .parse(raw);
      const pictures = r.media?.images;
      // Partner search returns SummaryPin. Its id is authoritative, but it
      // normally omits both board owner and publication date.
      const imageUrl = (
        pictures?.["600x"] ??
        pictures?.["400x300"] ??
        pictures?.originals
      )?.url;
      if (!r.created_at || !r.board_owner) {
        const title = r.title?.trim() ?? "",
          body = r.description?.trim() || r.alt_text?.trim() || "";
        if (!title && !body) throw Error("Empty pin");
        return {
          source: s,
          id: s + ":" + r.id,
          url: "https://www.pinterest.com/pin/" + r.id + "/",
          author: "Pinterest",
          creator: "Pinterest:pin:" + r.id,
          community: "",
          title: title.slice(0, 450),
          body: body.slice(0, 1800),
          date: r.created_at ?? new Date(observed).toISOString(),
          ...(!r.created_at ? { dateBasis: "discovered" as const } : {}),
          likes: 0,
          comments: 0,
          shares: 0,
          views: 0,
          media: readMedia(s, { image: imageUrl, altText: r.alt_text }),
        };
      }
      return normalize(s, {
        pinId: r.id,
        pinUrl: "https://www.pinterest.com/pin/" + r.id + "/",
        pinner: { username: r.board_owner.username },
        created: r.created_at,
        title: r.title,
        description: r.description,
        altText: r.alt_text,
        image: imageUrl,
      });
    }
    case "Instagram": {
      // Hashtag media does not expose a reliable account handle. Keep attribution
      // at platform level. Never make up a profile or conflate unrelated creators.
      const r = z
        .object({
          id,
          permalink: z.string(),
          timestamp: caption,
          caption,
          media_type: z.enum(["IMAGE", "CAROUSEL_ALBUM", "VIDEO"]),
          media_url: z.string().nullish(),
        })
        .parse(raw);
      const link =
        /^https:\/\/www\.instagram\.com\/(p|reel)\/([\w-]{5,32})\/?$/.exec(
          r.permalink,
        );
      if (!link || !/^\d{4}-\d\d-\d\dT/.test(r.timestamp))
        throw Error("Instagram identity mismatch");
      return {
        id: s + ":" + link[2],
        source: s,
        url: "https://www.instagram.com/" + link[1] + "/" + link[2] + "/",
        title: "",
        body: r.caption.slice(0, 1800),
        author: "Instagram",
        creator: "Instagram:post:" + link[2],
        date: new Date(r.timestamp).toISOString(),
        community: "",
        likes: 0,
        views: 0,
        shares: 0,
        comments: 0,
        media: readMedia(s, {
          postUrl: r.permalink,
          type: r.media_type === "VIDEO" ? "Video" : "Image",
          image: r.media_type === "IMAGE" ? r.media_url : undefined,
        }),
      };
    }
    default:
      throw Error("Unexpected source");
  }
}
export function topicItems(
  source: TopicProvider,
  term: string,
  body: string,
  now = Date.now(),
) {
  const rows: Post[] = [];
  if (source === "Wikimedia Commons" || source === "Art Institute of Chicago") {
    const envelope = JSON.parse(body);
    if (envelope?.error) throw new SourceBackoff(new Date(now + 900000));
    rows.push(...archiveItems(source, envelope, now));
  } else if (source === "Medium" || source === "GitHub") {
    rows.push(...candidates(source, body, now));
  } else {
    const parsed = JSON.parse(body);
    const raw =
      source === "Hacker News"
        ? parsed.hits
        : source === "Threads" || source === "Instagram"
          ? parsed.data
          : Array.isArray(parsed)
            ? parsed
            : parsed.items;
    if (!Array.isArray(raw) || raw.length > 50)
      throw Error("Invalid result list");
    for (const item of raw) {
      try {
        rows.push(parseItem(source, item, now));
      } catch {
        /* A malformed record cannot poison a page. */
      }
    }
    if (raw.length && !rows.length) throw Error("No verified records");
  }

  return rows.filter((p) => {
    const age = now - Date.parse(p.date);
    return (
      age >= -300000 &&
      age <= 604800000 &&
      p.author.length <= 140 &&
      p.creator.length <= 150 &&
      topicEvidence(p, term)
    );
  });
}
export async function fetchTopic(
  source: TopicProvider,
  term: string,
  signal: AbortSignal,
) {
  if (
    !configuredLookups().includes(source) ||
    !term ||
    safeKeyword(term) !== term
  )
    throw Error("Inactive topic source");
  const bytes = await download(source, term, signal);
  const items = topicItems(
    source,
    term,
    new TextDecoder("utf-8", { fatal: true }).decode(bytes),
  );
  const proof =
    "topic:" +
    createHash("sha256")
      .update(source + "\0" + term + "\0")
      .update(bytes)
      .digest("hex");
  return { items, proof };
}
