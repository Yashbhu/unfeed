import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { db } from "../lib/db";
import { reviewCookie, reviewDigest, issueReview } from "../lib/inbox";
import { sessionCookie } from "../lib/session-cookie";
import { prepareMedia, reviewNotes } from "../lib/feedback";
import { GET, POST, DELETE } from "../app/api/feedback/route";
import { POST as logout } from "../app/api/feedback/logout/route";

test.after(async () => {
  await db.end();
});
test("Invalid and oversized attachments are rejected", async () => {
  for (const type of ["image/jpeg", "image/svg+xml", "video/mp4", "video/webm"])
    await assert.rejects(
      prepareMedia(new File(["unreadable"], "ignored", { type })),
    );
  await assert.rejects(
    prepareMedia(
      new File([new Uint8Array(4000001)], "ignored", { type: "video/webm" }),
    ),
    /4 MB/,
  );
});
test(
  "Public feedback, private attachments, expiring owner access, deletion and revocation",
  { skip: !process.env.TEST_DB },
  async () => {
    const origin = "http://localhost",
      url = origin + "/api/feedback";
    const token = () => randomBytes(32).toString("hex");
    const browser = token(),
      user = token();
    const id = randomUUID(),
      idea = randomUUID();
    const old = process.env.UNFEED_FEEDBACK_OWNER,
      host = process.env.APP_ORIGIN;
    const headers = (cookie: string) => ({ origin, host: "localhost", cookie });
    const sender = sessionCookie + "=" + user;
    const post = async (message: string, file?: File) => {
      const data = new FormData();
      data.set("id", file ? id : idea);
      data.set("message", message);
      data.set("category", file ? "issue" : "idea");
      data.set("contact", file ? "@owner" : "");
      if (file) data.set("file", file);
      const raw = new Response(data),
        body = await raw.arrayBuffer();
      return POST(
        new NextRequest(url, {
          method: "POST",
          headers: {
            ...headers(sender),
            "content-type": raw.headers.get("content-type")!,
            "content-length": String(body.byteLength),
          },
          body,
        }),
      );
    };
    const request = (cookie: string, method = "GET") =>
      new NextRequest(url + "?id=" + id, { method, headers: headers(cookie) });
    try {
      delete process.env.APP_ORIGIN;
      delete process.env.UNFEED_FEEDBACK_OWNER;
      const claims = {
        iss: "https://accounts.google.com",
        email: "owner@example.test",
        email_verified: true,
      };
      await assert.rejects(issueReview(browser, claims));
      process.env.UNFEED_FEEDBACK_OWNER = claims.email;
      await assert.rejects(
        issueReview(browser, { ...claims, iss: "https://other.example" }),
      );
      assert.equal((await post(" ")).status, 400);
      assert.equal((await post("A suggestion")).status, 201);
      const image = new File(
        [
          new Uint8Array(
            await sharp({
              create: {
                width: 8,
                height: 8,
                channels: 3,
                background: "yellow",
              },
            })
              .png()
              .toBuffer(),
          ),
        ],
        "shot.png",
        { type: "image/png" },
      );
      for (let i = 0; i < 2; i++)
        assert.equal((await post("", image)).status, 201);
      const secret = await issueReview(browser, claims);
      const cookie =
        sessionCookie + "=" + browser + "; " + reviewCookie + "=" + secret;
      const hash = reviewDigest(browser, secret)!;
      const notes = await reviewNotes(hash, 0);
      assert.equal(notes.filter((n) => n.id === id).length, 1);
      assert.equal(notes.find((n) => n.id === id)?.verified, false);
      assert.equal(notes.find((n) => n.id === idea)?.contact, null);
      for (const bad of [
        sender,
        sender + "; " + reviewCookie + "=" + secret,
        sessionCookie + "=" + browser + "; " + reviewCookie + "=" + token(),
      ]) {
        assert.equal((await GET(request(bad))).status, 404);
        assert.equal((await DELETE(request(bad, "DELETE"))).status, 404);
      }
      const file = await GET(request(cookie));
      assert.equal(file.status, 200);
      assert.match(file.headers.get("cache-control")!, /no-store/);
      assert.equal(file.headers.get("content-type"), "image/webp");
      assert.equal(
        (await sharp(Buffer.from(await file.arrayBuffer())).metadata()).width,
        8,
      );
      const expired = await issueReview(browser, claims);
      await db.query(
        "update feedback_access set expires=now() where digest=$1",
        [reviewDigest(browser, expired)],
      );
      assert.equal(
        (await GET(request(cookie.replace(secret, expired)))).status,
        404,
      );
      process.env.UNFEED_FEEDBACK_OWNER = "other@example.test";
      assert.equal((await GET(request(cookie))).status, 404);
      process.env.UNFEED_FEEDBACK_OWNER = claims.email;
      assert.equal((await DELETE(request(cookie, "DELETE"))).status, 204);
      assert.equal((await GET(request(cookie))).status, 404);
      assert.equal((await logout(request(cookie, "POST"))).status, 204);
      assert.deepEqual(await reviewNotes(hash, 0), []);
    } finally {
      if (old === undefined) delete process.env.UNFEED_FEEDBACK_OWNER;
      else process.env.UNFEED_FEEDBACK_OWNER = old;
      if (host === undefined) delete process.env.APP_ORIGIN;
      else process.env.APP_ORIGIN = host;
      await db.query("delete from product_feedback where id in ($1,$2)", [
        idea,
        id,
      ]);
    }
  },
);
