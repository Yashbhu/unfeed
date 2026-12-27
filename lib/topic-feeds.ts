import { createHash } from "node:crypto";
import { z } from "zod";
import { normalize, type Source, type Post } from "./content";
import { readMedia } from "./media";
import { reservePublisher, deferPublisher } from "./web-window";
import { deskFor } from "./web-sources";
import { candidates } from "./publishers";
import { safeKeyword, topicEvidence } from "./topics";
export { safeKeyword } from "./topics";
import { archiveItems, archiveURL } from "./open-images";

import { topicProviders, type TopicProvider } from "./direct-sources";
export {
  publicLookups,
  topicProviders,
  type TopicProvider,
} from "./direct-sources";
import {
  federationURL,
  federationItems,
  nextFederationPage,
} from "./federation";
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
  publisher?: string,
  cursor?: string,
) {
  const page: Record<string, string> = cursor ? { page: cursor } : {};
  switch (source) {
    case "Mastodon":
    case "PeerTube":
      return get(federationURL(source, term, cursor), signal);
    case "News": {
      const site = deskFor(publisher);
      if (!site) throw Error("Unknown news publisher");
      await reservePublisher(site.host);
      return get(
        url("https://" + site.host + "/wp-json/wp/v2/posts", {
          search: term,
          per_page: "20",
          ...page,
          status: "publish",
          after: new Date(Date.now() - 604800000).toISOString(),
          _fields: "id,status,type,date_gmt,link,title",
        }),
        signal,
      ).catch(async (error) => {
        if (error instanceof SourceBackoff)
          await deferPublisher(site.host, error.until);
        throw error;
      });
    }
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
        archiveURL(source, term, cursor),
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
          // The receipt accepts recent creations only. Updated legacy repos
          // otherwise consume the entire page and get discarded locally.
          q:
            '"' +
            term +
            '" in:name,description is:public fork:false archived:false created:>=' +
            new Date(Date.now() - 604800000).toISOString().slice(0, 10),
          sort: "stars",
          per_page: "20",
          ...page,
        }),
        signal,
        process.env.GH_PUBLIC_TOKEN ? auth(process.env.GH_PUBLIC_TOKEN) : {},
      );
    case "Hacker News":
      return get(
        url("https://hn.algolia.com/api/v1/search_by_date", {
          tags: "story",
          query: term,
          numericFilters:
            "created_at_i>" + Math.floor((Date.now() - 604800000) / 1000),
          hitsPerPage: "20",
          ...page,
        }),
        signal,
      );
    case "YouTube":
      return get(
        url("https://www.googleapis.com/youtube/v3/search", {
          part: "snippet",
          type: "video",
          q: term,
          maxResults: "20",
          ...(cursor ? { pageToken: cursor } : {}),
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
          limit: "20",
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
          ...(cursor ? { bookmark: cursor } : {}),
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
          limit: "20",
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
const headline = z.object({
  id: z.number().positive().int().safe(),
  type: z.literal("post"),
  status: z.literal("publish"),
  date_gmt: z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/),
  link: z.string().max(2048),
  title: z.object({ rendered: z.string().max(1500) }),
});
function webArticle(raw: unknown, publisher?: string) {
  const site = deskFor(publisher),
    item = headline.parse(raw);
  if (
    !site?.link.test(item.link) ||
    new URL(item.link).href !== item.link ||
    /%(?:2e|2f|5c)/i.test(item.link)
  )
    throw Error("Publisher mismatch");
  const title = item.title.rendered
    .replace(/&(#\d+|amp|quot|nbsp|apos);/g, (_, v: string) =>
      v.startsWith("#")
        ? String.fromCodePoint(Number(v.slice(1)))
        : (
            { amp: "&", quot: '"', nbsp: " ", apos: "'" } as Record<
              string,
              string
            >
          )[v],
    )
    .replace(/\s+/g, " ")
    .trim();
  if (!title || title.length > 450 || /[<>\x00-\x1f]/.test(title))
    throw Error("Invalid headline");
  const publishedAt = new Date(item.date_gmt + "Z").toISOString();
  if (!publishedAt.startsWith(item.date_gmt))
    throw Error("Invalid publication date");
  return normalize("News", { title, publishedAt, url: item.link });
}
export function topicItems(
  source: TopicProvider,
  term: string,
  body: string,
  now = Date.now(),
  publisher?: string,
) {
  const rows: Post[] = [];
  if (source === "Mastodon" || source === "PeerTube") {
    rows.push(...federationItems(source, term, JSON.parse(body)));
  } else if (
    source === "Wikimedia Commons" ||
    source === "Art Institute of Chicago"
  ) {
    const envelope = JSON.parse(body);
    if (envelope?.error) throw new SourceBackoff(new Date(now + 900000));
    rows.push(...archiveItems(source, envelope, now));
  } else if (source === "Medium" || source === "GitHub") {
    rows.push(
      ...candidates(source, body, now, undefined, source === "Medium", true),
    );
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
        rows.push(
          source === "News"
            ? webArticle(item, publisher)
            : parseItem(source, item, now),
        );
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
// Only provider-issued fields are used. Never follow a URL in the response.
export function continuation(
  source: TopicProvider,
  body: string,
  cursor?: string,
): string | undefined {
  if (source === "Medium" || source === "Instagram" || source === "Threads")
    return;
  const data = JSON.parse(body);
  const page = Number(cursor ?? (source === "Hacker News" ? 0 : 1));
  let next: unknown;
  switch (source) {
    case "Mastodon":
    case "PeerTube":
      return nextFederationPage(source, data, cursor);
    case "GitHub":
      if (data.items?.length === 20 && data.total_count > page * 20)
        next = page + 1;
      break;
    case "News":
      if (Array.isArray(data) && data.length === 20) next = page + 1;
      break;
    case "Hacker News":
      if (data.page === page && page + 1 < data.nbPages) next = page + 1;
      break;
    case "Art Institute of Chicago":
      if (
        data.pagination?.current_page === page &&
        page < data.pagination.total_pages
      )
        next = page + 1;
      break;
    case "Wikimedia Commons": {
      const offset = data.continue?.gsroffset;
      if (
        Number.isSafeInteger(offset) &&
        offset > Number(cursor ?? 0) &&
        offset <= 500
      )
        next = offset;
      break;
    }
    case "YouTube":
      next = data.nextPageToken;
      break;
    case "Pinterest":
      next = data.bookmark;
      break;
  }
  if (typeof next === "number") next = String(next);
  return typeof next === "string" &&
    next !== cursor &&
    /^[!-~]{1,1024}$/.test(next)
    ? next
    : undefined;
}

export async function fetchTopic(
  source: TopicProvider,
  term: string,
  signal: AbortSignal,
  publisher?: string,
  cursor?: string,
) {
  if (
    !configuredLookups().includes(source) ||
    !term ||
    safeKeyword(term) !== term
  )
    throw Error("Inactive topic source");
  const bytes = await download(source, term, signal, publisher, cursor);
  const body = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const items = topicItems(source, term, body, Date.now(), publisher);
  const proof =
    "topic:" +
    createHash("sha256")
      .update(source + (publisher ?? "") + "\0" + term + "\0")
      .update(bytes)
      .digest("hex");
  return { items, proof, next: continuation(source, body, cursor) };
}
