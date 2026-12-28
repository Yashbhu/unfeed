import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { POST } from "../app/api/route";
import { rounds, roundOptions } from "../lib/twin-rounds";
import { Picker } from "../app/twins/picker";
import Twins from "../app/twins/twins";
import { TasteCard } from "../app/twins/card";
import {
  clean,
  nextTopics,
  validTopic,
  invite,
  match,
  parseInvite,
  persona,
  suggestions,
  topicDeck,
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
test("Twins opens on a skippable intro and four choices without showing a result", () => {
  const markup = renderToStaticMarkup(createElement(Twins));
  assert.match(markup, /Skip intro/);
  assert.match(markup, /Quick play/);
  assert.match(markup, /Pick topics/);
  assert.equal((markup.match(/class="ttAnswer"/g) ?? []).length, 4);
  assert.doesNotMatch(
    markup,
    /tasteCard|The Crate Digger|Reveal my card|ttResult/,
  );
});
test("manual mode preserves the custom picker without a preview card", () => {
  const markup = renderToStaticMarkup(
    createElement(Picker, {
      game: false,
      picks: [],
      comparing: false,
      setGame() {},
      setPicks() {},
      submit() {},
    }),
  );
  assert.match(markup, /Pick 3 interests/);
  assert.equal((markup.match(/data-long=/g) ?? []).length, 12);
  assert.match(markup, /Add your own interest/);
  assert.doesNotMatch(
    markup,
    /tasteCard|The Crate Digger|Alex|Reveal my card|ttResult|See another card/,
  );
});

test("quick rounds have enough distinct choices and use the same interests as the picker", () => {
  assert.equal(rounds.length, 3);
  const all = new Set(suggestions.flat());
  assert.equal(all.size, 84);
  for (const tag of all) assert(validTopic(tag), tag);
  for (const [i, round] of rounds.entries()) {
    const tags = round.choices.map(([tag]) => tag);
    assert.equal(new Set(tags).size, 16);
    assert(tags.every((tag) => all.has(tag)));
    for (const picks of [[], ["Music", "FOOTBALL"], tags.slice(0, 3)]) {
      for (let page = 0; page < 4; page++) {
        const options = roundOptions(i, page, picks).map(([topic]) => topic);
        assert.equal(new Set(options).size, 4);
        assert(
          options.every(
            (topic) =>
              !picks.some((p) => p.toLowerCase() === topic.toLowerCase()),
          ),
        );
      }
    }
  }
  const path = rounds.map((_, i) => roundOptions(i, 0, [])[0][0]);
  assert(validPicks(path));
  assert.equal(match(path, [...path].reverse()).score, 100);
});
test("a full shuffle cycle reaches all suggestions with two picks pinned", () => {
  for (const picks of [
    ["Music", "Chess"],
    ["My custom pick", "Another one"],
  ]) {
    let keys = topicDeck(suggestions[0], suggestions[0], picks);
    const positions = picks.map((p) => keys.indexOf(p));
    const seen = new Set(keys);
    for (let i = 0; i < 9; i++) {
      keys = nextTopics(keys, picks);
      assert.deepEqual(
        picks.map((p) => keys.indexOf(p)),
        positions,
      );
      assert.equal(new Set(keys).size, 12);
      keys.forEach((t) => seen.add(t));
    }
    assert(suggestions.flat().every((t) => seen.has(t)));
  }
});

test("shuffle holds selected keys steady, including custom topics", () => {
  const [first, next] = suggestions;
  const picks = ["Chess", "Music", "Window gardens"];
  const deck = topicDeck(first, first, picks);
  const shuffled = topicDeck(deck, next, picks);
  for (const label of picks) {
    assert(deck.includes(label));
    assert.equal(deck.indexOf(label), shuffled.indexOf(label));
  }
  assert.equal(new Set(shuffled).size, 12);
  assert.deepEqual(
    topicDeck(first, first, ["music", "CHESS"]).map((t) => t.toLowerCase()),
    first.map((t) => t.toLowerCase()),
  );
  const repeated = topicDeck(shuffled, first, picks);
  assert.equal(new Set(repeated).size, 12);
  assert.deepEqual(topicDeck(shuffled, next, []), next);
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
    try {
      assert.deepEqual((await read()).posts, []);
      await db.query(
        "insert into runs(id,slot,source,query,reserved,status,job) values($1,$2,'YouTube','Python',0,'completed','fixture')",
        [id, person],
      );
      await ingest("YouTube", samples.YouTube.slice(0, 2), id);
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
      assert.deepEqual((await read()).posts, []);
      await db.query("update profiles set preferences=$2 where person=$1", [
        person,
        { interests: [], muted: [], platforms: ["X"] },
      ]);
      assert.deepEqual((await read()).posts, []);
      await db.query("delete from profiles where person=$1", [person]);
      await db.query("update runs set job=null where id=$1", [id]);
      assert.deepEqual((await read()).posts, []);
      await db.query(
        "update runs set job='fixture',status='failed' where id=$1",
        [id],
      );
      assert.deepEqual((await read()).posts, []);
      await db.query("update runs set status='completed' where id=$1", [id]);
      await db.query(
        "insert into reactions(person,post,kind) select $1,id,'hidden' from posts where run=$2",
        [person, id],
      );
      assert.deepEqual((await read()).posts, []);
      assert.ok((await twinFeed("another", picks)).posts.length);
      await db.query(
        "insert into removed(target) select id from posts where run=$1",
        [id],
      );
      assert.deepEqual((await twinFeed("another", picks)).posts, []);
    } finally {
      await db.end();
    }
  },
);
