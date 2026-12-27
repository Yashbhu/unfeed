import { createHash } from "node:crypto";
import { z } from "zod";
import type { Post, Source } from "./content";

type Publication = Exclude<
  Source,
  | (typeof import("./platforms").directOnly)[number]
  | "Reddit"
  | "X"
  | "YouTube"
  | "Instagram"
  | "TikTok"
  | "Medium"
  | "LinkedIn"
  | "Threads"
  | "Telegram"
  | "Hacker News"
>;
const text = z.string().trim().min(1);
const optional = z
  .string()
  .trim()
  .nullish()
  .transform((v) => v ?? "");
const code = text.regex(/^[\w=-]{1,96}$/);
const handle = text.regex(/^[\w.-]{1,70}$/);
const count = z.coerce
  .number()
  .int()
  .nonnegative()
  .nullish()
  .transform((v) => v ?? 0);
const digits = z.union([
  z.number().int().positive().transform(String),
  text.regex(/^\d{1,30}$/),
]);
const object = z.record(z.string(), z.unknown());
const key = (value: string) =>
  createHash("sha256").update(value).digest("hex").slice(0, 32);

// Only links from the result row are used. No server-side requests to publishers,
// redirects, external thumbnails, or article bodies.
export function publisherLink(input: unknown) {
  const raw = text.max(2048).parse(input);
  if (!/^https:\/\/[a-z0-9.-]+\/[^\s\\]+$/i.test(raw))
    throw Error("Invalid publisher link");
  const url = new URL(raw);
  if (
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(
      url.hostname,
    ) ||
    /\.(?:localhost|local|internal|invalid|onion|test|example)$/.test(
      url.hostname,
    ) ||
    url.pathname === "/"
  )
    throw Error("Invalid publisher domain");
  url.hash = "";
  return url;
}
export function publication(source: Publication, raw: unknown): Post {
  const r = object.parse(raw);
  const fail = (): never => {
    throw Error(source + " identity mismatch");
  };
  function link(input: unknown, pattern: RegExp) {
    const match = pattern.exec(text.max(2048).parse(input));
    if (!match) return fail();
    return match;
  }
  function make(
    id: string,
    url: string,
    creator: string,
    author: string,
    date: string,
    title: string,
    body = "",
    signals: Partial<
      Pick<Post, "likes" | "comments" | "views" | "shares">
    > = {},
  ): Post {
    if (
      !id ||
      !author ||
      !creator ||
      (!body && !title) ||
      source.length + id.length + 1 > 120
    )
      return fail();
    return {
      source,
      id: source + ":" + id,
      url,
      creator: source + ":" + creator,
      author: author.slice(0, 140),
      date,
      title,
      body,
      community: "",
      likes: 0,
      comments: 0,
      views: 0,
      shares: 0,
      ...signals,
    };
  }
  function stats() {
    return {
      likes: count.parse(r.likes),
      comments: count.parse(r.comments),
      views: count.parse(r.views),
      shares: count.parse(r.shares),
    };
  }
  switch (source) {
    case "Substack": {
      // Domain-restricted Mindcase web search is a link index. Never treat a
      // search snippet as an article or its crawl time as a publication date.
      const m = link(
        r.url,
        /^https:\/\/([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.substack\.com\/p\/([a-z0-9][a-z0-9-]{0,239})\/?(?:[?#][^\s]*)?$/i,
      );
      const host = m[1].toLowerCase() + ".substack.com";
      if (![host, "substack.com"].includes(text.parse(r.domain).toLowerCase()))
        return fail();
      const date = z.iso.date().parse(r.publishedDate);
      const url = "https://" + host + "/p/" + m[2];
      return make(
        key(url),
        url,
        host,
        host,
        date + "T00:00:00Z",
        text.parse(r.title),
      );
    }
    case "Facebook": {
      const a = object.parse(r.author);
      const m = link(
        r.postUrl,
        /^https:\/\/www\.facebook\.com\/([\w.]+)\/posts\/(pfbid\w{12,100}|\d{5,25})\/?$/,
      );
      const id = digits.parse(r.postId);
      if (
        (!m[2].startsWith("pfbid") && m[2] !== id) ||
        text.parse(a.url).replace(/\/$/, "") !==
          "https://www.facebook.com/" + m[1]
      )
        return fail();
      return make(
        id,
        m[0],
        digits.parse(a.id),
        text.parse(a.name),
        text.parse(r.postedAt),
        "",
        text.parse(r.text),
        { ...stats(), likes: count.parse(r.reactions) },
      );
    }
    case "Pinterest": {
      const id = code.parse(r.pinId),
        pinner = object.parse(r.pinner);
      const m = link(
        r.pinUrl,
        /^https:\/\/www\.pinterest\.com\/pin\/([\w-]+)\/?$/,
      );
      if (m[1] !== id) return fail();
      const user = handle.parse(pinner.username);
      return make(
        id,
        m[0],
        user,
        optional.parse(pinner.fullName) || user,
        text.parse(r.created),
        optional.parse(r.title),
        optional.parse(r.description) || optional.parse(r.altText),
        { comments: count.parse(r.comments) },
      );
    }
    case "Lemon8": {
      const m = link(
        r.postUrl,
        /^https:\/\/www\.lemon8-app\.com\/@([\w.-]+)\/(\d+)\/?$/,
      );
      if (m[1] !== r.authorUsername || m[2] !== digits.parse(r.postId))
        return fail();
      return make(
        m[2],
        m[0],
        m[1],
        optional.parse(r.authorName) || m[1],
        text.parse(r.posted),
        optional.parse(r.title),
        optional.parse(r.caption),
        stats(),
      );
    }
    case "Rumble": {
      const m = link(
        r.videoUrl,
        /^https:\/\/rumble\.com\/(v[a-z0-9]+)-[\w-]+\.html$/,
      );
      if (m[1] !== r.videoId) return fail();
      return make(
        m[1],
        m[0],
        code.parse(r.channelId),
        text.parse(r.channel),
        text.parse(r.published),
        text.parse(r.title),
        "",
        stats(),
      );
    }
    case "Naver": {
      const m = link(
        r.postUrl,
        /^https:\/\/blog\.naver\.com\/([\w-]+)\/(\d+)\/?$/,
      );
      if (m[1] !== r.blogId || m[2] !== digits.parse(r.postId)) return fail();
      return make(
        m[1] + ":" + m[2],
        m[0],
        m[1],
        text.parse(r.authorName),
        text.parse(r.posted),
        text.parse(r.title),
        optional.parse(r.snippet),
      );
    }
    case "GitHub": {
      const m = link(r.url, /^https:\/\/github\.com\/([\w-]+)\/([\w.-]+)$/);
      if (
        m[1] !== r.owner ||
        m[1] + "/" + m[2] !== r.fullName ||
        /^\.{1,2}$/.test(m[2])
      )
        return fail();
      return make(
        digits.parse(r.repoId),
        m[0],
        m[1],
        m[1],
        text.parse(r.createdAt),
        text.parse(r.fullName),
        optional.parse(r.description),
        { likes: count.parse(r.stars) },
      );
    }
    case "Google News":
    case "News":
    case "Crypto News": {
      const url = publisherLink(
        source === "Google News" ? r.articleUrl : r.url,
      );
      const host = url.hostname.replace(/^www\./, "");
      const date =
        source === "Crypto News"
          ? new Date(Number(digits.parse(r.publishedAt)) * 1000).toISOString()
          : text.parse(r.publishedAt);
      return make(
        key(url.href),
        url.href,
        host,
        host,
        date,
        text.parse(r.title),
      );
    }
    case "Bilibili": {
      const m = link(
        r.videoUrl,
        /^https:\/\/www\.bilibili\.com\/video\/(BV[\w-]+)\/?$/,
      );
      if (r.isPaid !== false || m[1] !== r.bvid) return fail();
      return make(
        m[1],
        m[0],
        digits.parse(r.channelId),
        text.parse(r.channel),
        text.parse(r.published),
        text.parse(r.title),
        "",
        stats(),
      );
    }
    case "Douyin":
    case "Kuaishou":
    case "Pipixia":
    case "Xigua": {
      const patterns = {
        Douyin: /^https:\/\/www\.douyin\.com\/(?:video|note)\/(\d+)\/?$/,
        Kuaishou: /^https:\/\/www\.kuaishou\.com\/short-video\/([\w-]+)\/?$/,
        Pipixia: /^https:\/\/h5\.pipix\.com\/ppx\/item\/(\d+)\/?$/,
        Xigua: /^https:\/\/www\.ixigua\.com\/(\d+)\/?$/,
      };
      const m = link(r.postUrl, patterns[source]),
        a = object.parse(r.author);
      if (
        (source === "Douyin" && r.isAd !== false) ||
        (source === "Pipixia" && m[1] !== digits.parse(r.postId))
      )
        return fail();
      const id = source === "Kuaishou" ? digits.parse(r.postId) : m[1];
      return make(
        id,
        m[0],
        digits.parse(source === "Xigua" ? a.userId : a.id),
        text.parse(a.name),
        text.parse(r.postedDate),
        optional.parse(r.title),
        optional.parse(r.caption),
        stats(),
      );
    }
    case "Weibo": {
      const m = link(
        r.postUrl,
        /^https:\/\/weibo\.com\/(\d+)\/[a-zA-Z0-9]+\/?$/,
      );
      if (m[1] !== digits.parse(r.authorId)) return fail();
      return make(
        digits.parse(r.postId),
        m[0],
        m[1],
        text.parse(r.authorName),
        text.parse(r.posted),
        "",
        text.parse(r.text),
        { ...stats(), shares: count.parse(r.reposts) },
      );
    }
    case "WeChat": {
      const m = link(
        r.articleUrl,
        /^https:\/\/mp\.weixin\.qq\.com\/s\?__biz=[\w=+-]+&mid=\d+&idx=\d+&sn=[0-9a-f]{32}$/i,
      );
      if (r.isPaid !== false) return fail();
      const user = handle.parse(r.accountId);
      return make(
        key(m[0]),
        m[0],
        user,
        optional.parse(r.source) || user,
        text.parse(r.publishedAt),
        text.parse(r.title),
        optional.parse(r.summary),
      );
    }
    case "Youku": {
      const m = link(
        r.videoUrl,
        /^https:\/\/v\.youku\.com\/v_show\/id_([\w=-]+)\.html$/,
      );
      if (r.paid !== false || m[1] !== r.videoId) return fail();
      return make(
        m[1],
        m[0],
        code.parse(r.channelId),
        text.parse(r.channel),
        text.parse(r.published),
        text.parse(r.title),
        "",
        stats(),
      );
    }
  }
}
