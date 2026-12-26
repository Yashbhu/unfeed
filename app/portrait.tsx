import { useState } from "react";
import { Art } from "./decals";
import { photoUrl, tints, type Card } from "../lib/profile";

export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (
    words.length > 1
      ? Array.from(words[0])[0] + Array.from(words.at(-1)!)[0]
      : Array.from(words[0] ?? "?")[0]
  ).toUpperCase();
}

export function Portrait({
  handle,
  card,
  preview,
}: {
  handle: string;
  card?: Card | null;
  preview?: string;
}) {
  const [missing, mark] = useState("");
  const url = preview || (card?.photo && photoUrl(card.photo));
  return (
    <span
      aria-hidden
      className="portrait"
      style={{ backgroundColor: card ? tints[card.tint] : undefined }}
    >
      {url && missing !== url ? (
        <img src={url} onError={() => mark(url)} alt="" draggable={false} />
      ) : card?.sticker ? (
        <Art kind={card.sticker} />
      ) : (
        initials(card?.name || handle)
      )}
    </span>
  );
}
