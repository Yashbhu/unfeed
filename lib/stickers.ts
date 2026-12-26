export const stickerNames = [
  "Skater",
  "Heart",
  "Star",
  "Online",
  "Headphones",
  "Cherries",
  "Cat nap",
  "Mixtape",
  "Disco",
  "Soda",
  "Flower",
  "Ghost",
  "Butterfly",
  "Lucky eight",
  "Smile",
  "Bolt",
] as const;
export type StickerName = (typeof stickerNames)[number];
export const packs = {
  Unfeed: ["Skater", "Headphones", "Cat nap", "Online"],
  Arcade: ["Heart", "Ghost", "Lucky eight", "Bolt"],
  "After school": ["Star", "Mixtape", "Disco", "Soda"],
  "Sweet tooth": ["Cherries", "Flower", "Butterfly", "Smile"],
} satisfies Record<string, StickerName[]>;
export const starters: StickerName[] = ["Skater", "Star", "Heart", "Online"];
export function shelf(
  owned: StickerName[] = [],
  pins: { kind: StickerName }[] = [],
) {
  return [...new Set([...starters, ...owned, ...pins.map((p) => p.kind)])];
}
