import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST } from "../app/api/profile/route";
import { account, identity } from "../lib/account";
import { db } from "../lib/db";
import { handleSchema, HandleTaken } from "../lib/handle";
import { sessionCookie } from "../lib/session-cookie";
import { checkHandle, saveProfile, StaleProfile } from "../lib/profile-store";
import { base } from "../lib/model";
import { service } from "../lib/service";

test("handles accept @ and normalize case without silently dropping characters", () => {
  assert.equal(handleSchema.parse(" @Reader_1 "), "reader_1");
  for (const bad of ["", "ab", "@@test", "two words", "a-b", "x".repeat(25)])
    assert.ok(!handleSchema.safeParse(bad).success);
});
test(
  "handles are unique across signups and edits, preserved through login and never reassigned",
  { skip: !process.env.TEST_DB },
  async () => {
    const token = () => randomBytes(32).toString("hex");
    const password = token();
    const register = (handle: string) =>
      account(token(), { op: "register", handle, password });
    const edit = {
      details: { name: "Shared Name", bio: "", sticker: null, tint: "Rose" },
      revision: null,
      listed: true,
      hideSuggestions: false,
      photo: "remove",
      publicTopics: [],
    };
    try {
      const [alice, bob] = await Promise.all([
        register("alice_1"),
        register("bob_1"),
      ]);
      const a = await identity(alice),
        b = await identity(bob);
      const preview = (cookie: string, handle: string) => {
        const body = JSON.stringify({ op: "checkHandle", handle });
        return POST(
          new NextRequest("http://localhost/api/profile", {
            method: "POST",
            body,
            headers: {
              host: "localhost",
              origin: "http://localhost",
              "content-length": String(body.length),
              "content-type": "application/json",
              cookie: sessionCookie + "=" + cookie,
            },
          }),
        );
      };
      assert.equal((await preview(token(), "new_name")).status, 401);
      const taken = await (await preview(alice, "@BOB_1")).json();
      assert.equal(taken.available, false);
      assert.equal(taken.suggestions.length, 3);
      assert.equal(
        (await (await preview(alice, taken.suggestions[0])).json()).available,
        true,
      );
      await assert.rejects(
        saveProfile(a, { ...edit, handle: "BOB_1" }),
        HandleTaken,
      );
      const { rows } = await db.query(
        "select account from profile_cards where account=$1",
        [a],
      );
      assert.equal(rows.length, 0);
      const feed = await service(a, {
        op: "save",
        publish: true,
        config: { ...base, name: "Public feed" },
      });
      assert.ok("id" in feed);
      const saved = await saveProfile(a, { ...edit, handle: "@My_Name" });
      assert.equal(saved.handle, "my_name");
      await assert.rejects(
        saveProfile(a, { ...edit, handle: "new_name" }),
        StaleProfile,
      );
      assert.equal((await checkHandle(a, "alice_1")).available, true);
      assert.equal((await checkHandle(b, "alice_1")).available, false);
      await assert.rejects(register("ALICE_1"), /taken/i);
      const page = await service(b, { op: "read" });
      assert.ok("people" in page && "algos" in page);
      assert.equal(page.people[0].handle, "my_name");
      assert.equal(page.people[0].storageHandle, undefined);
      assert.equal(
        page.algos.find((f) => f.id === feed.id)?.curator,
        "my_name",
      );
      const login = await account(token(), {
        op: "login",
        handle: "@MY_NAME",
        password,
      });
      assert.equal(await identity(login), a);
      await assert.rejects(
        account(token(), { op: "login", handle: "alice_1", password }),
        /Check your handle/,
      );
      const owner = await service(a, { op: "read" });
      assert.ok("storageHandle" in owner && owner.storageHandle === "alice_1");
      const race = await Promise.allSettled([
        saveProfile(a, {
          ...edit,
          revision: saved.card.revision,
          handle: "winner",
        }),
        saveProfile(b, { ...edit, handle: "WINNER" }),
      ]);
      assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
      assert.ok(
        race.some(
          (r) => r.status === "rejected" && r.reason instanceof HandleTaken,
        ),
      );
      const who = await db.query(
        "select id from accounts where handle='winner'",
      );
      assert.equal(who.rowCount, 1);
      const winner = who.rows[0].id;
      const row = race.find((r) => r.status === "fulfilled");
      assert.ok(row && row.status === "fulfilled");
      await db.query("insert into removed(target) values('@winner')");
      await assert.rejects(
        saveProfile(winner, {
          ...edit,
          revision: row.value.card.revision,
          handle: "escape",
        }),
        HandleTaken,
      );
    } finally {
      await db.end();
    }
  },
);
