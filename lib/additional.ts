import { z } from "zod";
import type { Post } from "./content";

const text = z.string().trim().min(1);
const optional = z.string().nullish();
const number = z.coerce
  .number()
  .int()
  .nonnegative()
  .nullish()
  .transform((n) => n ?? 0);
const username = text.regex(/^[a-z0-9_.-]{1,100}$/i);
const linkedin = z.object({
  postId: text,
  postUrl: text.max(2048),
  authorName: text,
  authorUrl: text.max(2048),
  postText: text,
  postedDate: text,
  reactions: number,
  comments: number,
  shares: number,
});
const medium = z.object({
  postId: text.regex(/^[a-z0-9]{6,32}$/i),
  postUrl: text.max(2048),
  title: text,
  subtitle: optional,
  postedDate: text,
  authorName: text,
  authorHandle: text,
  publicationName: optional,
  memberOnly: z.literal(false),
  claps: number,
  responses: number,
});
const threads = z.object({
  postUrl: text.max(2048),
  authorUsername: username,
  authorName: optional,
  text,
  posted: text,
  likes: number,
  replies: number,
  shares: number,
});
const news = z.object({
  hnUrl: text,
  hnId: text.regex(/^\d+$/),
  author: username,
  title: text,
  body: optional,
  posted: text,
  points: number,
  commentCount: number,
});
const telegram = z.object({
  postId: text,
  postUrl: text.max(2048),
  channelHandle: username,
  channelTitle: optional,
  postedAt: text,
  text,
  reactions: number,
  viewsApprox: number,
});

// Public permalinks only. Never use supplied outbound article or media URLs
// as the source identity. Reject unknown URL shapes until they are reviewed.
export function additional(
  source: "LinkedIn" | "Threads" | "Hacker News" | "Medium" | "Telegram",
  row: unknown,
): Post {
  const common = {
    source,
    community: "",
    title: "",
    body: "",
    views: 0,
    shares: 0,
    comments: 0,
  };
  const identityError = () => new Error(source + " identity mismatch");
  switch (source) {
    case "LinkedIn": {
      const r = linkedin.parse(row);
      const url =
        /^https:\/\/(?:www\.)?linkedin\.com\/(feed\/update\/urn:li:(?:activity|share|ugcPost):(\d{10,23})|posts\/[\w-]+-activity-(\d{10,23})(?:-[\w-]+)?)\/?(?:\?[^#\s]*)?$/.exec(
          r.postUrl,
        );
      const author =
        /^https:\/\/(?:www\.)?linkedin\.com\/(in|company|school)\/([a-z0-9_-]+)\/?(?:\?[^#\s]*)?$/i.exec(
          r.authorUrl,
        );
      const id = url?.[2] || url?.[3];
      if (
        !url ||
        !id ||
        !author ||
        r.postId.replace(/^urn:li:(activity|share|ugcPost):/, "") !== id
      )
        throw identityError();
      return {
        ...common,
        id: source + ":" + id,
        url: "https://www.linkedin.com/" + url[1] + "/",
        creator: source + ":" + author[1] + "/" + author[2].toLowerCase(),
        author: r.authorName,
        date: r.postedDate,
        body: r.postText,
        likes: r.reactions,
        comments: r.comments,
        shares: r.shares,
      };
    }
    case "Threads": {
      const r = threads.parse(row);
      const m =
        /^(https:\/\/(?:www\.)?threads\.(?:com|net)\/@([a-zA-Z0-9._]+)\/post\/([\w-]{5,40}))\/?(?:\?.*)?$/.exec(
          r.postUrl,
        );
      if (!m || m[2].toLowerCase() !== r.authorUsername.toLowerCase())
        throw identityError();
      return {
        ...common,
        id: source + ":" + m[3],
        url: m[1],
        creator: source + ":" + m[2].toLowerCase(),
        author: r.authorName?.trim() || "@" + m[2],
        date: r.posted,
        body: r.text,
        likes: r.likes,
        comments: r.replies,
        shares: r.shares,
      };
    }
    case "Medium": {
      const r = medium.parse(row);
      const link =
        /^https:\/\/(?:[a-z0-9-]+\.)?medium\.com\/([@\w%./-]+)\/?(?:\?[^#\s]*)?$/i.exec(
          r.postUrl,
        );
      if (!link) throw identityError();
      const path = link[1].replace(/\/$/, "").split("/");
      const slug = path.pop() ?? "";
      if (
        (path[0]?.startsWith("@") &&
          path[0].slice(1).toLowerCase() !==
            r.authorHandle.replace(/^@/, "").toLowerCase()) ||
        path.some((segment) => !/^@?[\w-][\w.-]*$/.test(segment)) ||
        !/^[\p{L}\p{M}\p{N}_.-]+$/u.test(decodeURIComponent(slug)) ||
        slug.split("-").at(-1) !== r.postId
      )
        throw identityError();
      return {
        ...common,
        id: source + ":" + r.postId,
        url: r.postUrl.split("?")[0].replace(/\/$/, ""),
        title: r.title,
        body: r.subtitle ?? "",
        date: r.postedDate,
        creator:
          source +
          ":" +
          username.parse(r.authorHandle.replace(/^@/, "")).toLowerCase(),
        author: r.authorName,
        likes: r.claps,
        comments: r.responses,
        community: r.publicationName?.trim() ?? "",
      };
    }
    case "Hacker News": {
      const r = news.parse(row);
      if (r.hnUrl !== "https://news.ycombinator.com/item?id=" + r.hnId)
        throw identityError();
      return {
        ...common,
        id: source + ":" + r.hnId,
        url: r.hnUrl,
        creator: source + ":" + r.author,
        author: r.author,
        title: r.title,
        body: r.body ?? "",
        likes: r.points,
        comments: r.commentCount,
        date: r.posted,
      };
    }
    case "Telegram": {
      const r = telegram.parse(row),
        m = /^https:\/\/t\.me\/([a-zA-Z][\w]{3,31})\/(\d+)\/?$/.exec(r.postUrl);
      if (
        !m ||
        m[2] !== r.postId ||
        m[1].toLowerCase() !== r.channelHandle.toLowerCase()
      )
        throw identityError();
      const creator = source + ":" + m[1].toLowerCase();
      return {
        ...common,
        id: creator + ":" + m[2],
        url: r.postUrl,
        creator,
        author: "@" + m[1],
        community: r.channelTitle || "",
        body: r.text,
        likes: r.reactions,
        views: r.viewsApprox,
        date: r.postedAt,
      };
    }
  }
}
