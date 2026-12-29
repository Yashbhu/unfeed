import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Entry } from "../lib/discovery";
import type { State } from "../app/home";
import { initialMix } from "../lib/tour";
import { Setup } from "../app/onboarding";
import { selectionValid } from "../app/source-picker";
import {
  firstAction,
  libraryExample,
  setupDraft,
  setupValues,
  topicChoices,
} from "../lib/onboarding";

test("A picked suggestion stays in its slot and survives More ideas", () => {
  const pool = "a b c d e f g h i j k".split(" ");
  const page = topicChoices(pool, [], 0);
  assert.deepEqual(topicChoices(pool, ["B", "f"], 0), page);
  const next = topicChoices(pool, ["b", "f", "custom"], 8);
  assert.equal(next.length, 8);
  assert.deepEqual(topicChoices(pool, [...page], 8).sort(), [...page].sort());
  assert.deepEqual(topicChoices(pool, ["b", "custom", "h"], 0), [
    "a",
    "b",
    "c",
    "d",
    "e",
    "f",
    "h",
    "custom",
  ]);
  assert.ok(next.includes("f") && next.includes("custom"));
  assert.equal(next.filter((t) => t === "b").length, 1);
});
test("Keyboard entry and direct submit share limits and deduplication", () => {
  const value = setupValues(
    ["Analog"],
    " analog, garden，Film,film",
    " ads,Ads,noise",
  );
  assert.deepEqual(value.interests, ["Analog", "garden", "Film"]);
  assert.deepEqual(value.mutes, ["Ads", "noise"]);
  assert.ok(setupValues([], "1,2,3,4,5,6,7,8,9", "").topicIssue);
  assert.ok(setupValues([], "a".repeat(51), "").topicIssue);
  assert.ok(setupValues([], "", "q".repeat(51)).muteIssue);
  assert.ok(
    setupValues(
      [],
      "",
      Array.from({ length: 13 }, (_, i) => String(i)).join(","),
    ).muteIssue,
  );
});
test("Existing setup drafts retain source edits and exclusions", () => {
  const draft = setupDraft.parse({
    step: 1,
    extra: "Film",
    muted: "old",
    interests: ["Photography"],
    platforms: ["Reddit"],
  });
  assert.equal(draft.offset, 0);
  assert.ok(selectionValid(draft.platforms, ["Reddit"]));
  assert.equal(selectionValid(["Instagram"], ["Reddit"]), false);
  assert.equal(selectionValid([], []), false);
});
const row: Entry = {
  id: "a",
  source: "Reddit",
  community: "r/analog",
  creator: "photographer",
  author: "test",
  excerpt: "A rain shower on film",
  url: "https://example.com/post",
};
test("Example links use whole words, honor the last choice and exclude muted creators and deselected platforms", () => {
  const second = { ...row, id: "b", excerpt: "A camera test", author: "Ada" };
  assert.equal(libraryExample([row], ["AI"], ["Reddit"], []), undefined);
  assert.equal(libraryExample([row], ["film"], ["X"], []), undefined);
  assert.equal(
    libraryExample([row], ["analog"], ["Reddit"], ["photographer"]),
    undefined,
  );
  assert.equal(
    libraryExample([row], ["analog"], ["Reddit"], ["rain shower"]),
    undefined,
  );
  assert.equal(
    libraryExample([row, second], ["film", "camera"], ["Reddit"], []),
    second,
  );
  assert.equal(
    libraryExample(
      [{ ...row, url: "javascript:alert(0)" }],
      ["film"],
      ["Reddit"],
      [],
    ),
    undefined,
  );
});
test("First screen offers direct access and keeps future platforms out of the main choices", () => {
  const data = {
    algos: [],
    items: [],
    entries: [row],
    prefs: { interests: ["Film"], muted: [] },
    coverage: [{ source: "Reddit", total: 1, fetched: "" }],
    samples: false,
  } as unknown as State;
  const render = () =>
    renderToStaticMarkup(
      createElement(Setup, {
        data,
        userKey: "guest",
        look: "Peek",
        skip: () => {},
        generate: () => {},
      }),
    );
  const html = render();
  assert.match(html, /Show my feed/);
  assert.match(html, /id="firstOptions" hidden/);
  assert.match(html, /For future imports/);
  assert.ok(html.includes(row.url));
  data.prefs.interests = [];
  data.entries = [{ ...row, excerpt: "A rain shower on #Film" }];
  assert.match(render(), /Generate (Film|analog) feed/i);
  data.prefs.muted = ["photographer"];
  assert.doesNotMatch(render(), /Generate .* feed/i);
  data.prefs.muted = [];
  data.samples = true;
  assert.ok(!render().includes(row.url));
  assert.doesNotMatch(render(), /Generate .* feed/i);
});

test("Start reading adds only new interests and leaves paused or full profiles in preview", () => {
  const mix = { ...initialMix, topics: ["Film", "Garden"] };
  const prefs = { interests: ["film"] };
  assert.deepEqual(firstAction(mix, prefs), {
    kind: "save",
    label: "Add to feed",
    interests: ["film", "Garden"],
  });
  assert.deepEqual(prefs.interests, ["film"]);
  assert.equal(firstAction(mix, { interests: [] }).label, "Generate feed");
  assert.equal(firstAction(initialMix, prefs).kind, "browse");
  assert.equal(firstAction({ ...mix, topics: ["FILM"] }, prefs).kind, "browse");
  assert.equal(firstAction(mix, { ...prefs, paused: true }).kind, "editor");
  assert.equal(
    firstAction(mix, { interests: "a b c d e f g h".split(" ") }).kind,
    "editor",
  );
  for (const field of ["quality", "freshness", "variety"] as const) {
    assert.equal(firstAction({ ...mix, [field]: 99 }, prefs).kind, "editor");
  }
});
test("Small suggestion pages keep typed selections and standalone examples come first", () => {
  const terms = "a b c d e f g h i j k".split(" ");
  assert.deepEqual(topicChoices(terms, [], 0, 5), terms.slice(0, 5));
  assert.deepEqual(topicChoices(terms, ["a", "b", "c"], 5, 5), [
    "f",
    "g",
    "h",
    "i",
    "j",
    "a",
    "b",
    "c",
  ]);
  const reply = { ...row, id: "reply", excerpt: "@photographer which film?" };
  assert.equal(libraryExample([reply, row], ["film"], ["Reddit"], []), row);
  assert.equal(libraryExample([reply], ["film"], ["Reddit"], []), reply);
});
