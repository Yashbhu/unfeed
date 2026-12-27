import { reservePublisher, deferPublisher } from "./web-window";
import { publishers, validateGuid } from "./web-sources";
import { repositoryAd } from "./post-quality";
import { unseen } from "./unseen";
import { createHash } from "node:crypto";
import { SaxesParser } from "saxes";
import { z } from "zod";
import { normalize, type Post } from "./content";
import { db } from "./db";
import { publicFeeds, publicSources, type PublicSource } from "./public-feeds";

const week = 7 * 86400000;
const maxBytes = 1024 * 1024;
const repo = z.object({
  id: z.number().int().positive().safe(),
  private: z.literal(false),
  fork: z.literal(false),
  archived: z.literal(false),
  disabled: z.literal(false),
  owner: z.object({ login: z.string() }),
  html_url: z.string(),
  full_name: z.string(),
  description: z.string().nullable(),
  created_at: z.iso.datetime(),
  stargazers_count: z.number().int().nonnegative().safe(),
});
function repositories(raw: string, targeted: boolean) {
  const data = z
    .object({ items: z.array(z.unknown()).max(20) })
    .parse(JSON.parse(raw));
  return data.items.flatMap((item) => {
    const valid = repo.safeParse(item);
    if (!valid.success) return [];
    const r = valid.data;
    // Keep the popularity floor on trending imports. New niche projects
    // need a real description and a verified topical match instead.
    if (
      r.stargazers_count < 20 &&
      (!targeted || (r.description?.trim().length ?? 0) < 40)
    )
      return [];
    if (repositoryAd(r.full_name + " " + (r.description ?? ""))) return [];
    try {
      return [
        normalize("GitHub", {
          repoId: r.id,
          url: r.html_url,
          fullName: r.full_name,
          owner: r.owner.login,
          createdAt: r.created_at,
          description: r.description?.replaceAll("\0", ""),
          stars: r.stargazers_count,
        }),
      ];
    } catch {
      return [];
    }
  });
}

type RssSource = Exclude<PublicSource, "GitHub">;
type Fields = Record<string, string>;
function article(source: RssSource, fields: Fields): Post | undefined {
  const raw = fields.link?.trim();
  if (!raw || raw.length > 2048 || /[\\\s]/.test(raw)) return;
  const parsed = new URL(raw);
  if (
    parsed.username ||
    parsed.password ||
    parsed.href !== raw ||
    parsed.pathname === "/"
  )
    return;
  const url = parsed.origin + parsed.pathname;
  const title = fields.title?.trim().replace(/\s+/g, " ");
  const time = Date.parse(fields.pubDate);
  if (
    !title ||
    /[<>]/.test(title) ||
    !Number.isFinite(time) ||
    !publicFeeds[source].link.test(url)
  )
    return;
  const date = new Date(time).toISOString();
  const guid = fields.guid?.trim();
  if (source === "Medium") {
    // Topic RSS does not attest subscription status. Index the public headline
    // and author only. Do not infer memberOnly=false or retain story text.
    const id = url.slice(-12),
      handle = parsed.pathname.split("/")[1].slice(1);
    const author = fields["dc:creator"]?.trim();
    if (
      guid !== "https://medium.com/p/" + id ||
      !author ||
      !/^[\w.-]{1,100}$/.test(handle)
    )
      return;
    return {
      source,
      id: "Medium:" + id,
      creator: "Medium:" + handle.toLowerCase(),
      author: author.slice(0, 140),
      title: title.slice(0, 450),
      url,
      date,
      body: "",
      media: { kind: "article", images: [] },
      community: "",
      likes: 0,
      views: 0,
      shares: 0,
      comments: 0,
    };
  }
  if (source === "Google News") {
    const author = fields.source?.trim();
    if (!author || guid !== parsed.pathname.split("/").at(-1)) return;
    const post = normalize(source, {
      title,
      publishedAt: date,
      articleUrl: url,
    });
    return {
      ...post,
      author: author.slice(0, 140),
      creator: source + ":" + author.toLowerCase().slice(0, 100),
    };
  }
  if (source === "News" ? !validateGuid(url, guid) : guid !== url) return;
  if (source === "Substack")
    return {
      ...normalize(source, {
        title,
        url,
        domain: parsed.hostname,
        publishedDate: date.slice(0, 10),
      }),
      date,
    };
  return normalize(source, {
    title,
    url,
    publishedAt: source === "Crypto News" ? Math.floor(time / 1000) : date,
  });
}

