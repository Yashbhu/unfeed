import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sharedPicks, sharedSubjects } from "../../lib/shared-picks";
import { pickPath, pickTitle } from "../../lib/pick-link";
import { absolute } from "../../lib/indexing";
import { DarkMode } from "../dark-mode";
import { ArrowUpRight } from "lucide-react";
import { MakeVersion } from "./version";

type Props = { searchParams: Promise<{ p?: string | string[] }> };
const resolve = cache(async (params: Props["searchParams"]) => {
  const { p } = await params;
  return sharedPicks(typeof p === "string" ? [p] : p);
});
export async function generateMetadata({
  searchParams,
}: Props): Promise<Metadata> {
  const picks = await resolve(searchParams);
  const robots = { index: false, follow: false };
  if (!picks.length) return { title: "Picks unavailable · Unfeed", robots };
  const title = pickTitle(picks.length) + " · Unfeed";
  const description = picks[0].headline.slice(0, 150);
  const ids = picks.map((p) => p.id);
  const images = [
    {
      url: absolute(pickPath(ids, true)),
      width: 1200,
      height: 630,
      alt: title,
    },
  ];
  return {
    title,
    description,
    robots,
    referrer: "no-referrer",
    openGraph: { title, description, images, url: absolute(pickPath(ids)) },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
export default async function Picks({ searchParams }: Props) {
  const picks = await resolve(searchParams);
  if (!picks.length) notFound();
  const subjects = sharedSubjects(picks);
  return (
    <main className="pickedPage">
      <header>
        <a href="/">unfeed.</a>
        <DarkMode compact />
      </header>
      <article>
        <div className="pickedTop">
          <h1>{pickTitle(picks.length)}</h1>
          <img alt="" src="/icon.svg" width="78" height="78" />
        </div>
        <ol>
          {picks.map((p) => (
            <li key={p.id}>
              <a href={p.url} rel="noreferrer" target="_blank">
                <span>
                  <small>
                    {p.source}
                    {p.author && p.author !== p.source && (
                      <bdi> · {p.author}</bdi>
                    )}
                  </small>
                  <strong dir="auto">{p.headline}</strong>
                </span>
                <ArrowUpRight aria-hidden />
              </a>
            </li>
          ))}
        </ol>
        <MakeVersion subjects={subjects} />
      </article>
    </main>
  );
}
