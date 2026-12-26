import { sessionCookie } from "../../lib/session-cookie";
import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { service } from "../../lib/service";
import { account, identity, AccountError } from "../../lib/account";
import { validToken } from "../../lib/person";
import { allowRequest, limited } from "../../lib/limits";
import {
  viewerTag,
  cookieOptions,
  trustedOrigin,
  trustedPost,
  changedViewer,
} from "../../lib/request-policy";
import { ZodError } from "zod";
export async function POST(req: NextRequest) {
  if (
    !trustedPost(req) ||
    req.headers.get("content-type") !== "application/json"
  )
    return new Response(null, { status: 403 });
  if (Number(req.headers.get("content-length") ?? Infinity) > 16000)
    return new Response(null, { status: 413 });
  const cookie = req.cookies.get(sessionCookie)?.value;
  let token = validToken(cookie) ?? randomBytes(32).toString("hex");
  try {
    const person = await identity(token);
    if (changedViewer(req, person))
      return NextResponse.json(
        { error: "Your session changed." },
        { status: 412 },
      );
    const body = await req.json();
    if (
      !(await allowRequest(
        person,
        body?.op === "compare"
          ? "preview"
          : body?.op === "read"
            ? body.preview
              ? "preview"
              : "read"
            : "write",
      ))
    )
      return limited();
    const auth = ["register", "login", "logout"].includes(body?.op);
    if (auth) token = await account(token, body);
    const result = auth ? { ok: true } : await service(person, body);
    const res = NextResponse.json(
      body?.op === "read"
        ? { ...result, viewerTag: viewerTag(person) }
        : result,
      {
        headers: { "Cache-Control": "private,no-store" },
      },
    );
    if (auth || !validToken(cookie))
      res.cookies.set(
        sessionCookie,
        token,
        cookieOptions(
          trustedOrigin(req.headers.get("host")),
          auth && body.op !== "logout",
        ),
      );
    return res;
  } catch (e) {
    if (e instanceof AccountError)
      return NextResponse.json({ error: e.message }, { status: 400 });
    if (e instanceof Error && e.message === "CoverUnavailable")
      return NextResponse.json(
        { error: "This image is no longer available. Choose another cover." },
        { status: 409 },
      );
    const invalid = e instanceof ZodError;
    const conflict = e instanceof Error && e.message === "Conflict";
    if (!invalid && !conflict)
      console.error(
        "Unfeed request failed",
        e instanceof Error ? e.name : "unknown",
      );
    return NextResponse.json(
      {
        error: invalid
          ? "Check fields, sources and weights."
          : conflict
            ? "This algorithm changed. Reopen it before saving."
            : "Cannot reach your library. Try again.",
      },
      { status: invalid ? 400 : conflict ? 409 : 503 },
    );
  }
}
