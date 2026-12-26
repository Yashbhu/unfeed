import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { accountSummary, type Roster } from "../lib/friends";
import { service } from "../lib/service";
import { base } from "../lib/model";

test(
  "Private follow matches require mutual sharing and friendships require acceptance",
  { skip: !process.env.TEST_DB },
  async () => {
    const [a, b, c, d] = Array.from({ length: 4 }, () => randomUUID());
    const people = [a, b, c, d];
    const name = (person: string) => "test" + person.slice(0, 8);
    const feed = "shared-" + a,
      hidden = "hidden-" + a,
      other = "other-" + a;
    const roster = (id: string, change?: object) =>
      service(id, { op: "friends", change }) as Promise<Roster>;
    const toggle = (id: string, enabled = true) =>
      roster(id, { action: "discover", enabled });
    const send = (id: string, to: string, action = "request") =>
      roster(id, { action, handle: name(to) });
    const pending = async (id: string) =>
      (await db.query(accountSummary, [id])).rows[0].incoming;
    const follow = (person: string, id: string, on = true) =>
      service(person, { op: "follow", id, on });
    const row = async (id: string, peer: string) =>
      (await roster(id)).people.find((r) => r.handle === name(peer));
    try {
      for (const p of people)
        await db.query(
          "insert into accounts(id,handle,salt,verifier) values($1,$2,'','')",
          [p, name(p)],
        );
      for (const id of [feed, hidden, other])
        await db.query(
          "insert into algorithms(id,owner,config,public) values($1,$2,$3,$4)",
          [
            id,
            id === other ? d : c,
            { ...base, name: id === hidden ? "Secret" : "Shared" },
            id !== hidden,
          ],
        );
      await assert.rejects(roster("guest"));
      await assert.rejects(
        roster(a, { action: "accept", handle: name(b), person: b }),
      );
      await follow(a, feed);
      await follow(b, feed);
      await follow(d, other);
      await db.query(
        "insert into follows(person,algorithm) values ($1,$3),($2,$3)",
        [a, b, hidden],
      );
      assert.equal((await roster(a)).enabled, false);
      assert.deepEqual(
        (await toggle(a)).people.map((p) => p.handle),
        [name(c)],
      );
      await assert.rejects(send(a, b));
      await toggle(b);
      await toggle(d);
      assert.equal((await roster(a)).people.length, 2);
      assert.deepEqual(await row(a, b), {
        handle: name(b),
        state: "match",
        count: 1,
        topics: [],
        topicCount: 0,
        shared: [{ id: feed, name: "Shared" }],
      });
      await assert.rejects(send(a, a));
      await assert.rejects(send(a, d));
      await toggle(c);
      assert.equal((await row(b, c))?.count, 1);
      await db.query("insert into removed(target) values($1)", [feed]);
      assert.equal((await roster(a)).people.length, 0);
      await db.query("delete from removed where target=$1", [feed]);
      await follow(b, feed, false);
      await assert.rejects(send(a, b));
      await follow(b, feed);
      await send(a, b);
      assert.equal(await pending(b), 1);
      assert.equal((await row(b, a))?.state, "incoming");
      await assert.rejects(send(a, b, "accept"));
      await assert.rejects(send(b, a, "cancel"));
      await send(a, b, "cancel");
      assert.equal(await pending(b), 0);
      await send(a, b);
      await toggle(b, false);
      assert.equal(await pending(b), 0);
      assert.equal(await row(a, b), undefined);
      await toggle(b);
      const race = await Promise.allSettled([send(a, b), send(b, a)]);
      assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
      const [sender, recipient] =
        race[0].status === "fulfilled" ? [a, b] : [b, a];
      await send(recipient, sender, "accept");
      assert.equal((await row(a, b))?.state, "friends");
      assert.equal((await row(b, a))?.state, "friends");
      await toggle(a, false);
      assert.deepEqual((await row(b, a))?.shared, []);
      await toggle(a);
      await send(b, a, "remove");
      await send(a, b);
      await send(b, a, "decline");
      await assert.rejects(send(a, b));
      await db.query(
        "update friend_links set changed=now()-interval '8 days' where sender=$1",
        [a],
      );
      await send(a, b);
      await service(b, { op: "connect", mode: "block", handle: name(a) });
      assert.equal(await pending(b), 0);
      assert.equal(await row(b, a), undefined);
      assert.equal(await row(a, b), undefined);
      await assert.rejects(send(a, b));
      await assert.rejects(send(b, a));
      await service(b, { op: "connect", mode: "off", handle: name(a) });
      assert.equal((await row(a, b))?.state, "match");
      await db.query("insert into removed(target) values($1)", ["@" + name(b)]);
      assert.equal(await row(a, b), undefined);
      await assert.rejects(roster(b));
    } finally {
      await db.query("delete from removed where target=any($1::text[])", [
        [feed, "@" + name(b)],
      ]);
      await db.query("delete from follows where person=any($1::text[])", [
        people,
      ]);
      await db.query("delete from algorithms where owner=any($1::text[])", [
        people,
      ]);
      await db.query("delete from accounts where id=any($1::uuid[])", [people]);
      await db.end();
    }
  },
);
