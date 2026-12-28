import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { POST } from "../app/api/route";
import { Duel } from "../app/twins/duel";
import { deal, feedTopics } from "../lib/twin-deal";
import { normalize } from "../lib/content";
import {
  postTopic,
  pickDeck,
  twinDeck,
  twinMix,
  type PickPost,
} from "../lib/twin-library";
import Twins from "../app/twins/twins";
import { TasteCard } from "../app/twins/card";
import {
  clean,
  mixProfile,
  compareTaste,
  personality,
  mixVariety,
  type Taste,
  type Habits,
  lane,
  invite,
  match,
  parseInvite,
  persona,
  suggestions,
  validName,
  validPicks,
} from "../lib/twins";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { ingest } from "../lib/import";
import samples from "./samples.json";
import { twinFeed } from "../lib/twin-feed";
const examples = [
  ["Music", "Vinyl", "Indie rock"],
  ["Anime", "Movies", "Horror"],
  ["Gaming", "Chess", "Indie games"],
  ["Open source", "Coding", "AI"],
  ["Art", "Books", "Design"],
  ["Travel", "Coffee", "Food"],
  ["Memes", "Podcasts", "Cats"],
];
const a = { name: "रोहन", picks: ["Music", "Chess", "Indie rock"] };
const b = { name: "Zoë", picks: ["indie rock", "Gaming", "Python"] };

test("a one-card invitation and a result make Unicode-safe link round trips", () => {
  assert.deepEqual(parseInvite(invite(a)), [a]);
  assert.deepEqual(parseInvite(invite(a, b)), [a, b]);
  assert.deepEqual(parseInvite(""), []);
  assert.equal(parseInvite("#v2=bad"), null);
  assert.equal(parseInvite("#v1=" + "A".repeat(1400)), null);
  assert.equal(parseInvite(invite(a, b, a)), null);
  assert.equal(parseInvite(invite({ ...a, name: "<script>" })), null);
  assert.equal(parseInvite(invite({ ...a, picks: ["One", "Two"] })), null);
  assert.equal(
    parseInvite(invite({ ...a, picks: ["Music", "music", "Guitar"] })),
    null,
  );
  assert.equal(clean("  Indie  rock "), "Indie rock");
  assert.equal(validPicks(["ＲＯＣＫ", "rock", "Guitar"]), false);
  assert.equal(validName("a".repeat(17)), false);
});
test("exact matches reserve their topics before partial credit, with no reuse", () => {
  const pair = match(a.picks, b.picks);
  assert.equal(pair.score, 50);
  assert.deepEqual(
    pair.pairs.map((p) => p.points),
    [0, 1, 2],
  );
  assert.equal(
    match(["Chess", "Gaming", "Football"], ["Tennis", "Movies", "Coffee"])
      .score,
    17,
  );
  assert.equal(match(["xq", "xy", "xz"], ["de", "ef", "gh"]).score, 0);
  assert.equal(
    match(["Jazz", "Music", "Books"], ["jazz", "Guitar", "books"]).score,
    83,
  );
  for (const left of [...examples, a.picks, b.picks]) {
    assert.equal(match(left, [...left].reverse()).score, 100);
    for (const right of [...examples, a.picks, b.picks]) {
      assert.equal(match(left, right).score, match(right, left).score);
      assert.deepEqual(
        match(left, right)
          .pairs.map((p) => p.right)
          .sort(),
        [...right].sort(),
      );
    }
  }
});
test("Twins opens on the skippable intro without a result or preselected answers", () => {
  const html = renderToStaticMarkup(createElement(Twins));
  assert.match(html, /Skip intro/);
  assert.match(html, /Scrollmates/);
  assert.match(html, /smStage/);
  assert.match(html, /What’s your internet personality/);
  assert.doesNotMatch(html, /tasteCard|The Crate Digger|ttResult/);
  const picker = renderToStaticMarkup(
    createElement(Duel, {
      choices: [],
      manual: true,
      setChoices() {},
      submit() {},
      solo() {},
      mode() {},
    }),
  );
  assert.match(picker, /Add your own interest/);
  assert.match(picker, /Play posts/);
  assert.doesNotMatch(picker, /tasteCard|ttResult/);
});

