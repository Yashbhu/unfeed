import type { MetadataRoute } from "next";
import { absolute, publicFeedPaths } from "../lib/indexing";
import { catalogPath } from "../lib/public-pages";
import { guides } from "../lib/guides";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const feeds = await publicFeedPaths();
  return [
    "/",
    catalogPath,
    "/guides",
    ...guides.map((g) => "/guides/" + g.slug),
    "/privacy",
    ...feeds,
  ].map((path) => ({ url: absolute(path) }));
}
