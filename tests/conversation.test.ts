import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { accountSummary, type FriendRow, type Roster } from "../lib/friends";
import { conversationRequest, type Conversation } from "../lib/conversation";
import { base, type Algo } from "../lib/model";

test("chat inputs reject empty text, oversized picks and spoofed identity", () => {
  const cmd = { op: "conversation", handle: "alice" };
  const change = {
    kind: "text",
    room: randomUUID(),
    nonce: randomUUID(),
    body: "hi",
  };
  assert.ok(conversationRequest.safeParse({ ...cmd, change }).success);
  for (const weights of [
    [0, 0, 0, 0, 0],
    [10, 20, 30, 40],
    [101, -1, 0, 0, 0],
    [1.5, 60, 0, 0, 0],
    [101, 0, 0, 0, 0],
  ]) {
    assert.equal(
      conversationRequest.safeParse({
        ...cmd,
        change: {
          kind: "topics",
          room: change.room,
          nonce: change.nonce,
          revision: 0,
          topics: ["AI"],
          weights,
        },
      }).success,
      false,
    );
  }
  for (const input of [
    { ...cmd, author: randomUUID(), change },
    { ...cmd, after: -1 },
    { ...cmd, change: { ...change, body: "  " } },
    { ...cmd, change: { ...change, replyTo: 0 } },
    { ...cmd, change: { ...change, postId: "" } },
    { ...cmd, change: { ...change, post: { url: "https://example.org" } } },
    {
      ...cmd,
      change: {
        kind: "topics",
        room: change.room,
        nonce: change.nonce,
        topics: ["A"],
        revision: 0,
        note: "x".repeat(281),
      },
    },
    { ...cmd, change: { ...change, body: "x".repeat(1201) } },
    {
      ...cmd,
      change: {
        kind: "topics",
        room: change.room,
        nonce: change.nonce,
        revision: 0,
        topics: Array(5).fill("X"),
      },
    },
  ])
    assert.equal(conversationRequest.safeParse(input).success, false);
});

