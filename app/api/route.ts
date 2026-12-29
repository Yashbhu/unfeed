import { sessionCookie } from "../../lib/session-cookie";
import { after, NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { compactResponse } from "../../lib/post-transfer";
import { RefreshLoginRequired, service } from "../../lib/service";
import { account, identity, AccountError } from "../../lib/account";
import { isAccountViewer, validToken } from "../../lib/person";
import {
  allowRequest,
  limited,
  pageViewer,
  expireIfDue,
} from "../../lib/limits";
import {
  viewerTag,
  cookieOptions,
  trustedOrigin,
  trustedPost,
  changedViewer,
} from "../../lib/request-policy";
import { ZodError } from "zod";
export const maxDuration = 60;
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
    const body = await req.json();
    const reading =
      body?.op === "read" ||
      body?.op === "compare" ||
      body?.op === "twinFeed" ||
      body?.op === "twinDeck" ||
      body?.op === "pickPreview" ||
      body?.op === "twinMix" ||
      body?.op === "indexSearch" ||
      body?.op === "friendSearch" ||
      (body?.op === "conversation" && !body.change) ||
      (body?.op === "friends" && !body.change);
    const person = reading
      ? (
          await Promise.all([
            pageViewer(
              token,
              body.op === "compare" || body.preview ? "preview" : "read",
            ),
            expireIfDue(),
          ])
        )[0]
      : await identity(token);
    if (!person) return limited();

    if (changedViewer(req, person))
      return NextResponse.json(
        { error: "Your session changed." },
        { status: 412 },
      );
    // An active session must always be revocable, even after a burst of edits.
    const signingOut = body?.op === "logout" && isAccountViewer(person);
    if (
      !reading &&
      !signingOut &&
      !(await allowRequest(person, body?.op === "event" ? "event" : "write"))
    )
      return limited();
    const auth = ["register", "login", "logout"].includes(body?.op);
    if (auth) token = await account(token, body);
    const result = auth
      ? { ok: true }
      : await service(
          person,
          body,
          body.op === "checkTopics" || (reading && !body.refresh)
            ? undefined
            : after,
        );
    const payload =
      body?.op === "read" &&
      body.directory &&
      body.ideasOnly &&
      "ideas" in result
        ? { ideas: result.ideas }
        : body?.op === "read" || body?.op === "react"
          ? compactResponse(result, body.postKeys)
          : result;
    const res = NextResponse.json(
      body?.op === "read"
        ? { ...payload, viewerTag: viewerTag(person) }
        : payload,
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
    if (e instanceof RefreshLoginRequired)
      return NextResponse.json(
        { error: e.message },
        { status: 401, headers: { "Cache-Control": "private, no-store" } },
      );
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
