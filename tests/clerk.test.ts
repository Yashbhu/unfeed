import { reviewCookie, reviewDigest, reviewExpiry } from "../lib/inbox";
import test from "node:test";
import assert from "node:assert/strict";
import {
  generateKeyPairSync,
  sign,
  randomBytes,
  createHash,
} from "node:crypto";
import { begin, complete, googleOptions, forHost } from "../lib/oidc";
import { account, identity } from "../lib/account";
import { service } from "../lib/service";
import { db } from "../lib/db";
import { NextRequest } from "next/server";
import { start, finish } from "../app/auth/handlers";
import { sessionCookie } from "../lib/session-cookie";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Login } from "../app/spaces";

test("Google is available only with a configured web client at its own host", () => {
  const prev = { ...process.env };
  try {
    process.env.APP_ORIGIN = "https://app.example";
    process.env.GOOGLE_CLIENT_ID = "app.apps.googleusercontent.com";
    delete process.env.GOOGLE_CLIENT_SECRET;
    assert.equal(googleOptions(), undefined);
    process.env.GOOGLE_CLIENT_SECRET = "test-only";
    const options = googleOptions()!;
    assert.equal(options.redirect, "https://app.example/auth/google/callback");
    assert.equal(forHost(options, "test.example"), undefined);
    assert.equal(forHost(options, "app.example"), options);
    process.env.APP_ORIGIN = "http://app.example";
    assert.equal(googleOptions(), undefined);
    for (const enabled of [true, false])
      for (const register of [true, false]) {
        const html = renderToStaticMarkup(
          createElement(Login, {
            google: enabled,
            clerk: false,
            failed: false,
            register,
          }),
        );
        assert.equal(html.includes("Sign in with Google"), enabled);
        assert.equal(
          html.includes("New profiles are public"),
          enabled || register,
        );
        assert.match(html, /Continue as a guest/);
        assert.match(html, /type="password"/);
        assert.doesNotMatch(html, /test-only|Clerk|googleusercontent/);
      }
  } finally {
    for (const name of [
      "GOOGLE_CLIENT_ID",
      "GOOGLE_CLIENT_SECRET",
      "APP_ORIGIN",
    ]) {
      if (prev[name] === undefined) delete process.env[name];
      else process.env[name] = prev[name];
    }
  }
});
test.after(async () => {
  await db.end();
});
for (const provider of ["google", "clerk"] as const)
  test(
    provider +
      " signed OIDC exchange, PKCE, browser binding, one use and private library",
    { skip: !process.env.TEST_DB },
    async () => {
      const original = global.fetch;
      const { privateKey, publicKey } = generateKeyPairSync("rsa", {
        modulusLength: 2048,
      });
      const google = provider === "google",
        issuer = google
          ? "https://accounts.google.com"
          : "https://issuer.example",
        client = google ? "app.apps.googleusercontent.com" : "unfeed";
      const c = {
        provider,
        origin: "https://app.example",
        issuer: new URL(issuer),
        client,
        secret: "test-only",
        redirect: "https://app.example/auth/" + provider + "/callback",
      };
      let auth: URL;
      let emailClaims: { email?: string; email_verified?: boolean } = {};
      const encode = (v: object) =>
        Buffer.from(JSON.stringify(v)).toString("base64url");
      global.fetch = async (input, init) => {
        const url = String(input);
        if (
          url ===
          issuer +
            (google
              ? "/.well-known/openid-configuration"
              : "/.well-known/oauth-authorization-server")
        )
          return Response.json({
            issuer,
            authorization_endpoint: issuer + "/auth",
            token_endpoint: issuer + "/token",
            jwks_uri: issuer + "/keys",
            id_token_signing_alg_values_supported: ["RS256"],
          });
        if (url === issuer + "/keys")
          return Response.json({
            keys: [
              {
                ...publicKey.export({ format: "jwk" }),
                kid: "1",
                alg: "RS256",
              },
            ],
          });
        assert.equal(url, issuer + "/token");
        const form = new URLSearchParams(String(init?.body));
        if (google) assert.equal(form.get("client_secret"), c.secret);
        assert.equal(form.get("redirect_uri"), c.redirect);
        assert.equal(
          createHash("sha256")
            .update(form.get("code_verifier")!)
            .digest("base64url"),
          auth.searchParams.get("code_challenge"),
        );
        const now = Math.floor(Date.now() / 1000);
        const claims = {
          ...emailClaims,
          iss: issuer,
          sub: "reader",
          aud: client,
          iat: now,
          exp: now + 180,
          nonce:
            form.get("code") === "bad-nonce"
              ? "mismatch"
              : auth.searchParams.get("nonce"),
        };
        const payload =
          encode({ alg: "RS256", kid: "1" }) + "." + encode(claims);
        const jwt =
          payload +
          "." +
          sign("sha256", Buffer.from(payload), privateKey).toString(
            "base64url",
          );
        return Response.json({
          id_token: jwt,
          token_type: "Bearer",
          access_token: "test",
        });
      };
      try {
        const guest = randomBytes(32).toString("hex"),
          other = randomBytes(32).toString("hex");
        await service(await identity(guest), {
          op: "prefs",
          prefs: { interests: ["Indie"], muted: [] },
        });
        const req = (origin: string) =>
          new NextRequest(c.origin + "/auth/" + provider, {
            method: "POST",
            headers: {
              cookie: sessionCookie + "=" + guest,
              host: "app.example",
              origin,
              "content-length": "8",
              "content-type": "application/x-www-form-urlencoded",
            },
            body: "adopt=on",
          });
        assert.equal(
          (await start(() => c)(req("https://other.example"))).status,
          403,
        );
        const response = await start(() => c)(req(c.origin));
        assert.equal(response.status, 200);
        auth = new URL((await response.json()).url);
        assert.equal(
          auth.searchParams.get("scope"),
          google ? "openid profile" : "openid",
        );
        assert.equal(auth.searchParams.get("code_challenge_method"), "S256");
        assert.equal(auth.searchParams.get("redirect_uri"), c.redirect);
        assert.equal(auth.searchParams.has("client_secret"), false);

        const callback = () =>
          new URLSearchParams({
            state: auth.searchParams.get("state")!,
            code: "example",
          });
        await assert.rejects(() => complete(c, other, callback()));
        await assert.rejects(() =>
          complete(
            { ...c, redirect: c.redirect + "-other" },
            guest,
            callback(),
          ),
        );
        const finishLogin = () =>
          finish(() => c)(
            new NextRequest(c.redirect + "?" + callback(), {
              headers: {
                cookie: sessionCookie + "=" + guest,
                host: "app.example",
              },
            }),
          );
        const login = await finishLogin();
        assert.equal(login.headers.get("location"), c.origin + "/?view=Setup");
        assert.match(login.headers.get("set-cookie")!, /HttpOnly/i);
        assert.match(login.headers.get("set-cookie")!, /Secure/i);
        const session = login.cookies.get(sessionCookie)!.value;
        assert.notEqual(session, guest);
        await assert.rejects(() => complete(c, guest, callback()));
        const id = await identity(session);
        const data = await service(id, { op: "read" });
        assert.ok("prefs" in data && data.prefs.interests.includes("Indie"));
        assert.equal(data.prefs.listed, true);
        assert.ok("handle" in data && data.handle?.startsWith("reader_"));
        const listed = async () => {
          const page = await service(await identity(other), { op: "read" });
          assert.ok("people" in page);
          return page.people.find(
            (entry: { handle: string }) => entry.handle === data.handle,
          );
        };
        const row = await listed();
        assert.ok(row);
        assert.deepEqual(row.topics, []);
        assert.equal(row.card, null);
        await service(id, { op: "settings", patch: { listed: false } });
        await account(session, { op: "logout" });
        assert.notEqual(await identity(session), id);
        auth = await begin(c, guest, false);
        const denied = callback();
        denied.set("error", "access_denied");
        await assert.rejects(() => complete(c, guest, denied));
        assert.equal(
          (await finishLogin()).headers.get("location"),
          c.origin + "/?view=Login&auth=failed",
        );
        auth = await begin(c, guest, false);
        const invalid = callback();
        invalid.set("code", "bad-nonce");
        await assert.rejects(() => complete(c, guest, invalid));
        auth = await begin(c, other, false);
        const again = await complete(c, other, callback());
        assert.equal(again.created, false);
        assert.equal(await identity(again.next), id);
        assert.equal(await listed(), undefined);
        const previousOwner = process.env.UNFEED_FEEDBACK_OWNER;
        try {
          process.env.UNFEED_FEEDBACK_OWNER = "owner@example.test";
          if (!google) await assert.rejects(() => begin(c, guest, false, true));
          else {
            for (const candidate of [
              { email: "other@example.test", email_verified: true },
              { email: "owner@example.test", email_verified: false },
              { email: "owner@example.test", email_verified: true },
            ]) {
              emailClaims = candidate;
              auth = await begin(c, guest, false, true);
              assert.equal(auth.searchParams.get("scope"), "openid email");
              assert.equal(auth.searchParams.get("prompt"), "select_account");
              const verified = await finishLogin();
              assert.equal(verified.cookies.get(sessionCookie), undefined);
              const proof = verified.cookies.get(reviewCookie);
              if (
                candidate.email !== "owner@example.test" ||
                !candidate.email_verified
              ) {
                assert.equal(proof, undefined);
                assert.equal(
                  verified.headers.get("location"),
                  c.origin + "/feedback/inbox?denied=1",
                );
              } else {
                assert.equal(
                  verified.headers.get("location"),
                  c.origin + "/feedback/inbox",
                );
                assert.ok(proof?.httpOnly && proof.secure);
                assert.ok(await reviewExpiry(reviewDigest(guest, proof.value)));
                assert.equal(
                  await reviewExpiry(reviewDigest(other, proof.value)),
                  undefined,
                );
                await assert.rejects(() => complete(c, guest, callback()));
              }
            }
          }
        } finally {
          if (previousOwner === undefined)
            delete process.env.UNFEED_FEEDBACK_OWNER;
          else process.env.UNFEED_FEEDBACK_OWNER = previousOwner;
        }
        const both = await db.query(
          "select account from clerk_accounts where subject='reader'",
        );
        if (!google)
          assert.equal(new Set(both.rows.map((r) => r.account)).size, 2);
      } finally {
        global.fetch = original;
      }
    },
  );
