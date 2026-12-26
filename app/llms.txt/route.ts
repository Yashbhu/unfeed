import { absolute } from "../../lib/indexing";
import { about, catalogPath } from "../../lib/public-pages";
import { guides } from "../../lib/guides";
export const dynamic = "force-static";
export function GET() {
  const link = (label: string, path: string) =>
    "- [" + label + "](" + absolute(path) + ")";
  const doc = [
    "# Unfeed",
    "",
    "> " + about,
    "",
    "## Start here",
    "",
    link("Unfeed", "/"),
    link("Public feed marketplace", catalogPath),
    link("Common questions", "/#questions"),
    "",
    "## Guides",
    "",
    ...guides.map((g) => link(g.title, "/guides/" + g.slug)),
    "",
    "## Site information",
    "",
    link("Privacy", "/privacy"),
    link("Current public pages", "/sitemap.xml"),
    "",
  ].join("\n");
  return new Response(doc, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Robots-Tag": "noindex",
    },
  });
}
