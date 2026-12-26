import { Art } from "./decals";
import { type Algo, coverUrl } from "../lib/model";
import { type StickerName } from "../lib/stickers";

const stamps: StickerName[] = [
  "Skater",
  "Disco",
  "Ghost",
  "Flower",
  "Heart",
  "Headphones",
  "Lucky eight",
  "Bolt",
  "Butterfly",
  "Soda",
  "Cherries",
  "Mixtape",
  "Star",
  "Smile",
  "Cat nap",
];

// Catalog placement comes from the server, so a filter or sort never changes an icon.
export function FeedArt({
  feed,
  className,
}: {
  feed: Algo;
  className?: string;
}) {
  if (!feed.collection || feed.config.cover)
    return <img className={className} src={coverUrl(feed.config)} alt="" />;
  return (
    <span
      className={["collectionArt", className].filter(Boolean).join(" ")}
      aria-hidden="true"
    >
      <Art
        kind={stamps[(feed.catalogRank ?? feed.config.art) % stamps.length]}
      />
    </span>
  );
}
