import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { base } from "../lib/model";
import { service } from "../lib/service";
import type { MatchPage, Roster } from "../lib/friends";

test(
  "Automatic suggestions use public signals, filter before paging and revalidate invitations",
  { skip: !process.env.TEST_DB },
  async () => {
    const users: string[] = Array.from({ length: 17 }, () => randomUUID());
    const [
      me,
      creator,
      dual,
      topic,
      hidden,
      unlisted,
      secret,
      muted,
      ...others
    ] = users;
    const prefix = "pick" + me.slice(0, 6);
    const handle = (p: string) =>
      prefix + users.indexOf(p).toString().padStart(2, "0");
    const feed = (id: string) => prefix + "-" + id;
    const profile = (id: string, preferences: object) =>
      service(id, {
        op: "prefs",
        prefs: { interests: [], muted: [], ...preferences },
      });
    const request = (id: string, p: string, action = "request") =>
      service(id, {
        op: "friends",
        change: { action, handle: handle(p) },
      }) as Promise<Roster>;
    const roster = (
      id = me,
      filter: MatchPage["filter"] = "top",
      after?: MatchPage["after"],
    ) =>
      service(id, {
        op: "friends",
        page: { filter, after },
      }) as Promise<Roster>;
    const picks = (r: Roster) => r.people.filter((p) => p.state === "match");
    const add = async (
      id: string,
      owner: string,
      topics: string[],
      pub = true,
    ) => {
      await db.query(
        "insert into algorithms(id,owner,config,public) values($1,$2,$3,$4)",
        [feed(id), owner, { ...base, name: "Test " + id, topics }, pub],
      );
    };
    try {
      for (const person of users)
        await db.query(
          "insert into accounts(id,handle,salt,verifier) values($1,$2,'','')",
          [person, handle(person)],
        );
      await profile(me, {
        interests: ["Ceramics", "Street   art", "Type", "Synths"],
      });
      await profile(dual, {
        listed: true,
        publicTopics: ["Ceramics", "ceramics"],
      });
      await profile(topic, {
        listed: true,
        publicTopics: ["CERAMICS", "street art", "Synths", "Other"],
      });
      await profile(unlisted, {
        listed: false,
        publicTopics: ["Ceramics"],
        interests: ["Type"],
      });
      await profile(hidden, {
        listed: true,
        publicTopics: ["Synths"],
        hideSuggestions: true,
      });
      await profile(muted, { listed: true, publicTopics: ["Type"] });
      await add("secret", secret, ["Street art"], false);
      await add("dual", dual, ["ceramics"]);
      await add("one", creator, []);
      await add("other", creator, []);
      for (const id of ["one", "other", "dual"])
        await service(me, { op: "follow", id: feed(id), on: true });
      await service(muted, {
        op: "connect",
        handle: handle(me),
        mode: "block",
      });
      for (const p of others)
        await profile(p, { listed: true, publicTopics: ["type"] });
      const first = await roster();
      assert.equal(first.enabled, false);
      assert.equal(picks(first).length, 5);
      assert.deepEqual(
        picks(first)
          .slice(0, 3)
          .map((p) => p.handle),
        [creator, dual, topic].map(handle),
      );
      assert.equal(picks(first)[1].topicCount, 1);
      assert.equal(picks(first)[2].topicCount, 3);
      assert(!picks(first)[2].topics.includes("Other"));
      const seen = picks(first).map((p) => p.handle);
      const next = await roster(me, "top", first.next!);
      assert.equal(picks(next).length, 5);
      seen.push(...picks(next).map((p) => p.handle));
      const end = await roster(me, "top", next.next!);
      assert.equal(picks(end).length, 2);
      assert.equal(end.next, null);
      seen.push(...picks(end).map((p) => p.handle));
      assert.deepEqual(seen, [creator, dual, topic, ...others].map(handle));
      const algo = await roster(me, "algorithms");
      assert.deepEqual(
        picks(algo).map((p) => p.handle),
        [creator, dual].map(handle),
      );
      assert.equal(algo.next, null);
      assert.equal(
        picks(await roster(me, "interests"))[0].handle,
        handle(topic),
      );
      assert(
        !(await roster(topic)).people.some((p) => p.handle === handle(me)),
      );
      for (const p of [hidden, secret, unlisted, muted])
        await assert.rejects(request(me, p));
      await request(me, topic);
      const received = (await roster(topic)).people.find(
        (p) => p.handle === handle(me),
      )!;
      assert.equal(received.state, "incoming");
      assert.deepEqual(received.topics, []);
      assert.deepEqual(received.shared, []);
      await request(topic, me, "accept");
      assert.equal(
        (await roster()).people.find((p) => p.handle === handle(topic))?.state,
        "friends",
      );
      assert.equal(picks(await roster()).length, 5);
      await profile(dual, {
        listed: true,
        publicTopics: ["Ceramics"],
        hideSuggestions: true,
      });
      await assert.rejects(request(me, dual));
      await profile(others[0], { listed: false, publicTopics: ["type"] });
      await assert.rejects(request(me, others[0]));
      await db.query("update algorithms set public=false where owner=$1", [
        creator,
      ]);
      await assert.rejects(request(me, creator));
      assert.equal(picks(await roster(me, "algorithms")).length, 0);
      await assert.rejects(
        service(me, { op: "friends", page: { filter: "unknown" } }),
      );
      await assert.rejects(
        service(me, {
          op: "friends",
          page: { filter: "top", after: { score: -1, handle: "bogus" } },
        }),
      );
    } finally {
      await db.query("delete from profiles where person=any($1::text[])", [
        users,
      ]);
      await db.query("delete from follows where person=any($1::text[])", [
        users,
      ]);
      await db.query("delete from algorithms where owner=any($1::text[])", [
        users,
      ]);
      await db.query("delete from accounts where id=any($1::uuid[])", [users]);
      await db.end();
    }
  },
);
