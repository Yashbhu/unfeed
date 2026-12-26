import type { NextRequest } from "next/server";
import { identity } from "../../../lib/account";
import { sessionCookie } from "../../../lib/session-cookie";
import { validToken } from "../../../lib/person";
import { viewerTag } from "../../../lib/request-policy";
export async function GET(req: NextRequest) {
  const token = validToken(req.cookies.get(sessionCookie)?.value);
  return Response.json(
    { viewer: token ? viewerTag(await identity(token)) : null },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