function articles(source: RssSource, xml: string, topicTags: boolean) {
  const parser = new SaxesParser();
  // Reject real declarations without rejecting inert markup in CDATA.
  parser.on("doctype", () => {
    throw Error("Unsafe XML");
  });
  const path: string[] = [],
    posts: Post[] = [];
  let atom = false;
  const categories = new Set<string>();
  let fields: Fields = {},
    count = 0;
  const keys = new Set([
    "title",
    "link",
    "pubDate",
    "guid",
    "source",
    "dc:creator",
  ]);
  if (topicTags && source === "Medium") keys.add("category");
  const read = (s: string) => {
    const key = path[3];
    if (path.length === 4 && path[2] === "item" && keys.has(key)) {
      fields[key] = (fields[key] ?? "") + s;
      if (fields[key].length > 4096) throw Error("Oversized field");
    }
  };
  parser.on("text", read);
  parser.on("cdata", read);
  parser.on("opentag", (tag) => {
    // Atom's public metadata maps to the same fields. Never retain HTML bodies.
    if (
      path.length === 0 &&
      tag.name === "feed" &&
      source === "News" &&
      tag.attributes.xmlns === "http://www.w3.org/2005/Atom"
    ) {
      atom = true;
      path.push("rss", "channel");
      return;
    }
    const name =
      atom && path.length === 2 && tag.name === "entry"
        ? "item"
        : atom && path.length === 3 && tag.name === "published"
          ? "pubDate"
          : atom && path.length === 3 && tag.name === "id"
            ? "guid"
            : tag.name;
    path.push(name);
    if (
      atom &&
      path.length === 4 &&
      path[2] === "item" &&
      name === "link" &&
      tag.attributes.rel === "alternate" &&
      tag.attributes.type === "text/html" &&
      typeof tag.attributes.href === "string"
    )
      fields.link = tag.attributes.href;
    if (
      path.length > 20 ||
      path[0] !== "rss" ||
      (path.length === 2 && tag.name !== "channel")
    )
      throw Error("Unexpected RSS");
    if (path.length === 3 && name === "item") {
      if (++count > 1024) throw Error("Too many items");
      fields = {};
      categories.clear();
    }
  });
  parser.on("closetag", () => {
    const tag = path.pop();
    if (
      tag === "category" &&
      path.length === 3 &&
      path[2] === "item" &&
      fields.category
    ) {
      // Only explicit public RSS categories, never the request term or article HTML.
      const label = fields.category.trim().normalize("NFKC");
      if (
        categories.size < 5 &&
        label.length <= 48 &&
        /^[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:[ -][\p{L}\p{N}\p{M}]+)*$/u.test(
          label,
        )
      )
        categories.add("#" + label.replaceAll(" ", "-"));
      delete fields.category;
    }
    if (tag === "item" && path.length === 2 && count <= 40) {
      try {
        const post = article(source, fields);
        if (post) {
          if (categories.size) post.body = [...categories].join(" ");
          posts.push(post);
        }
      } catch {
        /* Ignore individual malformed links. */
      }
    }
  });
  parser.write(xml).close();
  if (!count || !posts.length) throw Error("No valid RSS identities");
  return posts;
}

