import { randomUUID } from "node:crypto";
import { feedVisible } from "./visibility";
import sharp from "sharp";
import { db } from "./db";

export const uploadLimit = 5 * 1024 * 1024;
export class CoverError extends Error {}
let active = 0;
export async function renderImage(input: Buffer, avatar = false) {
  if (!input.length || input.length > uploadLimit)
    throw new CoverError("Choose an image under 5 MB.");
  if (active >= 2)
    throw new CoverError("Image processing is busy. Try again shortly.");
  const magic = input.subarray(0, 12);
  if (!(
    magic.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ||
    magic
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    (magic.toString("ascii", 0, 4) === "RIFF" &&
      magic.toString("ascii", 8) === "WEBP")
  ))
    throw new CoverError("Choose a PNG, JPEG or WebP photo.");
  active++;
  let bytes: Buffer;
  try {
    const image = sharp(input, {
      limitInputPixels: avatar ? 1024 * 1024 : 25000000,
      failOn: "warning",
    });
    const meta = await image.metadata();
    if (avatar && meta.width !== meta.height) throw Error();
    if ((meta.pages ?? 1) > 1 || !["jpeg", "png", "webp"].includes(meta.format))
      throw Error();
    // Decode and re-encode. Never proxy URLs or serve the uploaded file verbatim.
    bytes = await image
      .rotate()
      .resize(avatar ? 384 : 960, avatar ? 384 : 540, {
        fit: "cover",
        position: "centre",
      })
      .webp({ quality: 82 })
      .timeout({ seconds: 5 })
      .toBuffer();
    if (bytes.length > (avatar ? 262144 : 524288)) throw Error();
  } catch {
    throw new CoverError(
      "Choose a still PNG, JPEG or WebP up to 25 megapixels.",
    );
  } finally {
    active--;
  }
  return bytes;
}
export async function storeCover(person: string, input: Buffer) {
  const bytes = await renderImage(input);
  await db.query(`delete from feed_covers where id in (
    select c.id from feed_covers c where created<now()-interval '24 hours'
    and not exists(select from versions v where v.config->>'cover'=c.id::text)
    order by created limit 50)`);
  const id = randomUUID();
  const r = await db.query(
    `insert into feed_covers(id,person,content)
    select $1,$2,$3 where (select count(*) from feed_covers where person=$2)<200`,
    [id, person, bytes],
  );
  if (!r.rowCount)
    throw new CoverError(
      "Cover storage full. Remove unused feeds and try again tomorrow.",
    );
  return id;
}
export async function loadCover(id: string, person: string | null) {
  const r = await db.query(
    `select content from feed_covers c where c.id=$1::uuid and
   (c.person=$2 or exists(
      select from algorithms a left join accounts u on u.id::text=a.owner
      where a.config->>'cover'=c.id::text and ${feedVisible("$2")}
    ) or exists(select from versions v join algorithms a on a.id=v.feed
      where v.config->>'cover'=c.id::text and a.owner=$2))`,
    [id, person],
  );
  return r.rows[0]?.content as Buffer | undefined;
}
