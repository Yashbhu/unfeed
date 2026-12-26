import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ReaderNav } from "../app/reader-nav";
import { feedIssue } from "../lib/feed-issue";
import { base } from "../lib/model";
test("Feed errors identify the failing field and its limit", () => {
  const ok = { ...base, name: "My reading list" };
  assert.equal(feedIssue(ok), "");
  assert.equal(feedIssue({ ...ok, name: "a".repeat(55) }), "");
  assert.match(feedIssue({ ...ok, name: "a".repeat(56) }), /55.*name/);
  assert.match(feedIssue({ ...ok, name: "  " }), /name/);
  assert.match(feedIssue({ ...ok, topics: Array(9).fill("a") }), /8 topics/);
  assert.match(feedIssue({ ...ok, topics: ["a".repeat(51)] }), /50 characters/);
  assert.match(feedIssue({ ...ok, sources: [] }), /source/);
  assert.match(
    feedIssue({ ...ok, weights: [0, 0, 0, 0, 0] }),
    /ranking weight/,
  );
  assert.match(feedIssue({ ...ok, topics: [], strict: true }), /topic/);
});
test("Reader tabs keep their order and one active destination across route and editor changes", () => {
  const noop = () => {};
  for (const [page, editing, active, origin] of [
    ["Home", false, "Home"],
    ["Explore", false, "Discover"],
    ["Saved", false, "Saved"],
    ["My feeds", false, "Library"],
    ["Explore", true, "Create feed"],
    ["Feed", false, "Home"],
    ["Feed", false, "Library", "My feeds"],
    ["Feed", false, "Discover", "Explore"],
    ["Feed", true, "Create feed", "My feeds"],
  ] as const) {
    const html = renderToStaticMarkup(
      createElement(ReaderNav, {
        page,
        editing,
        canBack: !!origin,
        origin,
        ready: true,
        go: noop,
        create: noop,
        preferences: noop,
        graph: noop,
        friends: null,
      }),
    );
    assert.match(html, /<a href="\/" class="word">unfeed\.<\/a>/);
    const nav = html.split("<nav")[1].split("</nav>")[0];
    assert.deepEqual(
      [...nav.matchAll(/<button[^>]*aria-label="([^"]+)"/g)].map((m) => m[1]),
      ["Home", "Discover", "Create feed", "Saved", "Library"],
    );
    const current = [...nav.matchAll(/<button[^>]*aria-current="page"[^>]*>/g)];
    assert.equal(current.length, 1);
    assert.ok(current[0][0].includes('aria-label="' + active + '"'));
  }
});

test("Signed-in wordmarks bypass the personal feed redirect", () => {
  const noop = () => {};
  const html = renderToStaticMarkup(
    createElement(ReaderNav, {
      page: "Home",
      editing: false,
      canBack: false,
      handle: "reader",
      ready: true,
      go: noop,
      create: noop,
      preferences: noop,
      graph: noop,
      friends: null,
    }),
  );
  assert.match(html, /<a href="\/\?view=Discover" class="word">unfeed\.<\/a>/);
});

test("The graph shortcut waits for both posts and interactive navigation", () => {
  const noop = () => {};
  for (const ready of [false, true]) {
    for (const interactive of [false, true]) {
      const html = renderToStaticMarkup(
        createElement(ReaderNav, {
          page: "Home",
          editing: false,
          canBack: false,
          ready,
          interactive,
          go: noop,
          create: noop,
          preferences: noop,
          graph: noop,
          friends: null,
        }),
      );
      const shortcut = html.match(/<button class="navGraph"[^>]*>/)?.[0];
      assert.ok(shortcut);
      assert.equal(shortcut.includes("disabled"), !(ready && interactive));
    }
  }
});
