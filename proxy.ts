import { trustedOrigin, cookieOptions } from "./lib/request-policy";
import { sessionCookie } from "./lib/session-cookie";
import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
export function proxy(req: NextRequest) {
  if (/^[a-f0-9]{64}$/.test(req.cookies.get(sessionCookie)?.value ?? ""))
    return NextResponse.next();
  const token = randomBytes(32).toString("hex");
  req.cookies.set(sessionCookie, token);
  const res = NextResponse.next({ request: { headers: req.headers } });
  res.cookies.set(
    sessionCookie,
    token,
    cookieOptions(trustedOrigin(req.headers.get("host"))),
  );
  return res;
}
export const config = { matcher: ["/", "/picks", "/feedback", "/feedback/inbox"] };
