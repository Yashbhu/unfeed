import type { MetadataRoute } from "next";
import { absolute } from "../lib/indexing";
export default function robots(): MetadataRoute.Robots {
  // Search and answer crawlers see the same pages. Allow them to read noindex on private UI.
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/api$", "/auth/"],
    },
    sitemap: absolute("/sitemap.xml"),
  };
}