test(
  "search, private chat and collaborative feed follow the accepted friendship",
  { skip: !process.env.TEST_DB },
  async () => {
    const ids = Array.from({ length: 5 }, () => randomUUID());
    const [a, b, c, hidden, unlisted] = ids;
    const handle = (person: string) => "pal_" + person.slice(0, 8);
    const roster = (person: string, change?: object) =>
      service(person, { op: "friends", change }) as Promise<Roster>;
    const act = (person: string, peer: string, action: string) =>
      roster(person, { handle: handle(peer), action });
    const search = (person: string, query: string) =>
      service(person, { op: "friendSearch", query }) as Promise<FriendRow[]>;
    const chat = (person: string, peer: string, opts: object = {}) =>
      service(person, {
        op: "conversation",
        handle: handle(peer),
        ...opts,
      }) as Promise<Conversation>;
    const read = (person: string, id: string) =>
      service(person, { op: "read", id }) as Promise<{
        algos: Algo[];
        items: { post: { id: string; url: string }; parts: number[] }[];
      }>;
    const unread = async (person: string) =>
      (await db.query(accountSummary, [person])).rows[0].unread;
    try {
      for (const id of ids) {
        await db.query(
          "insert into accounts(id,handle,salt,verifier) values($1,$2,'','')",
          [id, handle(id)],
        );
        await db.query(
          "insert into profiles(person,preferences) values($1,$2)",
          [
            id,
            {
              listed: id !== unlisted,
              hideSuggestions: id === hidden,
              interests: ["never shared " + id],
              muted: [],
            },
          ],
        );
      }
      await db.query(
        "insert into profile_cards(account,revision,details) values($1,$2,$3)",
        [b, randomUUID(), { name: "Mira Luna", bio: "hello" }],
      );
      await assert.rejects(search("guest", "Mira"));
      assert.deepEqual(
        (await search(a, "@" + handle(b).toUpperCase())).map((p) => p.handle),
        [handle(b)],
      );
      assert.equal((await search(a, "luna"))[0].card?.name, "Mira Luna");
      assert.equal((await search(a, "__%")).length, 0);
      for (const peer of [a, hidden, unlisted]) {
        assert.equal((await search(a, handle(peer))).length, 0);
        await assert.rejects(act(a, peer, "request"));
      }
      const fresh = await roster(a);
      assert.equal(fresh.people.length, 0);
      assert.ok(fresh.directory?.some((p) => p.handle === handle(b)));
      assert.ok(!JSON.stringify(fresh).includes("never shared"));
      await act(a, b, "request");
      assert.equal((await search(b, handle(a)))[0].state, "incoming");
      await assert.rejects(chat(a, b));
      await act(b, a, "accept");
      const { room } = await chat(a, b);
      const text = {
        room,
        kind: "text",
        nonce: randomUUID(),
        body: " hello! ",
      };
      await assert.rejects(chat(c, b, { change: text }));
      await assert.rejects(chat("guest", b));
      await assert.rejects(
        chat(a, b, { change: { ...text, room: randomUUID() } }),
      );
      await Promise.all([
        chat(a, b, { change: text }),
        chat(a, b, { change: text }),
      ]);
      const inbox = await chat(b, a);
      assert.equal(inbox.messages.length, 1);
      assert.equal(inbox.messages[0].mine, false);
      assert.equal(inbox.messages[0].body, "hello!");
      assert.equal((await roster(b)).people[0].unread, 1);
      assert.equal(await unread(b), 1);
      assert.equal(
        (await chat(b, a, { seen: inbox.messages[0].id })).readCount,
        1,
      );
      assert.equal(
        (await chat(b, a, { seen: inbox.messages[0].id })).readCount,
        0,
      );
      assert.equal(await unread(b), 0);
      const picks = (revision: number, topics: string[]) => ({
        kind: "topics",
        room,
        nonce: randomUUID(),
        revision,
        topics,
      });
      const proposal = {
        ...picks(0, ["technology", "SpaceX", "technology"]),
        note: "For our satellite project",
      };
      const one = await chat(a, b, { change: proposal });
      assert.equal(one.messages.at(-1)?.body, proposal.note);
      assert.equal(one.messages.at(-1)?.topicCount, 2);
      assert.deepEqual(one.mine, ["technology", "SpaceX"]);
      assert.equal((await chat(a, b, { change: proposal })).revision, 1);
      await assert.rejects(chat(b, a, { change: picks(0, ["AI"]) }));
      const two = await chat(b, a, { change: picks(1, ["AI", "spacex"]) });
      assert.equal(two.feed, one.feed);
      assert.deepEqual(two.theirs, one.mine);
      const id = two.feed!;
      assert.equal(
        (await roster(a)).people.find((p) => p.handle === handle(b))?.blendId,
        id,
      );
      assert.equal((await search(b, handle(a)))[0].blendId, id);
      for (const user of [a, b]) {
        const results = await read(user, id);
        const recipe = results.algos.find((m) => m.id === id)!;
        assert.equal(recipe.public, false);
        assert.deepEqual(recipe.config.topics, ["technology", "AI", "SpaceX"]);
        assert.deepEqual(
          recipe.blendTopics?.mine,
          user === a ? one.mine : two.mine,
        );
        assert.equal(recipe.config.topicSearch, false);
        assert.ok(results.items.length > 0);
      }
      for (const user of [c, "guest"]) {
        const results = await read(user, id);
        assert.ok(!results.algos.some((m) => m.id === id));
        assert.equal(results.items.length, 0);
      }
      assert.deepEqual(await service(a, { op: "read", id, showcase: true }), {
        picks: null,
      });
      await db.query(
        "insert into friend_messages(room,author,nonce,body) select $1,$2,gen_random_uuid(),i::text from generate_series(1,45) i",
        [room, b],
      );
      const page = await chat(a, b);
      assert.equal(page.messages.length, 40);
      assert.equal(page.more, true);
      const earlier = await chat(a, b, { before: page.messages[0].id });
      assert.equal(earlier.messages.length, 8);
      assert.equal(earlier.more, false);
      assert.equal(
        (await chat(a, b, { after: page.messages.at(-1)!.id })).messages.length,
        0,
      );
      await chat(a, b, { change: picks(2, []) });
      const remaining = await chat(b, a);
      assert.deepEqual(remaining.theirs, []);
      assert.equal((await chat(b, a, { change: picks(3, []) })).feed, null);
      assert.equal((await read(a, id)).items.length, 0);
      await chat(b, a, { change: picks(4, ["AI"]) });
      // A friend with no picks can still control their own ranking.
      const beforeTuning = await chat(a, b);
      const unreadBefore = await unread(b);
      const tune = {
        ...picks(beforeTuning.revision, []),
        weights: [0, 64, 0, 0, 0],
      };
      const adjusted = await chat(a, b, { change: tune });
      assert.deepEqual(adjusted.weights, tune.weights);
      assert.equal(adjusted.messages.length, beforeTuning.messages.length);
      assert.equal(await unread(b), unreadBefore);
      assert.equal(
        (await chat(a, b, { change: tune })).revision,
        adjusted.revision,
      );
      await assert.rejects(
        chat(a, b, {
          change: { ...tune, nonce: randomUUID(), weights: [100, 0, 0, 0, 0] },
        }),
      );
      await assert.rejects(chat(c, b, { change: tune }));
      const tuned = await read(a, id);
      assert.deepEqual(tuned.algos[0].config.weights, tune.weights);
      assert.ok(tuned.items.length);
      assert.ok(
        tuned.items.every((item) =>
          item.parts.every((v, i) => i === 1 || v === 0),
        ),
      );
      assert.deepEqual(
        (await read(b, id)).algos[0].config.weights,
        base.weights,
      );
      const both = {
        ...picks(adjusted.revision, ["technology"]),
        note: "Check this out",
        weights: [47, 100, 15, 12, 8],
      };
      const mixed = await chat(a, b, { change: both });
      assert.deepEqual(mixed.mine, both.topics);
      assert.equal(
        (await chat(a, b, { change: both })).revision,
        mixed.revision,
      );
      assert.deepEqual(
        (await read(a, id)).algos[0].config.weights,
        both.weights,
      );
      assert.deepEqual((await chat(b, a)).weights, base.weights);
      const post = (await read(a, id)).items[0].post;
      const pick = {
        ...text,
        nonce: randomUUID(),
        body: "Read the second paragraph",
        postId: post.id,
      };
      const send = (change: object) => chat(a, b, { change });
      await assert.rejects(send({ ...pick, postId: "missing" }));
      const result = await send(pick);
      const sent = result.messages.at(-1)!;
      assert.equal(sent.post?.url, post.url);
      assert.equal(sent.post?.sample, true);
      assert.equal((await send(pick)).messages.at(-1)?.id, sent.id);
      const reply = {
        ...text,
        nonce: randomUUID(),
        body: "I agree",
        replyTo: sent.id,
      };
      const answer = await chat(b, a, { change: reply, after: sent.id });
      assert.deepEqual(answer.messages[0].reply, {
        id: sent.id,
        body: pick.body,
        mine: false,
      });
      const latest = async () =>
        (await read(b, id)).algos.find((m) => m.id === id)!.picks!;
      assert.deepEqual((await latest())[0], {
        id: sent.id,
        mine: false,
        body: pick.body,
        post: sent.post,
      });
      const otherPick = await chat(b, a, {
        change: { ...pick, body: "From me", nonce: randomUUID() },
      });
      const replacement = await send({
        ...pick,
        nonce: randomUUID(),
        body: "Worth revisiting",
      });
      assert.deepEqual(
        (await latest()).map((p) => p.id),
        [replacement.messages.at(-1)!.id, otherPick.messages.at(-1)!.id],
      );
      assert.equal(
        JSON.stringify(await read(c, id)).includes("Worth revisiting"),
        false,
      );
      await act(a, c, "request");
      await act(c, a, "accept");
      const other = await chat(a, c);
      await assert.rejects(
        chat(a, c, { change: { ...reply, room: other.room } }),
      );
      assert.equal((await chat(a, c)).messages.length, 0);
      await db.query("insert into removed(target) values($1)", [post.id]);
      try {
        assert.deepEqual(await latest(), []);
        const unavailable = (await chat(b, a)).messages.find(
          (m) => m.id === sent.id,
        )!;
        assert.equal(unavailable.unavailable, true);
        assert.equal(unavailable.post, null);
        await assert.rejects(send({ ...pick, nonce: randomUUID() }));
      } finally {
        await db.query("delete from removed where target=$1", [post.id]);
      }
      const run = randomUUID();
      await db.query(
        "insert into runs(id,slot,source,query,reserved,status) select $1::uuid,$1::uuid::text,source,'test',0,'pending' from posts where id=$2",
        [run, post.id],
      );
      try {
        await db.query("update posts set run=$1 where id=$2", [run, post.id]);
        await assert.rejects(send({ ...pick, nonce: randomUUID() }));
        await db.query(
          "update runs set status='completed', job='test' where id=$1",
          [run],
        );
        const verified = await send({ ...pick, nonce: randomUUID() });
        assert.equal(verified.messages.at(-1)?.post?.sample, false);
      } finally {
        await db.query("update posts set run=null where id=$1", [post.id]);
        await db.query("delete from runs where id=$1", [run]);
      }
      await act(a, b, "remove");
      assert.ok(!(await read(b, id)).algos.some((m) => m.id === id));
      await assert.rejects(chat(b, a));
      await act(a, b, "request");
      await act(b, a, "accept");
      const again = await chat(a, b);
      assert.notEqual(again.room, room);
      assert.deepEqual(again.weights, base.weights);
      await assert.rejects(chat(a, b, { room, seen: sent.id }));
      assert.equal(again.messages.length, 0);
      await assert.rejects(chat(a, b, { change: text }));
      const newId = (
        await chat(a, b, { change: { ...picks(0, ["AI"]), room: again.room } })
      ).feed!;
      await act(b, a, "block");
      assert.equal((await search(a, handle(b))).length, 0);
      assert.equal((await search(b, handle(a))).length, 0);
      await assert.rejects(chat(b, a));
      assert.equal((await read(a, newId)).items.length, 0);
      assert.equal(
        (
          await db.query(
            "select count(*)::int n from friend_messages where room=any($1::uuid[])",
            [[room, again.room]],
          )
        ).rows[0].n,
        0,
      );
    } finally {
      await db.query("delete from profiles where person=any($1::text[])", [
        ids,
      ]);
      await db.query("delete from accounts where id=any($1::uuid[])", [ids]);
      await db.end();
    }
  },
);
