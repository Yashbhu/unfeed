import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { ActiveFilters, FeedBoundary } from "../app/reader-refinements";
import { defaultHomeHours, type PostAge } from "../lib/model";

const noop = () => {};
const reader = {
  prefs: { interests: ["Makeup"], muted: [] },
  age: defaultHomeHours as PostAge,
  source: "All",
  disabled: false,
  allSources: noop,
  update: noop,
};
const filters = {
  ...reader,
  sort: "personal",
  ranked: noop,
  samples: false,
  empty: false,
};
const edge = { ...reader, limitedVideo: false, count: 0, edit: noop };
test("default reading adds no filter bar and each changed option has its own reset", () => {
  assert.equal(html(createElement(ActiveFilters, filters)), "");
  const mark = html(
    createElement(ActiveFilters, {
      ...filters,
      age: 24,
      source: "YouTube",
      prefs: { ...reader.prefs, qualityOnly: true, language: "en" },
      sort: "latest",
    }),
  );
  for (const term of [
    "Clear source filter",
    "Reset date filter",
    "Return to ranked order",
    "Turn off quality filter",
    "Clear language filter",
  ])
    assert.ok(mark.includes(term), term);
  assert.equal((mark.match(/<button/g) || []).length, 5);
});
test("the first empty-state action reverses the restrictive source before suggesting sign-in", () => {
  const mark = html(
    createElement(FeedBoundary, {
      ...edge,
      source: "YouTube",
      review: { action: noop, label: "Sign in to find more posts" },
    }),
  );
  assert.match(mark, /No matches on YouTube/);
  assert.match(mark, /Makeup · Last 7 days/);
  assert.match(mark, /Show all sources<\/button><details>.*Sign in/);
  assert.equal(
    html(
      createElement(ActiveFilters, {
        ...filters,
        empty: true,
        source: "YouTube",
      }),
    ),
    "",
  );
});
test("sparse reading keeps other posts optional and still gives an exit at all time", () => {
  const mark = html(
    createElement(FeedBoundary, { ...edge, count: 1, beyond: noop }),
  );
  assert.match(mark, /1 match in the last 7 days/);
  assert.match(mark, /Browse other posts/);
  const last = html(createElement(FeedBoundary, { ...edge, count: 2, age: 0 }));
  assert.match(last, /2 matches/);
  assert.match(last, /Edit topics/);
  assert.doesNotMatch(last, /older posts|Sign in/);
});
