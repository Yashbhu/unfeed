import { tuningSchema } from "./tuning";
import { stickerNames } from "./stickers";
import { z } from "zod";
import { formats } from "./media";
import { sources } from "./platforms";
export const signals = [
  "Relevance",
  "Freshness",
  "Affinity",
  "Quality",
  "Engagement",
] as const;
const terms = z.array(z.string().trim().min(1).max(50)).max(12);
const slider = z.number().int().min(0).max(100);
export const character = z.enum(["Peek", "Phones", "Cat", "Skate", "Off"]);
const unit = z.number().int().min(0).max(12);
const cell = z
  .tuple([unit, unit, unit, unit])
  .refine(
    ([x, y, w, h]) =>
      x + w <= 12 && y + h <= 12 && ((!w && !h) || (w >= 2 && h >= 2)),
  );
const canvas = z
  .object({
    Library: cell,
    Feeds: cell,
    Controls: cell,
    Mascot: cell,
    Stream: cell,
  })
  .refine(
    (c) =>
      c.Stream[2] >= 4 &&
      Object.values(c).every(
        ([x, y, w, h], i, a) =>
          !w ||
          a.every(
            ([u, v, m, n], j) =>
              i === j ||
              !m ||
              x + w <= u ||
              u + m <= x ||
              y + h <= v ||
              v + n <= y,
          ),
      ),
  );
export const theme = z.object({
  paperTint: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  tint: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  mascotHeight: z.number().int().min(120).max(420).optional(),
  mascotWidth: z.number().int().min(72).max(260).optional(),
  canvas: canvas.optional(),
  skin: z
    .enum([
      "Butter",
      "Mixtape",
      "Blueprint",
      "Journal",
      "Carbon",
      "Porcelain",
      "Paper",
    ])
    .transform((v) =>
      v === "Blueprint"
        ? "Carbon"
        : v === "Journal" || v === "Porcelain"
          ? "Paper"
          : v,
    )
    .optional(),
  paper: z.enum(["cream", "white", "mint", "rose"]),
  accent: z.enum(["butter", "pink", "lilac", "lime", "sky"]),
  density: z.enum(["airy", "compact"]),
  type: z.enum(["sans", "serif"]),
  mascot: z.boolean(),
  character: character.optional(),
  layout: z
    .enum(["classic", "wide", "masonry", "board"])
    .transform((v) => (v === "board" ? "classic" : v)),
  panels: z
    .object({
      library: z.number().int().min(12).max(26),
      tools: z.number().int().min(18).max(32),
      text: z.number().int().min(80).max(140),
      media: z.number().int().min(45).max(100),
      flip: z.boolean(),
    })
    .optional(),
  decals: z
    .array(
      z.object({
        kind: z.enum(stickerNames),
        auto: z.boolean().optional(),
        x: slider,
        y: slider,
        size: z.number().int().min(44).max(170),
        angle: z.number().int().min(-90).max(90),
      }),
    )
    .max(10)
    .optional(),
  sticker: z.enum(["none", "star", "heart", "cherry"]).optional(),
});
export type Theme = z.infer<typeof theme>;
export const original: Theme = {
  paper: "cream",
  accent: "butter",
  density: "airy",
  type: "sans",
  mascot: true,
  layout: "classic",
};
export const defaultHomeHours = 168;
export const postAge = z.union([
  z.literal(0),
  z.literal(24),
  z.literal(168),
  z.literal(720),
]);
export type PostAge = z.infer<typeof postAge>;
export const preferences = z.object({
  topicSearch: z.boolean().optional(),
  homeHours: postAge.optional(),
  qualityOnly: z.boolean().optional(),
  tuning: tuningSchema.optional(),
  language: z
    .string()
    .regex(/^(all|[a-z]{2})$/)
    .optional(),
  pins: theme.shape.decals,
  stickers: z.array(z.enum(stickerNames)).max(stickerNames.length).optional(),
  styleRevision: z.uuid().optional(),
  interests: terms,
  muted: terms,
  platforms: z
    .array(z.enum(sources))
    .min(1)
    .max(sources.length)
    .refine((v) => new Set(v).size === v.length)
    .optional(),
  paused: z.boolean().optional(),
  influence: z.enum(["light", "balanced", "strong"]).optional(),
  theme: theme.optional(),
  listed: z.boolean().optional(),
  hideSuggestions: z.boolean().optional(),
  publicTopics: terms.optional(),
});
export type Pref = z.infer<typeof preferences>;
export const coverPresets = [0, 1, 2, 3, 4, 5, 6] as const;
export const schema = z.object({
  topicSearch: z.boolean().optional(),
  name: z.string().trim().min(1).max(55),
  description: z.string().trim().max(160),
  topics: terms.max(8),
  required: terms.default([]),
  format: z.enum(formats).optional(),
  windowHours: postAge.default(0),
  exclude: terms,
  sources: z
    .array(z.enum(sources))
    .min(1)
    .max(sources.length)
    .refine((v) => new Set(v).size === v.length),
  weights: z
    .tuple([slider, slider, slider, slider, slider])
    .refine((a) => a.some(Boolean)),
  diversity: slider,
  art: z
    .number()
    .int()
    .min(0)
    .max(coverPresets.length - 1),
  cover: z.uuid().optional(),
  strict: z.boolean(),
  theme: theme.optional(),
});
export type Config = z.infer<typeof schema>;
export type Algo = {
  blendWith?: string;
  blendTopics?: { mine: string[]; theirs: string[] };
  picks?: import("./conversation").BlendPick[];
  matchingSources?: string[];
  collection: boolean;
  catalogRank?: number | null;
  updatedAt: number;
  id: string;
  config: Config;
  mine: boolean;
  public: boolean;
  following: boolean;
  followers: number;
  curator: string | null;
  parent: string | null;
  revision: number;
};
export const base: Config = {
  name: "",
  description: "",
  topics: [],
  required: [],
  windowHours: 0,
  exclude: [],
  sources: [...sources],
  weights: [47, 18, 15, 12, 8],
  diversity: 65,
  art: 0,
  strict: false,
};
export function coverUrl(c: Pick<Config, "art" | "cover">) {
  return c.cover ? "/api/covers?id=" + c.cover : "/" + c.art + ".svg";
}

// Normalize the legacy heading ornament exactly once when a style is applied.
export function readerStyle(pref?: Pref, shared?: Theme): Theme {
  const skin = pref?.theme ?? shared ?? original;
  const { sticker, ...rest } = skin;
  const decals = pref?.pins ?? skin.decals ?? [];
  if (!sticker || sticker === "none" || decals.length >= 10)
    return { ...rest, decals };
  const kind = ({ star: "Star", cherry: "Cherries", heart: "Heart" } as const)[
    sticker
  ];
  return {
    ...rest,
    decals: [...decals, { kind, x: 92, y: 3, size: 70, angle: 9 }],
  };
}
