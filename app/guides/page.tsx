import { absolute, meta, crumbTrail } from "../../lib/indexing";
import { guides, guideIntro, guideTitle } from "../../lib/guides";
import { JsonLd } from "../json-ld";
import { Handbook, Contents } from "./shell";
export const metadata = meta("/guides", guideTitle, guideIntro, "guides");
export default function Guides() {
  return (
    <Handbook>
      <JsonLd
        nodes={[
          {
            "@type": "CollectionPage",
            url: absolute("/guides"),
            name: guideTitle,
            description: guideIntro,
            mainEntity: {
              "@type": "ItemList",
              itemListElement: guides.map((g, i) => ({
                "@type": "ListItem",
                position: i + 1,
                url: absolute("/guides/" + g.slug),
                name: g.label,
              })),
            },
          },
          crumbTrail([
            { name: "Unfeed", path: "/" },
            { name: "Guides", path: "/guides" },
          ]),
        ]}
      />
      <div className="bookLead">
        <h1>How Unfeed works.</h1>
        <p>{guideIntro}</p>
      </div>
      <Contents />
    </Handbook>
  );
}
