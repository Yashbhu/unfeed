import { NextRequest } from "next/server";
import { POST } from "../app/api/route";
import { sessionCookie } from "../lib/session-cookie";
import { viewerTag } from "../lib/request-policy";
import { account, identity } from "../lib/account";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { original } from "../lib/model";
import { base } from "../lib/model";
import { randomBytes } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
test(
  "revocable login, opt-in guest adoption and isolated private feed",
  { skip: !process.env.TEST_DB },
  async () => {
    try {
      const guest = randomBytes(32).toString("hex");
      const created = await service(await identity(guest), {
        op: "save",
        config: { ...base, name: "Reading list" },
        publish: false,
      });
      assert.ok("id" in created && created.id);
      const { id } = created;
      const prefs = {
        interests: ["AI"],
        muted: [],
        influence: "strong",
        theme: { ...original, skin: "Mixtape", character: "Cat" },
      };
      await service(await identity(guest), { op: "prefs", prefs });
      const listing = await service(await identity(guest), {
        op: "read",
        home: true,
      });
      assert.ok("items" in listing && listing.items.length);
      const post = listing.items[0].post;
      await service(await identity(guest), {
        op: "react",
        id: post.id,
        kind: "liked",
        scope: "home",
        on: true,
      });
      const credentials = {
        handle: "local_test",
        password: randomBytes(20).toString("hex"),
      };
      const token = await account(guest, {
        ...credentials,
        op: "register",
        adopt: true,
      });
      const person = await identity(token);
      const owns = async (t: string) => {
        const r = await service(await identity(t), { op: "read", id });
        return "algos" in r && r.algos.some((a) => a.id === id && a.mine);
      };
      assert.ok(await owns(token));
      assert.ok(!(await owns(guest)));
      const directoryEntry = async (handle: string) => {
        const page = await service(await identity(guest), { op: "read" });
        assert.ok("people" in page);
        return page.people.find(
          (entry: { handle: string }) => entry.handle === handle,
        );
      };
      const visible = await directoryEntry(credentials.handle);
      assert.ok(visible);
      assert.deepEqual(visible.topics, []);
      assert.equal(visible.card, null);
      assert.equal(visible.interests, undefined);
      await service(person, { op: "prefs", prefs });
      assert.ok(await directoryEntry(credentials.handle));
      await service(person, { op: "settings", patch: { listed: false } });
      assert.equal(await directoryEntry(credentials.handle), undefined);
      // Exhaust the editing allowance. Logout still requires the correct
      // origin and viewer and must rotate the cookie and revoke the old token.
      await db.query("insert into write_window values ($1,now(),40)", [
        "write:" + person,
      ]);
      const send = (
        op: string,
        tag = viewerTag(person),
        origin = "http://localhost",
      ) => {
        const body = JSON.stringify({ op });
        return POST(
          new NextRequest("http://localhost/api", {
            method: "POST",
            body,
            headers: {
              host: "localhost",
              origin,
              "content-type": "application/json",
              "content-length": String(body.length),
              cookie: sessionCookie + "=" + token,
              "x-unfeed-viewer": tag,
            },
          }),
        );
      };
      assert.equal((await send("settings")).status, 429);
      assert.equal((await send("logout", "stale")).status, 412);
      assert.equal(
        (await send("logout", undefined, "https://example.org")).status,
        403,
      );
      assert.equal(await identity(token), person);
      const revoked = await send("logout");
      assert.equal(revoked.status, 200);
      const cookie = revoked.headers.get("set-cookie") || "";
      assert.match(cookie, /HttpOnly/i);
      const rotated = cookie.split(";")[0].split("=")[1];
      assert.match(rotated, /^[a-f0-9]{64}$/);
      assert.notEqual(rotated, token);
      assert.ok(!(await owns(rotated)));
      assert.ok(!(await owns(token)));
      assert.notEqual(await identity(token), person);
      await assert.rejects(() =>
        account(guest, {
          ...credentials,
          password: "incorrect passphrase",
          op: "login",
        }),
      );
      const other = await account(guest, { ...credentials, op: "login" });
      assert.equal(await identity(other), person);
      assert.ok(await owns(other));
      const restored = await service(await identity(other), {
        op: "read",
        home: true,
      });
      assert.ok("items" in restored);
      assert.deepEqual(restored.prefs, { ...prefs, listed: false });
      assert.equal(await directoryEntry(credentials.handle), undefined);
      assert.ok(restored.history.liked.includes(post.id));
      assert.ok(restored.items.some((item: any) => item.evidence?.length));

      const fresh = await account(guest, {
        op: "register",
        ...credentials,
        handle: "new_reader",
      });
      assert.ok(await directoryEntry("new_reader"));
      await service(await identity(fresh), {
        op: "settings",
        patch: { interests: ["Personal"] },
      });
      assert.deepEqual((await directoryEntry("new_reader")).topics, []);

      // Do not turn an explicit opt-out on a transferred library back on.
      await service(await identity(guest), {
        op: "settings",
        patch: { listed: false },
      });
      await account(guest, {
        ...credentials,
        op: "register",
        handle: "unlisted_reader",
        adopt: true,
      });
      assert.equal(await directoryEntry("unlisted_reader"), undefined);
    } finally {
      await db.end();
    }
  },
);
