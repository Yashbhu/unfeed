import { z } from "zod";
import type { Post } from "./content";
import { allowedImage } from "./media";
import type { archives } from "./platforms";

type Archive = (typeof archives)[number];

export function archiveURL(source: Archive, term: string, cursor?: string) {
  const commons = source === "Wikimedia Commons";
  const u = new URL(
    commons
      ? "https://commons.wikimedia.org/w/api.php"
      : "https://api.artic.edu/api/v1/artworks/search",
  );
  u.search = (
    commons
      ? new URLSearchParams({
          action: "query",
          format: "json",
          formatversion: "2",
          generator: "search",
          gsrnamespace: "6",
          gsrsearch:
            'intitle:"' + term + '" filetype:bitmap hastemplate:CC-zero',
          gsrlimit: "25",
          prop: "imageinfo",
          iiprop: "url|extmetadata|mime|size",
          iiurlwidth: "640",
          maxlag: "5",
          iiextmetadatafilter: "LicenseShortName|LicenseUrl|Restrictions",
        })
      : new URLSearchParams({
          q: term,
          "query[term][is_public_domain]": "true",
          limit: "25",
          fields:
            "id,title,artist_title,date_display,image_id,is_public_domain,subject_titles,classification_title,artwork_type_title,thumbnail",
        })
  ).toString();
  if (cursor) u.searchParams.set(commons ? "gsroffset" : "page", cursor);
  return u;
}
const id = z.number().int().positive().safe();
const title = z
  .string()
  .trim()
  .min(2)
  .max(350)
  .regex(/^[^<>\u0000-\u001f]+$/);
const file = z.object({
  pageid: id,
  ns: z.literal(6),
  title,
  imagerepository: z.literal("local"),
  imageinfo: z
    .array(
      z.object({
        thumburl: z.string(),
        mime: z.enum(["image/jpeg", "image/png", "image/webp"]),
        extmetadata: z.object({
          LicenseShortName: z.object({ value: z.literal("CC0") }),
          LicenseUrl: z.object({
            value: z
              .string()
              .regex(
                /^https?:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0\/(?:deed\.[a-z-]+)?$/i,
              ),
          }),
          Restrictions: z.object({ value: z.literal("") }).optional(),
        }),
      }),
    )
    .length(1),
});
const piece = z.object({
  id,
  title,
  is_public_domain: z.literal(true),
  image_id: z.string().regex(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/),
  artist_title: z.string().nullish(),
  date_display: z.string().nullish(),
  subject_titles: z.array(z.string()).nullish(),
  artwork_type_title: z.string().nullish(),
  classification_title: z.string().nullish(),
  thumbnail: z.object({ alt_text: z.string().nullish() }).nullish(),
});
const sensitive =
  /\b(nud[ei]\w*|genital\w*|erotic\w*|sex\w*|gore|porn\w*|explicit|naked|corpse\w*|nsfw)\b/i;
export function archiveItems(
  source: Archive,
  envelope: unknown,
  now: number,
): Post[] {
  const commons = source === "Wikimedia Commons";
  const list = z.array(z.unknown()).max(25);
  const rows = commons
    ? (z
        .object({
          batchcomplete: z.literal(true),
          query: z.object({ pages: list }).optional(),
        })
        .parse(envelope).query?.pages ?? [])
    : z.object({ data: list }).parse(envelope).data;
  const base = {
    source,
    likes: 0,
    shares: 0,
    views: 0,
    comments: 0,
    dateBasis: "discovered" as const,
    date: new Date(now).toISOString(),
    community: "",
  };
  const out: Post[] = [];
  for (const row of rows) {
    if (commons) {
      const checked = file.safeParse(row);
      if (!checked.success) continue;
      const p = checked.data;
      const title = p.title
        .replace(/^File:/, "")
        .replace(/\.(jpg|jpeg|png|webp)$/i, "")
        .replaceAll("_", " ");
      if (
        !p.title.startsWith("File:") ||
        !title.trim() ||
        sensitive.test(title)
      )
        continue;
      const url = p.imageinfo[0].thumburl;
      if (
        !allowedImage(source, url) ||
        !/^https:\/\/(thumb|upload)\.wikimedia\.org\/wikipedia\/commons\/thumb\/[a-f0-9]\/[a-f0-9]{2}\//.test(
          url,
        )
      )
        continue;
      out.push({
        ...base,
        id: source + ":" + p.pageid,
        url: "https://commons.wikimedia.org/?curid=" + p.pageid,
        author: "Wikimedia Commons",
        creator: source,
        title,
        body: "CC0",
        media: { kind: "photo", images: [url], alt: title },
      });
    } else {
      const checked = piece.safeParse(row);
      if (!checked.success) continue;
      const p = checked.data;
      if (
        sensitive.test(
          [p.title, p.thumbnail?.alt_text, ...(p.subject_titles ?? [])].join(
            " ",
          ),
        )
      )
        continue;
      const artist = p.artist_title?.trim().slice(0, 120) || source;
      const body = [
        p.date_display,
        p.artwork_type_title,
        ...(p.subject_titles ?? []).slice(0, 5),
      ]
        .filter(Boolean)
        .join(" · ")
        .slice(0, 360);
      // Their catalog API permits links, but image hotlinks can fail at the origin.
      out.push({
        ...base,
        id: source + ":" + p.id,
        url: "https://www.artic.edu/artworks/" + p.id,
        author: artist,
        creator: "AIC:" + artist,
        title: p.title,
        body: (body ? body + " · " : "") + "Public domain",
      });
    }
  }
  return out;
}