export function candidates(
  source: PublicSource,
  text: string,
  now = Date.now(),
  endpoint?: string,
  topicTags = false,
  targeted = false,
) {
  if (Buffer.byteLength(text) > maxBytes) throw Error("Response too large");
  const posts =
    source === "GitHub"
      ? repositories(text, targeted)
      : articles(source, text, topicTags);
  const publisher =
    source === "News" && endpoint
      ? publishers.find((s) => s.feed === endpoint)
      : undefined;
  if (
    source === "News" &&
    endpoint &&
    (!publisher || !posts.some((p) => publisher.link.test(p.url)))
  )
    throw Error("Wrong publisher");
  const seen = new Set<string>();
  return posts
    .filter((p) => {
      const time = Date.parse(p.date);
      if (
        time < now - week ||
        time > now + 300000 ||
        (publisher && !publisher.link.test(p.url)) ||
        seen.has(p.id) ||
        !publicFeeds[source].link.test(p.url)
      )
        return false;
      seen.add(p.id);
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 48);
}
export function feedItems(
  source: PublicSource,
  text: string,
  now = Date.now(),
) {
  return candidates(source, text, now).slice(0, 2);
}

// Only bounded diagnostics go to the worker log. Never log a body,
// the request headers, a database error message or a full upstream URL.
class PublisherFailure extends Error {}
async function download(
  source: PublicSource,
  endpoint: string,
  now: Date,
  background: boolean,
) {
  const url = new URL(endpoint);
  const headers: Record<string, string> = {
    "User-Agent": "Unfeed/1.0 (+https://unfeed.yaxh.tech)",
    Accept: "application/rss+xml,application/atom+xml,application/xml,text/xml",
  };
  if (source === "GitHub") {
    if (endpoint !== publicFeeds.GitHub.urls[0])
      throw Error("Unexpected GitHub host");
    const since = new Date(now.getTime() - week).toISOString().slice(0, 10);
    url.search = new URLSearchParams({
      q:
        "created:>=" +
        since +
        " stars:>=20 is:public archived:false fork:false",
      sort: "stars",
      order: "desc",
      per_page: "12",
    }).toString();
    headers.Accept = "application/vnd.github+json";
    if (background && process.env.GH_PUBLIC_TOKEN)
      headers.Authorization = "Bearer " + process.env.GH_PUBLIC_TOKEN;
  }
  if (source === "News") await reservePublisher(url.hostname);
  const r = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(background ? 6000 : 2700),
    redirect: "error",
    cache: "no-store",
  });
  if (
    source === "News" &&
    (r.status === 429 ||
      r.status === 503 ||
      r.status === 403 ||
      (!r.ok && r.headers.has("retry-after")))
  ) {
    const hint = r.headers.get("retry-after") ?? "";
    const until = /^\d+$/.test(hint)
      ? Date.now() + Number(hint) * 1000
      : Date.parse(hint);
    const min = Date.now() + (r.status === 403 ? 86400000 : 900000);
    await deferPublisher(
      url.hostname,
      new Date(
        Number.isFinite(until) && until <= 8.64e15 ? Math.max(until, min) : min,
      ),
    );
  }
  const mime = r.headers.get("content-type")?.toLowerCase();
  if (
    !r.ok ||
    !r.body ||
    !mime?.includes(source === "GitHub" ? "json" : "xml") ||
    Number(r.headers.get("content-length")) > maxBytes
  ) {
    await r.body?.cancel();
    throw new PublisherFailure(
      !r.ok ? "HTTP " + r.status : "Unexpected content type or size",
    );
  }
  const reader = r.body.getReader(),
    chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    if ((size += part.value.length) > maxBytes) {
      await reader.cancel();
      throw new PublisherFailure("Response too large");
    }
    chunks.push(part.value);
  }
  const bytes = Buffer.concat(chunks);
  let items: Post[];
  try {
    items = candidates(
      source,
      new TextDecoder("utf-8", { fatal: true }).decode(bytes),
      now.getTime(),
      endpoint,
    );
  } catch {
    throw new PublisherFailure("Invalid document or item identities");
  }
  return {
    items,
    receipt: "feed:" + createHash("sha256").update(bytes).digest("hex"),
  };
}

type Ticket = {
  ticket: string;
  platform: PublicSource;
  endpoint: string;
  started: Date;
};
async function check(
  { ticket, platform: source, endpoint, started }: Ticket,
  background: boolean,
) {
  const finish = async (proof: string | null, items: Post[]) => {
    const {
      rows: [row],
    } = await db.query<{ added: number }>(
      "select unfeed_finish_public($1,$2,$3) added",
      [ticket, proof, JSON.stringify(items)],
    );
    return row.added;
  };
  try {
    // Never fetch a URL supplied by a reader or an unrecognized DB value.
    if (
      !Object.hasOwn(publicFeeds, source) ||
      !publicFeeds[source].urls.some((u) => u === endpoint)
    )
      throw Error("Unexpected feed address");
    const { items, receipt } = await download(
      source,
      endpoint,
      started,
      background,
    );
    return {
      source,
      requested: 1,
      inserted: await finish(
        receipt,
        await unseen(items, source === "News" ? 8 : 2),
      ),
    };
  } catch (error) {
    if (background) {
      const reason =
        error instanceof PublisherFailure
          ? error.message
          : error instanceof Error && error.name === "TimeoutError"
            ? "Timeout"
            : error instanceof Error &&
                "code" in error &&
                typeof error.code === "string" &&
                /^[A-Z0-9]{5}$/.test(error.code)
              ? "SQL " + error.code
              : "Network or validation failure";
      console.warn("Public feed check", source, reason);
    }
    await finish(null, []).catch(() => {});
    throw error;
  }
}

export async function directPublishers(eligible?: PublicSource[]) {
  const background = eligible === undefined;
  const { rows } = await db.query<Ticket>(
    "select * from unfeed_claim_public($1,$2)",
    // Keep existing links readable. Google's /rss path excludes crawlers.
    [
      (eligible ?? publicSources).filter((s) => s !== "Google News"),
      background,
    ],
  );
  const results = await Promise.allSettled(
    rows.map((t) => check(t, background)),
  );
  const failed = rows
    .filter((_, i) => results[i].status === "rejected")
    .map((t) => t.platform);
  const completed = results.flatMap((r) =>
    r.status === "fulfilled" ? [r.value] : [],
  );
  const inserted = completed.reduce((sum, r) => sum + r.inserted, 0);
  return { inserted, failed, completed };
}
