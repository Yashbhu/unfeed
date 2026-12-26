import { randomBytes } from "node:crypto";
import { db } from "./db";
import { personId, validToken } from "./person";
import { sessionCookie } from "./session-cookie";

export const reviewCookie = sessionCookie + "_feedback";
export const reviewTTL = 2 * 60 * 60;
export const inboxOwner = () =>
  process.env.UNFEED_FEEDBACK_OWNER?.trim().toLowerCase();
export const inboxState = (state: string | null) =>
  state?.startsWith("inbox.") === true;
export function reviewDigest(browser?: string, secret?: string) {
  const owner = inboxOwner();
  if (!owner || !validToken(browser) || !validToken(secret)) return;
  return personId(JSON.stringify(["feedback-v1", owner, browser, secret]));
}
export async function reviewExpiry(digest?: string) {
  if (!digest) return;
  return (
    await db.query<{ expires: Date }>(
      "select expires from feedback_access where digest=$1 and expires>now()",
      [digest],
    )
  ).rows[0]?.expires.getTime();
}
// Receives validated claims only from the Google OIDC authorization code exchange.
export async function issueReview(
  browser: string,
  claims: { iss: string; email?: unknown; email_verified?: unknown },
) {
  if (
    claims.iss !== "https://accounts.google.com" ||
    claims.email_verified !== true ||
    typeof claims.email !== "string" ||
    !claims.email ||
    claims.email.toLowerCase() !== inboxOwner()
  )
    throw Error("Inbox unavailable");
  const secret = randomBytes(32).toString("hex");
  const digest = reviewDigest(browser, secret);
  if (!digest) throw Error("Inbox unavailable");
  await db.query(
    `with expired as (delete from feedback_access where expires<=now())
   insert into feedback_access(digest,expires) values($1,now()+make_interval(secs=>$2))`,
    [digest, reviewTTL],
  );
  return secret;
}
