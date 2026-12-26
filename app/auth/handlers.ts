import { cookieOptions } from "../../lib/request-policy";
import { sessionCookie } from "../../lib/session-cookie";
import { NextRequest, NextResponse } from "next/server";
import { begin, complete, forHost, type Setup } from "../../lib/oidc";
import { validToken } from "../../lib/person";
type Options = () => Setup | undefined;
export const start = (options: Options) =>
  async function POST(req: NextRequest) {
    const c = forHost(options(), req.headers.get("host")),
      token = validToken(req.cookies.get(sessionCookie)?.value);
    if (
      !c ||
      !token ||
      req.headers.get("origin") !== c.origin ||
      !(Number(req.headers.get("content-length") ?? Infinity) <= 512) ||
      !req.headers
        .get("content-type")
        ?.startsWith("application/x-www-form-urlencoded")
    )
      return new Response(null, { status: 403 });
    try {
      const fields = await req.formData();
      return NextResponse.json(
        { url: (await begin(c, token, fields.get("adopt") === "on")).href },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch {
      return new Response(null, { status: 503 });
    }
  };
export const finish = (options: Options) =>
  async function GET(req: NextRequest) {
    const c = forHost(options(), req.headers.get("host"));
    if (!c) return new NextResponse(null, { status: 404 });
    const redirect = (path: string) => {
      const response = NextResponse.redirect(c.origin + path, 303);
      response.headers.set("Cache-Control", "no-store");
      response.headers.set("Referrer-Policy", "no-referrer");
      return response;
    };
    try {
      const token = validToken(req.cookies.get(sessionCookie)?.value);
      if (!token) throw Error("Session missing");
      const { next, created } = await complete(
        c,
        token,
        req.nextUrl.searchParams,
      );
      const response = redirect(created ? "/?view=Setup" : "/?view=Home");
      response.cookies.set(sessionCookie, next, cookieOptions(c.origin, true));
      return response;
    } catch {
      return redirect("/?view=Login&auth=failed");
    }
  };
