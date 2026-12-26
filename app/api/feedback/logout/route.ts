import { NextRequest, NextResponse } from "next/server";
import { sessionCookie } from "../../../../lib/session-cookie";
import { trustedPost } from "../../../../lib/request-policy";
import { db } from "../../../../lib/db";
import { reviewDigest, reviewCookie } from "../../../../lib/inbox";

export async function POST(req: NextRequest) {
  if (!trustedPost(req)) return new Response(null, { status: 403 });
  const digest = reviewDigest(
    req.cookies.get(sessionCookie)?.value,
    req.cookies.get(reviewCookie)?.value,
  );
  if (digest)
    await db.query("delete from feedback_access where digest=$1", [digest]);
  const res = new NextResponse(null, {
    status: 204,
    headers: { "Cache-Control": "private, no-store" },
  });
  res.cookies.delete(reviewCookie);
  return res;
}
