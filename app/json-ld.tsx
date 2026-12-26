import { structured } from "../lib/indexing";
export function JsonLd({ nodes }: { nodes: object[] }) {
  if (!nodes.length) return null;
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: structured(nodes) }}
    />
  );
}
