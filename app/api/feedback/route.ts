import { reviewDigest, reviewCookie } from "../../../lib/inbox";
import { NextRequest } from "next/server";
import { z } from "zod";
import {
  fields,
  NoteError,
  submitNote,
  reviewFile,
  removeNote,
  maxFile,
} from "../../../lib/feedback";
import { validToken, personId } from "../../../lib/person";
import { trustedPost } from "../../../lib/request-policy";
import { sessionCookie } from "../../../lib/session-cookie";
import { throttle, AccountError } from "../../../lib/account";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};
const fail = (error: string, status: number) =>
  Response.json({ error }, { status, headers });
const unavailable = () => fail("Unavailable", 404);
export async function POST(req: NextRequest) {
  const token = validToken(req.cookies.get(sessionCookie)?.value);
  if (
    !token ||
    !trustedPost(req) ||
    !/^multipart\/form-data;\s*boundary=/i.test(
      req.headers.get("content-type") ?? "",
    )
  )
    return fail("Reload this page and try again.", 403);
  const length = Number(req.headers.get("content-length"));
  if (
    !req.body ||
    !Number.isSafeInteger(length) ||
    length < 1 ||
    length > maxFile + 32000
  )
    return fail("Choose a file up to 4 MB.", 413);
  try {
    await throttle("product-note:" + personId(token), 6);
    await throttle("product-note:all", 120);
    const reader = req.body.getReader(),
      bytes = new Uint8Array(length);
    let offset = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > length) {
        await reader.cancel();
        return fail("File too large.", 413);
      }
      bytes.set(value, offset);
      offset += value.byteLength;
    }
    if (offset !== length)
      return fail("Upload interrupted. Please retry.", 400);
    const form = await new Response(bytes, {
      headers: { "Content-Type": req.headers.get("content-type")! },
    })
      .formData()
      .catch(() => null);
    if (!form || form.getAll("file").length > 1)
      return fail("Send one attachment at a time.", 400);
    const parsed = fields.safeParse(Object.fromEntries(form));
    if (!parsed.success)
      return fail("Check your handle and message length.", 400);
    const file = form.get("file");
    if (typeof file === "string")
      return fail("Choose an image or a video file.", 400);
    await submitNote(parsed.data, token, file ?? undefined);
    return Response.json({ ok: true }, { status: 201, headers });
  } catch (e) {
    if (e instanceof AccountError) return fail(e.message, 429);
    if (e instanceof NoteError) return fail(e.message, 400);
    return fail(
      "Couldn’t send your feedback. Your draft is still here. Try again.",
      503,
    );
  }
}
function reviewParams(req: NextRequest) {
  const id = z.uuid().safeParse(req.nextUrl.searchParams.get("id"));
  const token = reviewDigest(
    req.cookies.get(sessionCookie)?.value,
    req.cookies.get(reviewCookie)?.value,
  );
  return token && id.success ? { token, id: id.data } : null;
}
export async function GET(req: NextRequest) {
  const params = reviewParams(req);
  if (!params) return unavailable();
  const row = await reviewFile(params.token, params.id);
  if (!row) return unavailable();
  return new Response(new Uint8Array(row.attachment), {
    headers: {
      ...headers,
      "Content-Type": row.media_type,
      "Content-Disposition": "inline",
    },
  });
}
export async function DELETE(req: NextRequest) {
  const params = reviewParams(req);
  if (
    !params ||
    !trustedPost(req) ||
    !(await removeNote(params.token, params.id))
  )
    return unavailable();
  return new Response(null, { status: 204, headers });
}
