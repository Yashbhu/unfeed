import type { NextRequest } from "next/server";
import { HandleTaken } from "../../../lib/handle";
import { z } from "zod";
import { AccountError, identity } from "../../../lib/account";
import { sessionCookie } from "../../../lib/session-cookie";
import { validToken } from "../../../lib/person";
import { trustedPost, changedViewer } from "../../../lib/request-policy";
import { allowRequest, limited } from "../../../lib/limits";
import {
  checkHandle,
  loadPhoto,
  saveProfile,
  StaleProfile,
} from "../../../lib/profile-store";
import { CoverError } from "../../../lib/covers";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const error = (status: number, error: string) =>
  Response.json({ error }, { status, headers });
const session = async (req: NextRequest) => {
  const token = validToken(req.cookies.get(sessionCookie)?.value);
  return token ? identity(token) : null;
};
export async function GET(req: NextRequest) {
  const id = z.uuid().safeParse(req.nextUrl.searchParams.get("id"));
  const bytes = id.success
    ? await loadPhoto(id.data, await session(req))
    : null;
  if (!bytes) return new Response(null, { status: 404, headers });
  return new Response(new Uint8Array(bytes), {
    headers: { ...headers, "Content-Type": "image/webp" },
  });
}
export async function POST(req: NextRequest) {
  if (
    !trustedPost(req) ||
    req.headers.get("content-type") !== "application/json"
  )
    return error(403, "Check your session.");
  const size = Number(req.headers.get("content-length"));
  if (!Number.isSafeInteger(size) || size < 1 || size > 360000)
    return error(413, "Choose a smaller photo.");
  try {
    const person = await session(req);
    if (!person || !z.uuid().safeParse(person).success)
      return error(401, "Sign in to edit your profile.");
    if (changedViewer(req, person)) return error(412, "Your session changed.");
    const input = await req.json();
    if (input?.op === "checkHandle") {
      if (!(await allowRequest(person, "handle"))) return limited();
      return Response.json(await checkHandle(person, input.handle), {
        headers,
      });
    }
    if (!(await allowRequest(person, "profile"))) return limited();
    return Response.json(await saveProfile(person, input), { headers });
  } catch (e) {
    if (e instanceof HandleTaken)
      return Response.json(
        { error: e.message, code: "handle_taken" },
        { status: 409, headers },
      );
    if (e instanceof StaleProfile)
      return error(
        409,
        "Your profile changed in another tab. Reload to see it before editing.",
      );
    if (e instanceof AccountError || e instanceof CoverError)
      return error(400, e.message);
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return error(400, "Check your profile fields and photo.");
    return error(503, "Couldn’t save your profile. Try again.");
  }
}
