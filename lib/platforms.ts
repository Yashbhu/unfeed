// The connector catalog is independent of current coverage. UI and ingestion
// use the same names. Only the explicit worker can initiate a paid run.
export const defaultSources = ["X", "Reddit", "YouTube"] as const;
export const paidSources = [
  ...defaultSources,
  "Instagram",
  "Substack",
  "Medium",
  "TikTok",
  "LinkedIn",
  "Threads",
  "Hacker News",
  "Telegram",
  "Facebook",
  "Pinterest",
  "Lemon8",
  "Rumble",
  "Naver",
  "GitHub",
  "Google News",
  "News",
  "Crypto News",
  "Bilibili",
  "Douyin",
  "Kuaishou",
  "Pipixia",
  "Weibo",
  "WeChat",
  "Xigua",
  "Youku",
] as const;
export const archives = [
  "Art Institute of Chicago",
  "Wikimedia Commons",
] as const;
// Native connectors have no paid fallback, even if a reader selects every source.
export const federation = ["Mastodon", "PeerTube"] as const;
export const directOnly = [...federation, ...archives] as const;
export const sources = [...paidSources, ...directOnly] as const;
export type PaidSource = (typeof paidSources)[number];
export type Source = (typeof sources)[number];

interface Connector {
  endpoint: string;
  label: string;
  color: string;
  field: string;
  limit?: string;
  array?: boolean;
  mode?: string;
  singleMode?: boolean;
  includeDomains?: string[];
  price: number; // microdollars per row
  fee: number; // maximum flat fee, also reserved for empty results
  required: string[];
}
export const platforms: Record<PaidSource, Connector> = {
  X: {
    required: ["tweetId", "tweetUrl", "tweetText", "postedDate", "author"],
    endpoint: "twitter/tweets",
    label: "𝕏",
    color: "#15151a",
    field: "query",
    mode: "search",
    price: 400,
    fee: 3000,
  },
  Reddit: {
    required: [
      "redditUrl",
      "redditId",
      "title",
      "subreddit",
      "author",
      "posted",
      "over18",
    ],
    endpoint: "reddit/posts",
    label: "r/",
    color: "#e74410",
    field: "keyword",
    mode: "default",
    price: 5000,
    fee: 500,
  },
  YouTube: {
    required: ["videoUrl", "title", "channel", "channelId", "published"],
    endpoint: "youtube/videos",
    label: "▶",
    color: "#e40028",
    field: "query",
    mode: "search",
    price: 500,
    fee: 0,
  },
  Instagram: {
    endpoint: "instagram/posts",
    label: "◎",
    color: "#bd2166",
    field: "hashtags",
    mode: "hashtag",
    price: 2000,
    fee: 3000,
    required: [
      "postUrl",
      "caption",
      "authorUsername",
      "posted",
      "authorProfileUrl",
    ],
  },
  TikTok: {
    endpoint: "tiktok/posts",
    label: "♪",
    color: "#15151a",
    field: "searchQueries",
    limit: "resultsPerPage",
    mode: "keyword",
    price: 2000,
    fee: 0,
    required: ["postUrl", "caption", "author", "postedDate"],
  },
  // The public description lists the flat fee twice. Reserve both, accept
  // only a single documented flat keyword mode at 1000 microdollars.
  LinkedIn: {
    endpoint: "linkedin/posts",
    label: "in",
    color: "#0a66c2",
    field: "queries",
    price: 2000,
    fee: 2000,
    required: [
      "postId",
      "postUrl",
      "postText",
      "authorName",
      "authorUrl",
      "postedDate",
    ],
  },
  Threads: {
    endpoint: "threads/posts",
    label: "@",
    color: "#161519",
    field: "queries",
    array: true,
    price: 2500,
    fee: 0,
    required: ["postUrl", "text", "authorUsername", "posted"],
  },
  Medium: {
    endpoint: "medium/posts",
    label: "M",
    color: "#1d1d1c",
    field: "queries",
    array: true,
    price: 2000,
    fee: 0,
    required: [
      "postId",
      "postUrl",
      "title",
      "authorName",
      "authorHandle",
      "memberOnly",
      "postedDate",
    ],
  },
  "Hacker News": {
    singleMode: true,
    endpoint: "hackernews/stories",
    label: "Y",
    color: "#bd4800",
    field: "query",
    price: 10000,
    fee: 0,
    required: ["hnId", "hnUrl", "title", "author", "posted"],
  },
  Telegram: {
    singleMode: true,
    endpoint: "telegram/search",
    label: "➤",
    color: "#0076aa",
    field: "queries",
    array: true,
    price: 6500,
    fee: 0,
    required: ["postId", "postUrl", "channelHandle", "postedAt", "text"],
  },
  Substack: {
    endpoint: "web/search",
    label: "S",
    color: "#e65217",
    field: "query",
    price: 1000,
    fee: 0,
    required: ["url", "domain", "title", "publishedDate"],
    array: true,
    singleMode: true,
    includeDomains: ["substack.com"],
  },
  Facebook: {
    endpoint: "facebook/posts-search",
    label: "f",
    color: "#1656cc",
    field: "queries",
    price: 5000,
    fee: 0,
    required: ["postId", "postUrl", "text", "author", "postedAt"],
    array: true,
    singleMode: true,
  },
  Pinterest: {
    endpoint: "pinterest/posts",
    label: "P",
    color: "#be0022",
    field: "query",
    price: 3500,
    fee: 0,
    required: [
      "pinUrl",
      "pinId",
      "title",
      "description",
      "altText",
      "pinner",
      "created",
    ],
    mode: "search",
  },
  Lemon8: {
    endpoint: "lemon8/posts",
    label: "8",
    color: "#626100",
    field: "queries",
    price: 4500,
    fee: 0,
    required: [
      "postUrl",
      "postId",
      "title",
      "caption",
      "posted",
      "authorUsername",
    ],
    array: true,
    mode: "search",
  },
  Rumble: {
    endpoint: "rumble/videos",
    label: "R",
    color: "#327316",
    field: "queries",
    price: 3000,
    fee: 0,
    required: [
      "videoId",
      "videoUrl",
      "title",
      "channel",
      "channelId",
      "published",
    ],
    array: true,
    mode: "search",
  },
  Naver: {
    endpoint: "naver/blogs",
    label: "N",
    color: "#08713f",
    field: "queries",
    price: 3000,
    fee: 0,
    required: ["postUrl", "postId", "blogId", "title", "authorName", "posted"],
    array: true,
    singleMode: true,
  },
  GitHub: {
    endpoint: "github/repositories",
    label: "GH",
    color: "#25262a",
    field: "query",
    price: 1500,
    fee: 0,
    required: ["repoId", "fullName", "owner", "url", "createdAt"],
    singleMode: true,
  },
  "Google News": {
    endpoint: "google/news",
    label: "G",
    color: "#2651bf",
    field: "query",
    price: 2000,
    fee: 0,
    required: ["title", "source", "articleUrl", "publishedAt"],
    singleMode: true,
  },
  News: {
    endpoint: "news/mentions",
    label: "N",
    color: "#263653",
    field: "query",
    price: 4500,
    fee: 0,
    required: ["title", "url", "siteName", "publishedAt"],
    array: true,
    singleMode: true,
  },
  "Crypto News": {
    endpoint: "crypto/news",
    label: "C",
    color: "#855219",
    field: "query",
    price: 4500,
    fee: 0,
    required: ["articleId", "title", "source", "url", "publishedAt"],
    mode: "search",
  },
  Bilibili: {
    endpoint: "bilibili/posts",
    label: "B",
    color: "#b82065",
    field: "queries",
    price: 10500,
    fee: 0,
    required: [
      "videoUrl",
      "bvid",
      "title",
      "channel",
      "channelId",
      "published",
      "isPaid",
    ],
    array: true,
    mode: "search",
  },
  Douyin: {
    endpoint: "douyin/search",
    label: "D",
    color: "#1a1a2b",
    field: "queries",
    price: 6500,
    fee: 0,
    required: ["postUrl", "caption", "author", "postedDate", "isAd"],
    array: true,
    singleMode: true,
  },
  Kuaishou: {
    endpoint: "kuaishou/posts",
    label: "K",
    color: "#cb4324",
    field: "queries",
    price: 10000,
    fee: 0,
    required: ["postId", "postUrl", "caption", "author", "postedDate"],
    array: true,
    singleMode: true,
  },
  Pipixia: {
    endpoint: "pipixia/posts",
    label: "PP",
    color: "#bd2d48",
    field: "queries",
    price: 6500,
    fee: 0,
    required: ["postId", "postUrl", "caption", "author", "postedDate"],
    array: true,
    singleMode: true,
  },
  Weibo: {
    endpoint: "weibo/posts",
    label: "W",
    color: "#b33a14",
    field: "query",
    price: 21000,
    fee: 0,
    required: ["postUrl", "postId", "authorId", "authorName", "text", "posted"],
    array: true,
    mode: "search",
  },
  WeChat: {
    endpoint: "wechat/articles",
    label: "微",
    color: "#14773c",
    field: "queries",
    price: 4500,
    fee: 0,
    required: ["articleUrl", "title", "accountId", "publishedAt", "isPaid"],
    array: true,
    singleMode: true,
  },
  Xigua: {
    endpoint: "xigua/posts",
    label: "西",
    color: "#ce1c42",
    field: "queries",
    price: 2000,
    fee: 0,
    required: ["postUrl", "title", "author", "postedDate"],
    array: true,
    singleMode: true,
  },
  Youku: {
    endpoint: "youku/videos",
    label: "Y",
    color: "#006599",
    field: "queries",
    price: 12500,
    fee: 0,
    required: [
      "videoUrl",
      "videoId",
      "title",
      "channel",
      "channelId",
      "published",
      "paid",
    ],
    array: true,
    singleMode: true,
  },
};
export const branding = {
  ...platforms,
  Mastodon: { label: "m", color: "#5341b8" },
  PeerTube: { label: "▶", color: "#b84e10" },
  "Art Institute of Chicago": { label: "A", color: "#96243b" },
  "Wikimedia Commons": { label: "W", color: "#146984" },
};
export function paidConnector(s: Source) {
  if (!Object.hasOwn(platforms, s)) throw Error("No paid connector");
  return platforms[s as PaidSource];
}
export const endpoint = Object.fromEntries(
  paidSources.map((s) => [s, platforms[s].endpoint]),
) as Record<PaidSource, string>;
export function postImage(p: { source: Source; id: string }) {
  const id =
    p.source === "YouTube" && /^YouTube:([A-Za-z0-9_-]{11})$/.exec(p.id)?.[1];
  return id ? "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg" : undefined;
}

export type Coverage = { source: string; total: number; fetched: string };
export function availableSources(coverage: Coverage[]) {
  return sources.filter((source) =>
    coverage.some((r) => r.source === source && r.total > 0),
  );
}
export function describeSources(list: readonly Source[]) {
  return new Intl.ListFormat("en").format(list);
}
