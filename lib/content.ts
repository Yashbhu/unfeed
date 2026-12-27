import { z } from "zod";
import { sources, type Source } from "./platforms";
import { readMedia, type Media } from "./media";
import { publication } from "./publications";
import { additional } from "./additional";
export { sources, defaultSources, endpoint, type Source } from "./platforms";
const string = z.string().trim().min(1);
const count = z.coerce.number().int().nonnegative().nullish();
export { availableSources, describeSources, type Coverage } from "./platforms";
const social = z.object({
  postUrl: string,
  caption: string,
  likes: count,
  comments: count,
  shares: count,
  views: count,
});
const schemas = {
  Instagram: social.extend({
    posted: string,
    authorUsername: string.regex(/^[a-zA-Z0-9_.]{1,30}$/),
    authorProfileUrl: string,
    authorName: z.string().nullish(),
  }),
  TikTok: social.extend({
    postedDate: string,
    videoId: string.nullish(),
    author: z.object({
      private: z.literal(false),
      profileUrl: string,
      displayName: z.string().nullish(),
    }),
  }),
  X: z.object({
    tweetUrl: string,
    tweetId: string,
    tweetText: string,
    postedDate: string,
    author: z.object({ handle: string, name: string }),
    likes: count,
    replies: count,
    retweets: count,
  }),
  Reddit: z.object({
    redditUrl: string,
    redditId: string,
    title: string,
    body: z.string().nullish(),
    author: string,
    posted: string,
    subreddit: string,
    over18: z.literal(false),
    upvotes: z.coerce.number().int(),
    commentCount: count,
  }),
  YouTube: z.object({
    videoUrl: string,
    title: string,
    channel: string,
    channelId: string,
    published: string,
    likes: count,
    comments: count,
    views: count,
  }),
};
export type Post = {
  dateBasis?: "discovered";
  media?: Media;
  id: string;
  source: Source;
  url: string;
  title: string;
  body: string;
  author: string;
  creator: string;
  community: string;
  likes: number;
  comments: number;
  shares: number;
  views: number;
  date: string;
};
export function normalize(source: Source, row: unknown): Post {
  let p = { source, community: "", body: "", title: "", shares: 0, views: 0 };
  let post: Post;
  if (source === "X") {
    const r = schemas.X.parse(row);
    const m =
      /^https:\/\/(?:www\.)?(?:twitter|x)\.com\/(\w{1,15})\/status\/(\d{1,22})\/?$/.exec(
        r.tweetUrl,
      );
    if (
      !m ||
      m[2] !== r.tweetId ||
      m[1].toLowerCase() !== r.author.handle.toLowerCase()
    )
      throw Error("X identity mismatch");
    post = {
      ...p,
      id: "X:" + r.tweetId,
      url: "https://x.com/" + m[1] + "/status/" + m[2],
      body: r.tweetText,
      author: r.author.name,
      creator: "@" + m[1].toLowerCase(),
      likes: r.likes ?? 0,
      comments: r.replies ?? 0,
      shares: r.retweets ?? 0,
      date: r.postedDate,
    };
  } else if (source === "Reddit") {
    const r = schemas.Reddit.parse(row);
    const m =
      /^https:\/\/(?:www\.)?reddit\.com\/r\/(\w+)\/comments\/([a-z0-9]+)(?:\/|$)/i.exec(
        r.redditUrl,
      );
    if (
      !m ||
      m[2] !== r.redditId.replace(/^t3_/, "") ||
      m[1].toLowerCase() !== r.subreddit.toLowerCase()
    )
      throw Error("Reddit identity mismatch");
    post = {
      ...p,
      id: "Reddit:" + m[2],
      url: m[0],
      title: r.title,
      body: r.body ?? "",
      author: "u/" + r.author,
      creator: "u/" + r.author.toLowerCase(),
      community: "r/" + r.subreddit,
      likes: Math.max(0, r.upvotes),
      comments: r.commentCount ?? 0,
      date: r.posted,
    };
  } else if (source === "Instagram") {
    const r = schemas.Instagram.parse(row);
    const m =
      /^https:\/\/(?:www\.)?instagram\.com\/(p|reel)\/([A-Za-z0-9_-]{5,32})\/?$/.exec(
        r.postUrl,
      );
    const author =
      /^https:\/\/(?:www\.)?instagram\.com\/([a-z0-9_.]+)\/?$/i.exec(
        r.authorProfileUrl,
      );
    if (
      !m ||
      !author ||
      author[1].toLowerCase() !== r.authorUsername.toLowerCase()
    )
      throw Error("Instagram identity mismatch");
    post = {
      ...p,
      id: source + ":" + m[2],
      url: "https://www.instagram.com/" + m[1] + "/" + m[2] + "/",
      author: r.authorName?.trim() || "@" + r.authorUsername,
      creator: source + ":@" + r.authorUsername.toLowerCase(),
      body: r.caption,
      likes: r.likes ?? 0,
      comments: r.comments ?? 0,
      shares: r.shares ?? 0,
      views: r.views ?? 0,
      date: r.posted,
    };
  } else if (source === "TikTok") {
    const r = schemas.TikTok.parse(row);
    const m =
      /^https:\/\/www\.tiktok\.com\/@([\w.]{1,30})\/(video|photo)\/(\d{10,24})\/?$/.exec(
        r.postUrl,
      );
    if (
      !m ||
      (r.videoId && r.videoId !== m[3]) ||
      r.author.profileUrl.replace(/\/$/, "").toLowerCase() !==
        ("https://www.tiktok.com/@" + m[1]).toLowerCase()
    )
      throw Error("TikTok identity mismatch");
    post = {
      ...p,
      id: source + ":" + m[3],
      url: r.postUrl,
      author: r.author.displayName?.trim() || "@" + m[1],
      creator: source + ":@" + m[1].toLowerCase(),
      body: r.caption,
      likes: r.likes ?? 0,
      comments: r.comments ?? 0,
      shares: r.shares ?? 0,
      views: r.views ?? 0,
      date: r.postedDate,
    };
  } else if (source === "YouTube") {
    const r = schemas.YouTube.parse(row);
    const m =
      /^https:\/\/(?:www\.)?youtube\.com\/(?:watch\?v=|shorts\/)([\w-]{11})(?:[&?]|$)/.exec(
        r.videoUrl,
      );
    if (!m) throw Error("YouTube identity mismatch");
    post = {
      ...p,
      id: "YouTube:" + m[1],
      url: "https://www.youtube.com/watch?v=" + m[1],
      title: r.title,
      author: r.channel,
      creator: r.channelId,
      likes: r.likes ?? 0,
      comments: r.comments ?? 0,
      views: r.views ?? 0,
      date: r.published,
    };
  } else if (
    source === "Medium" ||
    source === "LinkedIn" ||
    source === "Hacker News" ||
    source === "Telegram" ||
    source === "Threads"
  ) {
    post = additional(source, row);
  } else {
    if (
      source === "Wikimedia Commons" ||
      source === "Art Institute of Chicago" ||
      source === "Mastodon" ||
      source === "PeerTube"
    )
      throw Error("Source requires public API evidence");
    post = publication(source, row);
    if (!post) throw Error("Unrecognized source");
  }
  if (
    !/^\d{4}-\d\d-\d\dT/.test(post.date) ||
    Date.parse(post.date) > Date.now() + 300000
  )
    throw Error("Invalid timestamp");
  const media = readMedia(source, row);
  return {
    ...post,
    ...(media ? { media } : {}),
    date: new Date(post.date).toISOString(),
    body: post.body.slice(0, 1800),
    title: post.title.slice(0, 450),
  };
}
