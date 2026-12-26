import { z } from "zod";
import { stickerNames } from "./stickers";
import { handleSchema } from "./handle";
import { preferences } from "./model";

export const tints = {
  Butter: "#ffeb7c",
  Rose: "#ffb8d4",
  Orchid: "#cebaff",
  Mint: "#b1edce",
  Sky: "#acdafa",
  Peach: "#ffbb8b",
} as const;
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine(
      (value) =>
        !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value),
    );
export const details = z
  .object({
    name: text(40),
    bio: text(160),
    tint: z.enum(
      Object.keys(tints) as [keyof typeof tints, ...(keyof typeof tints)[]],
    ),
    sticker: z.enum(stickerNames).nullable(),
  })
  .strict();
export const profileInput = z
  .object({
    revision: z.uuid().nullable(),
    handle: handleSchema.optional(),
    details,
    photo: z.union([
      z.literal("keep"),
      z.literal("remove"),
      z
        .string()
        .min(16)
        .max(350000)
        .regex(/^[A-Za-z0-9+/]+={0,2}$/),
    ]),
    listed: z.boolean(),
    hideSuggestions: z.boolean(),
    publicTopics: preferences.shape.publicTopics.unwrap(),
  })
  .strict();
export type Card = z.infer<typeof details> & { photo: string | null };
export type MyCard = Card & { revision: string };
export const blankCard: Card = {
  name: "",
  bio: "",
  tint: "Butter",
  sticker: null,
  photo: null,
};
export const photoUrl = (id: string) =>
  "/api/profile?id=" + encodeURIComponent(id);
