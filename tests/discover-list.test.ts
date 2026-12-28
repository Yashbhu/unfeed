import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Market } from "../app/market";
import { suggestedFeeds } from "../lib/market";
import { base, type Algo } from "../lib/model";
import type { Entry } from "../lib/discovery";

const paper: Algo = {
  id: "paper",
  public: true,
  collection: false,
  config: {
    ...base,
    name: "Paper",
    topics: ["Paper"],
    sources: ["Reddit", "X"],
  },
  matchingSources: ["Reddit"],
  mine: false,
  curator: "amy",
  following: false,
  followers: 0,
  parent: null,
  revision: 1,
  updatedAt: 1,
};
const post: Entry = {
  id: "origami",
  source: "Reddit",
  community: "origami",
  excerpt: "I folded a paper crane",
  url: "https://example.org/origami",
  author: "Amy",
  creator: "amy",
};
const noop = () => {};
function directory(search = "", algos = [paper], filter = "All") {
  return renderToStaticMarkup(
    createElement(Market, {
      algos,
      character: "Off",
      entries: [post],
      imported: ["Reddit", "X"],
      filter,
      search,
      searchFor: noop,
      filterBy: noop,
      go: noop,
      create: noop,
      remix: noop,
      edit: noop,
      follow: (a) => createElement("button", null, "Follow " + a.config.name),
      samples: false,
      loading: false,
      memoryKey: "discover-test",
    }),
  );
}

test("Discover starts with a public list and keeps filters and previews out of the way", () => {
  const html = directory("", [
    paper,
    { ...paper, id: "secret", public: false },
  ]);
  assert.match(html, /aria-expanded="false" aria-controls="discoverFilters"/);
  assert.match(html, /id="discoverFilters" hidden/);
  assert.match(html, /href="\/\?feed=paper"/);
  assert.match(html, /Follow Paper/);
  assert.doesNotMatch(
    html,
    /secret|<dialog|<aside|discoveryTabs|resultPost|marketPreview/,
  );
});
test("Search shows posts alongside feeds and offers the full list when both match", () => {
  const html = directory(
    "paper",
    Array.from({ length: 5 }, (_, i) => ({ ...paper, id: "paper" + i })),
  );
  assert.equal(html.match(/class="playMix"/g)?.length, 3);
  assert.match(html, /See all feeds/);
  assert.match(html, /folded a paper crane/);
  assert.match(html, /href="https:\/\/example.org\/origami"/);
  assert.match(directory("crane"), /folded a paper crane/);
});
test("Discover falls back to existing posts without dropping an active platform restriction", () => {
  assert.match(directory("", []), /folded a paper crane/);
  const filtered = directory("", [paper], "X");
  assert.doesNotMatch(filtered, /folded a paper crane|Follow Paper/);
  assert.match(filtered, /Clear filters/);
  assert.match(directory("", [], "Reddit"), /folded a paper crane/);
});
test("Equally relevant suggestions show distinct names first and keep every link", () => {
  const feeds = [
    paper,
    { ...paper, id: "paper2" },
    {
      ...paper,
      id: "stone",
      config: { ...paper.config, name: "Stone", topics: ["Stone"] },
    },
  ];
  for (const day of [5, 9, 25, 100]) {
    const sorted = suggestedFeeds(feeds, [], ["Reddit"], day);
    assert.equal(new Set(sorted.slice(0, 2).map((a) => a.config.name)).size, 2);
    assert.deepEqual(sorted.map((a) => a.id).sort(), [
      "paper",
      "paper2",
      "stone",
    ]);
    assert.equal(
      suggestedFeeds(feeds, ["Paper"], ["Reddit"], day)[2].id,
      "stone",
    );
  }
});

test("Following a suggestion keeps the reader's place", () => {
  const rows = [paper, { ...paper, id: "other" }];
  const order = (feeds: Algo[]) =>
    suggestedFeeds(feeds, [], ["Reddit"], 51).map((a) => a.id);
  const before = order(rows);
  assert.deepEqual(
    order(rows.map((a) => ({ ...a, following: a.id === before[1] }))),
    before,
  );
});