test("deals adapt, avoid skipped posts and replay a friend's choices without bias toward the winner", () => {
  const pool: PickPost[] = [
    "Cat",
    "Skincare",
    "Travel",
    "Makeup",
    "Coffee",
    "Dogs",
    "Gaming",
  ].map((topic, i) => ({
    topic,
    source: i % 2 ? "Reddit" : "YouTube",
    title: topic,
    author: "Author " + i,
    url: "https://example.org/" + i,
    video: false,
    mindcase: false,
  }));
  const picks = [{ topic: "Skincare", rival: "Travel" }];
  const hand = deal(pool, picks, ["Gaming"], 13)!;
  assert(hand.some((o) => o.topic === "Makeup"));
  assert(!hand.some((o) => ["Skincare", "Travel", "Gaming"].includes(o.topic)));
  assert.deepEqual(hand, deal(pool, picks, ["Gaming"], 13));
  assert.equal(deal(pool.slice(0, 1), [], [], 10), undefined);
  const first = {
    v: 2 as const,
    name: "",
    picks: ["Skincare", "Dogs", "Coffee"],
    rivals: ["Travel", "A niche", "Cat"],
  };
  const second = { ...first, picks: first.rivals, rivals: first.picks };
  for (let i = 0; i < 3; i++) {
    const earlier = first.picks.slice(0, i).map((topic) => ({ topic }));
    const pair = deal(pool, earlier, [], 19, first)!;
    assert.deepEqual(pair, deal(pool, earlier, [], 19, second));
    assert.deepEqual(
      pair.map((c) => c.topic).sort(),
      [first.picks[i], first.rivals[i]].sort(),
    );
    if (i === 1)
      assert.equal(pair.find((c) => c.topic === "A niche")?.post, undefined);
  }
});
test("deal again favors unseen interests and skips do not revive old questions", () => {
  const pool: PickPost[] = [
    "Tea",
    "Skating",
    "Cars",
    "Pasta",
    "History",
    "Drawing",
  ].map((topic, i) => ({
    topic,
    title: topic,
    source: "Reddit",
    url: "https://example.org/" + i,
    mindcase: false,
    author: "A",
    video: false,
  }));
  const first = deal(pool, [], [], 18)!.map((x) => x.topic);
  const second = deal(pool, [], [], 18, undefined, first)!;
  assert(second.every((c) => !first.includes(c.topic)));
});
test("titles, communities and niche hashtags support labels, unrelated body text and spam do not", () => {
  const base = {
    ...normalize("YouTube", samples.YouTube[0]),
    community: "",
    title: "A reminder before December ends",
    body: "By the way, I enjoy anime.",
  };
  assert.equal(postTopic(base), undefined);
  assert.equal(
    postTopic({ ...base, title: "How I build my tables #Woodturning" }),
    "Woodturning",
  );
  assert.equal(
    postTopic({ ...base, source: "Reddit", community: "r/Bookbinding" }),
    "Bookbinding",
  );
  assert.equal(
    postTopic({ ...base, title: "My indie game is finally ready" }),
    "Indie game",
  );
  const spam = {
    ...base,
    source: "GitHub" as const,
    title: "user/roblox-auto-farm",
  };
  assert.deepEqual(pickDeck([{ data: spam, mindcase: false }], []), []);
});
test("profile titles use the full mix, stay stable on reorder and preserve custom interests", () => {
  assert.equal(suggestions.flat().length, 84);
  for (const term of suggestions.flat()) assert(lane(term), term);
  const paths = ["Music", "Movies", "Gaming", "Food"].flatMap((a) =>
    ["Football", "Travel", "Anime", "Art"].flatMap((b) =>
      ["Photography", "Cooking", "Tech", "Concerts"].map((c) => [a, b, c]),
    ),
  );
  assert(new Set(paths.map((p) => mixProfile(p).title)).size >= 50);
  for (const p of paths)
    assert.equal(mixProfile(p).title, mixProfile([...p].reverse()).title);
  assert.equal(
    mixProfile(["Skincare", "Makeup", "Tokyo on film"]).title,
    "Style + Film",
  );
  assert(
    mixProfile(["Shelf fungi", "Makeup", "Matte nails"]).title.includes(
      "Shelf fungi",
    ),
  );
  assert.equal(
    match(
      ["Makeup", "Skincare", "A niche"],
      ["Sneakers", "Makeup", "Another niche"],
      true,
    ).score,
    50,
  );
  assert.equal(
    match(
      ["Makeup", "Skincare", "A niche"],
      ["Makeup", "Skincare", "A niche", "Dogs", "Art"],
      true,
    ).score,
    75,
  );
});
test("new invites round-trip eight interests, unwrap only intended fields and reject invalid challenges", () => {
  const profile = {
    v: 2 as const,
    name: "猫".repeat(16),
    picks: Array.from({ length: 8 }, (_, i) => "山".repeat(31) + i),
    rivals: Array.from({ length: 8 }, (_, i) => "空".repeat(31) + i),
  };
  assert.deepEqual(parseInvite(invite(profile)), [profile]);
  const maxProfile: Taste = { ...profile, habits: [1, 0] };
  const url = "https://unfeed.yaxh.tech/twins" + invite(maxProfile, maxProfile);
  assert.equal(parseInvite(new URL(url).hash)?.length, 2);
  assert.match(
    renderToStaticMarkup(
      createElement(TasteCard, {
        profile: maxProfile,
        friend: maxProfile,
        url,
      }),
    ),
    /100% match/,
  );
  const simple = { v: 2 as const, name: profile.name, picks: profile.picks };
  assert.deepEqual(parseInvite(invite(profile, profile)), [simple, simple]);
  assert.equal(
    parseInvite(invite({ ...profile, rivals: profile.picks })),
    null,
  );
  assert.equal(parseInvite(invite({ ...profile, rivals: ["Bad"] })), null);
  assert.equal(
    parseInvite(invite({ ...profile, picks: ["Cat", "cat", "Indie"] })),
    null,
  );
  assert.equal(
    parseInvite(invite({ ...simple, picks: simple.picks.concat("one more") })),
    null,
  );
});
test("saved feeds prioritize common interests and make space for both players", () => {
  const topics = feedTopics(
    ["Cats", "Art", "Travel", "Gaming", "Tech", "Piano", "Music", "Film"],
    ["Dogs", "Books", "Coffee", "Music", "Film", "Games", "Chess", "Tech"],
  );
  assert.deepEqual(topics, [
    "Tech",
    "Music",
    "Film",
    "Cats",
    "Dogs",
    "Art",
    "Books",
    "Travel",
  ]);
});
test("public deck and mix queries are bounded and cannot contain nicknames", async () => {
  for (const query of [
    { op: "twinDeck", page: -1 },
    { op: "twinDeck", page: 4 },
    { op: "twinDeck", page: 0, name: "private" },
    { op: "twinMix", picks: a.picks, diversity: 200 },
    { op: "twinMix", picks: a.picks, habits: [0, 0] },
    { op: "twinMix", picks: a.picks, name: "private" },
    { op: "twinMix", picks: a.picks, friend: ["cats"] },
    { op: "twinMix", picks: ["one", "One", "two"] },
    { op: "twinMix", picks: suggestions[0] },
  ])
    await assert.rejects(service("test", query), { name: "ZodError" });
});

