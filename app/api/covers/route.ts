import { trustedPost, changedViewer } from "../../../lib/request-policy";
import { sessionCookie } from "../../../lib/session-cookie";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validToken } from "../../../lib/person";
import { AccountError, identity, throttle } from "../../../lib/account";
import {
  CoverError,
  loadCover,
  storeCover,
  uploadLimit,
} from "../../../lib/covers";

export async function GET(req: NextRequest) {
  const id = z.uuid().safeParse(req.nextUrl.searchParams.get("id"));
  if (!id.success) return new Response(null, { status: 404 });
  const token = validToken(req.cookies.get(sessionCookie)?.value);
  const bytes = await loadCover(id.data, token ? await identity(token) : null);
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
export async function POST(req: NextRequest) {
  const token = validToken(req.cookies.get(sessionCookie)?.value);

  if (
    !token ||
    !trustedPost(req) ||
    !/^image\/(png|webp|jpeg)$/.test(req.headers.get("content-type") ?? "")
  )
    return new Response(null, { status: 403 });
  const size = Number(req.headers.get("content-length"));
  if (
    !req.body ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    size > uploadLimit
  )
    return NextResponse.json(
      { error: "Choose a file under 5 MB." },
      { status: 413 },
    );
  try {
    const person = await identity(token);
    if (changedViewer(req, person))
      return NextResponse.json(
        { error: "Your session changed." },
        { status: 412 },
      );
    await throttle("cover:" + person, 15);
    await throttle("cover:all", 180);
    const reader = req.body.getReader(),
      input = Buffer.alloc(size);
    let offset = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (offset + value.length > size) {
        await reader.cancel();
        throw new CoverError("Invalid image size.");
      }
      input.set(value, offset);
      offset += value.length;
    }
    if (offset !== size) throw new CoverError("Incomplete upload.");
    const id = await storeCover(person, input);
    return NextResponse.json({ id }, { status: 201 });
  } catch (e) {
    if (e instanceof AccountError || e instanceof CoverError)
      return NextResponse.json(
        { error: e.message },
        { status: e instanceof AccountError ? 429 : 400 },
      );
    return NextResponse.json(
      { error: "Upload failed. Try again." },
      { status: 503 },
    );
  }
}
