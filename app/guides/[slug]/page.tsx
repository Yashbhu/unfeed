import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { meta, absolute, crumbTrail } from "../../../lib/indexing";
import { guides } from "../../../lib/guides";
import { JsonLd } from "../../json-ld";
import { Handbook, Contents, Sketch } from "../shell";
import { Freshness } from "../freshness";
type Props = { params: Promise<{ slug: string }> };
export function generateStaticParams() {
  return guides.map((g) => ({ slug: g.slug }));
}
export const dynamicParams = false;
async function guide({ params }: Props) {
  const { slug } = await params;
  return guides.find((g) => g.slug === slug) ?? notFound();
}
export async function generateMetadata(p: Props) {
  const g = await guide(p);
  return meta("/guides/" + g.slug, g.title + " | Unfeed", g.intro, g.art, true);
}
export default async function ReadGuide(p: Props) {
  const g = await guide(p);
  const path = "/guides/" + g.slug;
  return (
    <Handbook article>
      <JsonLd
        nodes={[
          {
            "@type": "Article",
            headline: g.title,
            description: g.intro,
            inLanguage: "en",
            author: {
              "@type": "Organization",
              name: "Unfeed",
              url: absolute("/"),
            },
            mainEntityOfPage: absolute(path),
            image: absolute("/share/" + g.art),
          },
          crumbTrail([
            { name: "Unfeed", path: "/" },
            { name: "Guides", path: "/guides" },
            { name: g.label, path },
          ]),
        ]}
      />
      <article>
        <div className="bookLead illustrated">
          <div>
            <h1>{g.title}</h1>
            <p>{g.intro}</p>
          </div>
          <Sketch guide={g} />
        </div>
        <div className="lesson">
          <div>
            {g.sections.map((s, i) => (
              <section key={s.title}>
                <h2>
                  <span aria-hidden="true">{i + 1}</span>
                  {s.title}
                </h2>
                <p>{s.body}</p>
              </section>
            ))}
          </div>
          <aside>
            <h2>{g.exampleTitle}</h2>
            <p>{g.example}</p>
            {g.art === "rank" && <Freshness />}
            <a className="bookAction" href={g.href}>
              {g.action}
              <ArrowUpRight aria-hidden />
            </a>
          </aside>
        </div>
      </article>
      <Contents except={g} />
    </Handbook>
  );
}
