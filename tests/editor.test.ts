import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Editor } from "../app/editor";
import { builder, draftKey } from "../app/memory";
import { base, original } from "../lib/model";

const initial = { ...base, name: "Desk radio", topics: ["music"] };
test("legacy drafts retain feed rules and revision without restoring obsolete controls", () => {
  const draft = { initial, original: "radio", revision: 4 };
  assert.deepEqual(builder.parse({ ...draft, manual: false, step: 2 }), draft);
  assert.deepEqual(builder.parse({ ...draft, advanced: true }), {
    ...draft,
    advanced: true,
  });
});
test("create, edit and remix expose the form and save actions immediately", () => {
  for (const restore of [
    {},
    { original: "radio", revision: 4 },
    { fork: "radio" },
  ]) {
    const html = renderToStaticMarkup(
      createElement(Editor, {
        initial,
        coverage: [],
        restore,
        busy: false,
        published: false,
        memoryKey: "test",
        style: original,
        save: () => {},
        cancel: () => {},
        onPreview: () => {},
      }),
    );
    for (const text of [
      "Feed name",
      "Change cover",
      "Desk radio",
      "Topics",
      "Exclude",
      "Sources",
      "Ranking",
      "Advanced settings",
      "Publish",
      restore.original ? "Save changes" : "Save privately",
    ])
      assert.ok(html.includes(text), text);
    assert.doesNotMatch(
      html,
      /Guided chat|Step [0-9]|Send answer|>Manual<|mascot/i,
    );
    if (restore.fork) assert.doesNotMatch(html, /Studio style/);
  }
});

test("new, edit, remix and account draft keys are independent", () => {
  assert.equal(
    new Set([
      draftKey("amy"),
      draftKey("amy", "one"),
      draftKey("amy", undefined, "one"),
      draftKey("amy", "two"),
      draftKey("bob", "one"),
    ]).size,
    5,
  );
});

test("a fresh feed needs an explicit topic or an intentional all-topics preview", () => {
  const html = renderToStaticMarkup(
    createElement(Editor, {
      initial: { ...base, name: "My mix", topics: [] },
      suggested: ["Photography"],
      coverage: [],
      restore: {},
      busy: false,
      published: false,
      memoryKey: "test",
      style: original,
      save: () => {},
      cancel: () => {},
      onPreview: () => {},
    }),
  );
  assert.match(html, /What do you want to follow/);
  assert.match(html, /Photography/);
  assert.match(html, /Start with all topics/);
  assert.doesNotMatch(
    html,
    /Draft saved|Save privately|Publish|Feed name|Advanced settings/,
  );
});
