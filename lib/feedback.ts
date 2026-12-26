import { z } from "zod";
import sharp from "sharp";
import { db } from "./db";
import { personId, validToken } from "./person";

export const fields = z.object({
  id: z.uuid(),
  category: z.enum(["idea", "issue", "other"]),
  message: z
    .string()
    .trim()
    .max(2000)
    .refine((s) => !s.includes("\0")),
  contact: z
    .string()
    .trim()
    .transform((v) => v.replace(/^@/, ""))
    .pipe(z.string().regex(/^[a-zA-Z0-9_.-]{0,50}$/)),
});
export class NoteError extends Error {}
export async function feedbackHandle(cookie?: string) {
  const token = validToken(cookie);
  if (!token) return null;
  return (
    (
      await db.query<{ handle: string }>(
        "select a.handle from sessions s join accounts a on a.id=s.account where s.digest=$1 and s.expires>now()",
        [personId(token)],
      )
    ).rows[0]?.handle ?? null
  );
}
export const maxFile = 4000000;
type Attachment = { type: string; bytes: Buffer };
let converting = 0;
export async function prepareMedia(file: File): Promise<Attachment> {
  if (!file.size || file.size > maxFile)
    throw new NoteError("Choose a file up to 4 MB.");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    if (converting >= 2)
      throw new NoteError("Image processing is busy. Try again in a moment.");
    converting++;
    try {
      const image = sharp(bytes, {
        limitInputPixels: 25000000,
        failOn: "warning",
      });
      const meta = await image.metadata();
      if (
        !["jpeg", "png", "webp"].includes(meta.format) ||
        (meta.pages ?? 1) > 1
      )
        throw Error();
      const result = await image
        .rotate()
        .resize({
          width: 2200,
          height: 2200,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 88 })
        .timeout({ seconds: 5 })
        .toBuffer();
      if (result.length > maxFile) throw Error();
      return { type: "image/webp", bytes: result };
    } catch {
      throw new NoteError(
        "Choose a still PNG, JPEG or WebP screenshot up to 25 megapixels.",
      );
    } finally {
      converting--;
    }
  }
  // Only serve supported containers to the authorized inbox, with fixed MIME and nosniff.
  if (
    file.type === "video/webm" &&
    bytes.length > 64 &&
    bytes.readUInt32BE(0) === 0x1a45dfa3 &&
    bytes.subarray(0, 128).includes("webm") &&
    bytes.includes(Buffer.from([0x18, 0x53, 0x80, 0x67])) &&
    bytes.includes("V_")
  )
    return { type: file.type, bytes };
  if (
    ["video/mp4", "video/quicktime"].includes(file.type) &&
    bytes.length > 64 &&
    bytes.toString("latin1", 4, 8) === "ftyp" &&
    bytes.readUInt32BE(0) >= 12 &&
    bytes.readUInt32BE(0) <= bytes.length &&
    bytes.includes("moov") &&
    bytes.includes("mdat") &&
    bytes.includes("vide")
  )
    return { type: file.type, bytes };
  throw new NoteError(
    "Choose a screenshot or a playable MP4, MOV or WebM clip.",
  );
}
export async function submitNote(
  input: z.infer<typeof fields>,
  token: string,
  file?: File,
) {
  if (!input.message && !file)
    throw new NoteError("Write a suggestion or attach a screenshot or video.");
  const media = file ? await prepareMedia(file) : null;
  const client = await db.connect();
  try {
    await client.query("begin");
    // Serialize only the budget check and insert. A retry reuses the same receipt.
    await client.query(
      "select pg_advisory_xact_lock(hashtextextended('unfeed.feedback',0))",
    );
    const {
      rows: [budget],
    } = await client.query(
      `select count(*)::int total,coalesce(sum(octet_length(attachment)),0)::int used,exists(select from product_feedback where id=$1) duplicate from product_feedback`,
      [input.id],
    );
    if (!budget.duplicate) {
      if (budget.total >= 3000)
        throw new NoteError("The inbox is full. Try again later.");
      if (media && budget.used + media.bytes.length > 64000000)
        throw new NoteError(
          "Attachment storage is full. Remove the file to send just your note.",
        );
      await client.query(
        `insert into product_feedback(id,category,message,contact,verified,media_type,attachment)
   values($1,$2,$3,$4,exists(select from sessions s join accounts a on a.id=s.account where s.digest=$5 and s.expires>now() and a.handle=lower($4)), $6,$7)`,
        [
          input.id,
          input.category,
          input.message,
          input.contact || null,
          personId(token),
          media?.type ?? null,
          media?.bytes ?? null,
        ],
      );
    }
    await client.query("commit");
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}
// Recheck the owner grant and its expiry inside every privileged statement.
const authorized = `exists(select from feedback_access where digest=$1 and expires>now())`;
export type Note = {
  id: string;
  category: string;
  message: string;
  contact: string | null;
  verified: boolean;
  created: Date;
  media_type: string | null;
};
export async function reviewNotes(digest: string, page: number) {
  return (
    await db.query<Note>(
      `select id,category,message,contact,verified,created,media_type from product_feedback where ${authorized} order by created desc,id desc limit 21 offset $2`,
      [digest, page * 20],
    )
  ).rows;
}
export async function reviewFile(digest: string, id: string) {
  return (
    await db.query<{ attachment: Buffer; media_type: string }>(
      `select attachment,media_type from product_feedback where id=$2 and attachment is not null and ${authorized}`,
      [digest, id],
    )
  ).rows[0];
}
export async function removeNote(digest: string, id: string) {
  return !!(
    await db.query(
      `delete from product_feedback where id=$2 and ${authorized}`,
      [digest, id],
    )
  ).rowCount;
}