test("the test cases cover every persona, and an invite keeps the answers hidden", () => {
  assert.equal(persona(["Music", "Gaming", "Chess"]), "play");
  assert.equal(persona(["Unknown", "Art", "Gaming"]), "art");
  assert.equal(new Set(examples.map(persona)).size, 7);
  for (const page of suggestions) assert.equal(new Set(page).size, 12);
  const inviteCard = renderToStaticMarkup(
    createElement(TasteCard, { profile: a, hidden: true }),
  );
  assert.doesNotMatch(inviteCard, /Music|Chess|Crate Digger/);
  assert.match(
    renderToStaticMarkup(createElement(TasteCard, { profile: a, friend: b })),
    /50% match/,
  );
});
test("the public feed request accepts only topics", async () => {
  for (const input of [
    { picks: ["Movies"] },
    { picks: ["Movies", "movies", "Chess"] },
    { picks: a.picks, friend: ["Books"] },
    { picks: a.picks, name: "secret" },
    { picks: ["#", "&", "Movies"] },
    { picks: ["Music", "Games", "x".repeat(25)] },
  ])
    await assert.rejects(service("test", { op: "twinFeed", ...input }), {
      name: "ZodError",
    });
});

test(
  "Twins ranks only completed, visible posts and never saves a visitor’s choices",
  { skip: !process.env.TEST_DB },
  async () => {
    const id = randomUUID();
    const person = "twins-test-" + id;
    const picks = ["Python", "Music", "Gaming"];
    const read = () => twinFeed(person, picks);
    async function expectEmpty() {
      assert.deepEqual((await read()).posts, []);
      assert.deepEqual((await twinDeck(person, 0)).posts, []);
      assert.deepEqual((await twinMix(person, picks)).posts, []);
    }
    try {
      await expectEmpty();
      await db.query(
        "insert into runs(id,slot,source,query,reserved,status,job) values($1,$2,'YouTube','Python',0,'completed','fixture')",
        [id, person],
      );
      await ingest("YouTube", samples.YouTube.slice(0, 2), id);
      for (const data of [
        await twinDeck(person, 0),
        await twinMix(person, picks),
        await twinMix(person, ["Gaming", "Comedy", "Anime"], picks),
        await twinMix(person, picks, [], 40),
      ]) {
        assert.ok(data.posts.length > 0 && data.posts.length <= 2);
        assert.ok(
          data.posts.every(
            (p) =>
              p.source === "YouTube" &&
              p.mindcase &&
              p.url.startsWith("https://"),
          ),
        );
      }
      // The overlapping recent and Mindcase windows must not duplicate posts.
      const guest = await twinMix(person, picks);
      assert.equal(
        new Set(guest.posts.map((post) => post.url)).size,
        guest.posts.length,
      );
      assert.equal(guest.topicProviders, null);
      const member = randomUUID();
      assert.ok(Array.isArray((await twinMix(member, picks)).topicProviders));
      await db.query("insert into profiles values($1,$2)", [
        member,
        { interests: [], muted: [], paused: true },
      ]);
      assert.equal((await twinMix(member, picks)).topicProviders, null);
      assert.equal(
        (
          await db.query("select from write_window where person like $1", [
            "pick:" + member + ":%",
          ])
        ).rowCount,
        0,
      );
      const { posts } = await read();
      assert.ok(posts.length > 0 && posts.length <= 2);
      assert.ok(
        posts.every(
          (p) => p.mindcase && p.topic === "Python" && p.source === "YouTube",
        ),
      );
      // A shared link may be the visitor's first page, before a guest cookie exists.
      const body = JSON.stringify({ op: "twinFeed", picks });
      const response = await POST(
        new NextRequest("http://localhost:3000/api", {
          method: "POST",
          headers: {
            host: "localhost:3000",
            origin: "http://localhost:3000",
            "content-type": "application/json",
            "content-length": String(Buffer.byteLength(body)),
          },
          body,
        }),
      );
      assert.equal(response.status, 200);
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
      assert.deepEqual(await response.json(), { posts });
      assert.deepEqual(
        (await twinFeed(person, ["Music", "Gaming", "Books"])).posts,
        [],
      );
      const mix = await twinFeed(person, ["Music", "Gaming", "Books"], b.picks);
      assert.deepEqual(mix.posts, posts);
      assert.equal(
        (await db.query("select from profiles where person=$1", [person]))
          .rowCount,
        0,
      );
      await db.query("insert into profiles values($1,$2)", [
        person,
        { muted: ["Python"], interests: [] },
      ]);
      await expectEmpty();
      await db.query("update profiles set preferences=$2 where person=$1", [
        person,
        { interests: [], muted: [], platforms: ["X"] },
      ]);
      await expectEmpty();
      await db.query("delete from profiles where person=$1", [person]);
      await db.query("update runs set job=null where id=$1", [id]);
      await expectEmpty();
      await db.query(
        "update runs set job='fixture',status='failed' where id=$1",
        [id],
      );
      await expectEmpty();
      await db.query("update runs set status='completed' where id=$1", [id]);
      await db.query(
        "insert into reactions(person,post,kind) select $1,id,'hidden' from posts where run=$2",
        [person, id],
      );
      await expectEmpty();
      assert.ok((await twinFeed("another", picks)).posts.length);
      await db.query(
        "insert into removed(target) select id from posts where run=$1",
        [id],
      );
      assert.deepEqual((await twinFeed("another", picks)).posts, []);
      assert.deepEqual((await twinDeck("another", 0)).posts, []);
      assert.deepEqual((await twinMix("another", picks)).posts, []);
    } finally {
      await db.end();
    }
  },
);

