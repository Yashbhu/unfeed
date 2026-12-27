import { publishers, sqlPattern } from "./web-sources";
// This registry is the only source of upstream addresses. No user-supplied
// topics, feed URLs or personal identifiers are sent to these endpoints.
export const publicFeeds = {
  GitHub: {
    urls: ["https://api.github.com/search/repositories"],
    link: /^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/,
  },
  Medium: {
    urls: [
      "https://medium.com/feed/tag/design",
      "https://medium.com/feed/tag/technology",
    ],
    link: /^https:\/\/medium\.com\/@[\w.-]+\/[\w.%-]+-[0-9a-f]{12}$/,
  },
  Substack: {
    urls: ["https://garymarcus.substack.com/feed"],
    link: /^https:\/\/garymarcus\.substack\.com\/p\/[a-z0-9][a-z0-9-]*$/,
  },
  "Google News": {
    urls: ["https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en"],
    link: /^https:\/\/news\.google\.com\/rss\/articles\/[a-zA-Z0-9_-]+$/,
  },
  News: {
    urls: publishers.map((s) => s.feed),
    link: new RegExp(publishers.map((s) => s.link.source).join("|")),
  },
  "Crypto News": {
    urls: ["https://blog.ethereum.org/en/feed.xml"],
    link: /^https:\/\/blog\.ethereum\.org\/en\/[0-9]{4}\/[0-9]{2}\/[0-9]{2}\/[a-zA-Z0-9_-]+$/,
  },
} as const;
export type PublicSource = keyof typeof publicFeeds;
export const publicSources = Object.keys(publicFeeds) as PublicSource[];

// Recheck feed identity and the canonical ID when reading a receipt. Only
// constants from the registry above enter this expression.
const literal = (s: string) => "'" + s.replaceAll("'", "''") + "'";
export const publicReceipt = String.raw`r.provider='public-feed' and r.reserved=0 and r.charged=0
 and r.job ~ '^feed:[a-f0-9]{64}$'
 and p.data->>'source'=p.source and p.data->>'id'=p.id
 and case p.source
   when 'GitHub' then p.id ~ '^GitHub:[1-9][0-9]*$' and p.data->>'url'='https://github.com/'||(p.data->>'title')
   when 'Medium' then p.id='Medium:'||right(p.data->>'url',12)
   else p.id=p.source||':'||left(encode(sha256(convert_to(p.data->>'url','UTF8')),'hex'),32)
 end and (
 ${publicSources
   .map((source) => {
     if (source === "News")
       return (
         "(p.source='News' and (" +
         publishers
           .map(
             (d) =>
               "(r.query=" +
               literal(d.feed) +
               " and p.data->>'url' ~ " +
               literal(sqlPattern(d.link)) +
               ")",
           )
           .join(" or ") +
         "))"
       );
     const feed = publicFeeds[source];
     return `(p.source=${literal(source)} and r.query in (${feed.urls.map(literal).join(",")}) and p.data->>'url' ~ ${literal(feed.link.source.replaceAll("\\/", "/"))})`;
   })
   .join(" or ")} )`;
