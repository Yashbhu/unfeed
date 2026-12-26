import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { languageFilter, validateLanguage } from "../lib/language";
import { normalize } from "../lib/content";
import { base } from "../lib/model";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { rank } from "../lib/rank";
import samples from "./samples.json";

const texts = {
  en: "I spent all summer building a tiny camera and testing it with my friends.",
  ja: "今日は東京の街を歩きながら新しいカメラで写真を撮りました。",
  zh: "我今天带着新相机在城市里走了一整天，拍了很多漂亮的照片。",
};
const post = (body: string) => ({
  ...normalize("Reddit", samples.Reddit[0]),
  community: "",
  author: "テスト",
  title: "",
  body,
  id: randomUUID(),
});

test("Only reliable title and body language matches pass, without trusting authors or URLs", async () => {
  const filter = await languageFilter("en");
  assert.ok(filter.matches(post(texts.en)));
  assert.ok(filter.matches({ ...post(""), title: texts.en }));
  assert.ok(
    !filter.matches(post(texts.ja + " https://example.org/in/english")),
  );
  assert.ok(!filter.matches(post(texts.zh)));
  assert.ok(
    !filter.matches(
      post("@someone 🎬 https://example.org/this-is-a-really-long-link"),
    ),
  );
  assert.deepEqual(filter.summary(), {
    languages: ["en", "ja", "zh"],
    languageMiss: false,
  });
  assert.ok((await languageFilter()).matches(post("🎬")));
  await assert.rejects(validateLanguage("zz"));
});
test("Language is applied before the top 60 and after explicit exclusions", async () => {
  const filter = await languageFilter("ja");
  const posts = Array.from({ length: 65 }, (_, idx) => ({
    ...post(""),
    title: "A short story " + idx,
  }));
  const target = post(texts.ja);
  const excluded = post(texts.zh);
  const result = rank(
    [...posts, target, excluded],
    base,
    { interests: [], muted: [] },
    { liked: [], saved: [], hidden: [excluded.id], authors: [], words: [] },
    Date.now(),
    "latest",
    undefined,
    undefined,
    filter.matches,
  );
  assert.deepEqual(
    result.map((r) => r.post.id),
    [target.id],
  );
  assert.ok(!filter.summary().languages.includes("zh"));
});
test(
  "Language follows the reader across feeds, platform changes, and reloads. Bookmarks and shared rules stay intact",
  { skip: !process.env.TEST_DB },
  async () => {
    const me = randomUUID(),
      other = randomUUID(),
      feed = randomUUID(),
      target = post(texts.ja);
    const read = (body: object = {}, id = me) =>
      service(id, { op: "read", home: true, ...body }) as Promise<any>;
    const choose = (language: string, reader: object = {}) =>
      service(me, {
        op: "settings",
        patch: { language },
        reader,
      }) as Promise<any>;
    try {
      assert.match(
        (await db.query("select current_schema() n")).rows[0].n,
        /^unfeed_test_/,
      );
      await db.query(
        "insert into posts(id,source,published,data) values($1,'Reddit',now(),$2)",
        [target.id, target],
      );
      await db.query(
        "insert into algorithms(id,owner,config,public) values($1,$2,$3,true)",
        [feed, other, { ...base, name: "Photo journal" }],
      );
      const { reader } = await choose("ja");
      assert.deepEqual(
        reader.items.map((r: any) => r.post.id),
        [target.id],
      );
      assert.equal(reader.links.length, 0);
      assert.equal((await read()).prefs.language, "ja");
      assert.deepEqual(
        (await read({ home: false, id: feed })).items.map(
          (r: any) => r.post.id,
        ),
        [target.id],
      );
      assert.ok((await read({}, other)).items.length > 1);
      assert.ok(
        (await read({ preview: { ...base, name: "Test" } })).items.length > 1,
      );
      const noMatch = await read({ channel: "YouTube" });
      assert.equal(noMatch.items.length, 0);
      assert.equal(noMatch.languageMiss, true);
      await service(me, {
        op: "react",
        kind: "saved",
        id: target.id,
        on: true,
      });
      const english = await choose("en", { id: feed, order: "latest" });
      assert.ok(english.reader.items.length);
      assert.ok(
        !english.reader.items.some((r: any) => r.post.id === target.id),
      );
      assert.equal(
        (await read({ saved: true, home: false })).items[0].post.id,
        target.id,
      );
      await assert.rejects(choose("xx"));
      assert.equal((await read()).prefs.language, "en");
      assert.ok(
        (await choose("all")).reader.items.some(
          (r: any) => r.post.id === target.id,
        ),
      );
    } finally {
      await db.end();
    }
  },
);
