// Only operator-approved syndication feeds and publisher search endpoints.
// Never follow a URL found in an article, attachment, or user input.
export const publishers = [
  {
    host: "www.nasa.gov",
    feed: "https://www.nasa.gov/feed/",
    link: /^https:\/\/(science|www)\.nasa\.gov\/[a-zA-Z0-9_./%-]+$/,
    search: true,
  },
  {
    host: "globalvoices.org",
    feed: "https://globalvoices.org/feed/",
    link: /^https:\/\/globalvoices\.org\/[0-9]{4}\/[0-9]{2}\/[0-9]{2}\/[a-z0-9%-]+\/$/,
    search: true,
  },
  {
    host: "news.mongabay.com",
    feed: "https://news.mongabay.com/feed/",
    link: /^https:\/\/news\.mongabay\.com\/(short-article\/)?[0-9]{4}\/[0-9]{2}\/[a-z0-9%-]+\/$/,
    search: true,
  },
  {
    host: "publicdomainreview.org",
    feed: "https://publicdomainreview.org/rss.xml",
    link: /^https:\/\/publicdomainreview\.org\/(blog|collection|essay)\/[a-zA-Z0-9_./%-]+$/,
    search: false,
  },
  {
    host: "theconversation.com",
    feed: "https://theconversation.com/global/articles.atom",
    link: /^https:\/\/theconversation\.com\/[a-z0-9%-]+-[0-9]{4,10}$/,
    search: false,
  },
] as const;
export const searchable = publishers.filter((p) => p.search);
export function deskFor(name?: string) {
  return searchable.find((p) => p.host === name);
}
export const sqlPattern = (re: RegExp) => re.source.replaceAll("\\/", "/");
export function validateGuid(link: string, guid: string | undefined) {
  if (!guid) return false;
  const u = new URL(link);
  if (u.hostname === "theconversation.com")
    return (
      guid === "tag:theconversation.com,2011:article/" + link.split("-").at(-1)
    );
  if (guid === link) return true;
  if (u.hostname === "globalvoices.org")
    return /^https:\/\/globalvoices\.org\/\?p=[1-9]\d*$/.test(guid);
  if (u.hostname === "news.mongabay.com")
    return /^https:\/\/news\.mongabay\.com\/\?(post_type=short-article&)?p=[1-9]\d*$/.test(
      guid,
    );
  return false;
}
