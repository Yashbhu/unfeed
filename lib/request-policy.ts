import { personId } from "./person";

export function trustedOrigin(
  host: string | null,
  configured = process.env.APP_ORIGIN,
) {
  if (!host) return;
  try {
    const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host);
    const url = new URL(
      configured || (local ? "http://" + host : "https://unfeed.yaxh.tech"),
    );
    if (
      url.host === host &&
      url.href === url.origin + "/" &&
      (url.protocol === "https:" || (local && url.protocol === "http:"))
    )
      return url.origin;
  } catch {}
}
export function trustedPost(req: Request) {
  const origin = trustedOrigin(req.headers.get("host"));
  return !!origin && origin === req.headers.get("origin");
}
export function cookieOptions(
  origin: string | undefined,
  authenticated = false,
) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: !origin?.startsWith("http:"),
    maxAge: 86400 * (authenticated ? 30 : 365),
  };
}
// A non-secret version marker for open tabs. Never used as authentication.
export const viewerTag = (person: string) =>
  personId("unfeed.viewer." + person);
export function changedViewer(req: Request, person: string) {
  const expected = req.headers.get("x-unfeed-viewer");
  return expected !== null && expected !== viewerTag(person);
}
