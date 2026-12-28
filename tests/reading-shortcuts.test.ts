import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Home, { type State } from "../app/home";
import { base } from "../lib/model";
import { normalize } from "../lib/content";
import { rank } from "../lib/rank";
import samples from "./samples.json";

const prefs = { interests: [], muted: [] };
const history = { liked: [], saved: [], hidden: [], authors: [], words: [] };
const post = normalize("Reddit", samples.Reddit[0]);
const home: State = {
  people: [],
  handle: null,
  algos: [],
  coverage: [],
  versions: [],
  samples: false,
  items: rank(
    [post],
    { ...base, windowHours: 0 },
    prefs,
    history,
    Date.parse(post.date),
    "personal",
  ),
  languages: ["en", "ja"],
  prefs,
  history,
};
function render(patch: Partial<State> = {}) {
  return renderToStaticMarkup(
    createElement(Home, {
      initialPage: "Home",
      initialId: "",
      initialData: { ...home, ...patch },
      clerkEnabled: false,
      googleEnabled: false,
      loginFailed: false,
    }),
  );
}

test("Home puts picks and language before the first post without opening feed options", () => {
  for (const handle of [null, "reader"]) {
    const html = render({ handle });
    const start = html.indexOf('class="readingShortcuts"');
    const firstPost = html.indexOf("data-post=");
    assert.ok(start > 0 && firstPost > start);
    const shortcuts = html.slice(start, firstPost).split("</div>")[0];
    assert.match(shortcuts, /aria-label="Daily picks"/);
    assert.match(shortcuts, /aria-label="Post language"/);
    assert.match(shortcuts, /value="ja">Japanese/);
    assert.match(shortcuts, /aria-label="Post age"/);
    assert.match(shortcuts, /readerGraph/);
    assert.match(shortcuts, /readerFiltersButton/);
    assert.equal(html.match(/aria-label="Daily picks"/g)?.length, 1);
    assert.equal(html.match(/aria-label="Post language"/g)?.length, 1);
  }
});

test("A saved language is reversible even with no matching post and samples never create daily picks", () => {
  const html = render({
    items: [],
    languages: [],
    prefs: { ...prefs, language: "ja" },
    languageMiss: true,
  });
  assert.match(html, /aria-label="Post language"/);
  assert.match(html, /value="all">All languages/);
  assert.doesNotMatch(html, /aria-label="Daily picks"/);
  assert.doesNotMatch(render({ samples: true }), /aria-label="Daily picks"/);
});