test("Scrollmates combines two decisions and seven interest groups, independent of pick order", () => {
  const styles: Habits[] = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ];
  const titles = new Set<string>();
  for (const lead of [
    "Music",
    "Movies",
    "Gaming",
    "Coding",
    "Makeup",
    "Travel",
    "Tide pools",
  ]) {
    for (const habits of styles) {
      const taste: Taste = { name: "", v: 2, habits, picks: [lead] };
      titles.add(personality(taste)!.title);
    }
  }
  assert.equal(titles.size, 28);
  const me: Taste = { ...a, v: 2, habits: [1, 1] };
  assert.equal(personality(me)!.title, "The Group Chat DJ");
  assert.equal(
    personality({ ...me, picks: [...a.picks].reverse() })!.title,
    personality(me)!.title,
  );
  assert.equal(personality(a), undefined);
  assert.deepEqual(
    [
      mixVariety(),
      mixVariety([1, 0]),
      mixVariety([1, 1]),
      mixVariety([1, 0], [1, 1]),
    ],
    [85, 40, 96, 68],
  );
});
test("Both styles count in the exported score only if both players answered", () => {
  const old: Taste = { ...a, v: 2 };
  const save: Taste = { ...old, habits: [0, 0] };
  const send: Taste = { ...old, habits: [1, 1] };
  assert.equal(compareTaste(save, send).score, 60);
  assert.equal(compareTaste(send, save).score, 60);
  assert.equal(compareTaste(send, send).score, 100);
  assert.equal(compareTaste(save, { ...send, habits: [0, 1] }).score, 80);
  assert.deepEqual(compareTaste(save, old), match(a.picks, a.picks, true));
  assert.match(
    renderToStaticMarkup(
      createElement(TasteCard, { profile: save, friend: send }),
    ),
    /60% match/,
  );
  const me = { ...save, rivals: ["Books", "Puppies", "Cats"] };
  assert.match(invite(me), /^#v3=/);
  assert.deepEqual(parseInvite(invite(me)), [me]);
  assert.deepEqual(parseInvite(invite(me, send)), [save, send]);
  assert.deepEqual(parseInvite(invite(me, old)), [save, old]);
  for (const answers of [[1, 0, 1], ["1", 1], [1], [-1, 1], false]) {
    const hash =
      "#v3=" +
      Buffer.from(JSON.stringify([["", a.picks, answers]])).toString(
        "base64url",
      );
    assert.equal(parseInvite(hash), null);
  }
});
