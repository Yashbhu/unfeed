import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Landing } from "../app/landing";
import { ReaderNav } from "../app/reader-nav";
import { Friends } from "../app/friends";
import { Studio } from "../app/spaces";
import { original } from "../lib/model";
import type { State } from "../app/home";

const noop = () => {};
test("Landing prioritizes reading and still links directly to the feed library", () => {
  for (const signed of [false, true]) {
    const html = renderToStaticMarkup(
      createElement(Landing, {
        signed,
        navigate: noop,
        localLink: noop,
        theme: original,
        join: noop,
        platforms: [],
        studio: noop,
        feeds: [],
        entries: [],
        samples: false,
        create: noop,
        library: noop,
        prefs: { interests: [], muted: [] },
        readTopics: async () => {},
        build: noop,
        userKey: "guest",
      }),
    );
    const top = html.split("<nav")[1].split("</nav>")[0];
    assert.doesNotMatch(top, /Friends|Studio/);
    assert.doesNotMatch(html, /Sign out|class="signOut"/);
    assert.match(html, /href="\/\?view=My%20feeds">My feeds/);
    assert.ok(
      top.includes(
        'href="/?view=Home">' + (signed ? "My feed" : "Browse feed") + "</a>",
      ),
    );
    assert.match(top, /href="#how"/);
    assert.match(html, /href="\/\?view=Explore"/);
    assert.match(html.split("<footer")[1], /Studio/);
  }
});
test("Only members have the Friends shortcut and its accessible request count", () => {
  for (const handle of [null, "reader"]) {
    const html = renderToStaticMarkup(
      createElement(ReaderNav, {
        page: "Studio",
        editing: false,
        canBack: true,
        ready: true,
        handle,
        go: noop,
        create: noop,
        preferences: noop,
        graph: noop,
        friends: createElement(Friends, {
          handle,
          incoming: 2,
          go: noop,
          updated: noop,
        }),
      }),
    );
    if (handle) assert.match(html, /aria-label="Friends, 2 incoming requests"/);
    else assert.doesNotMatch(html, /friendButton/);
    assert.match(
      html,
      /class="navStudio"[^>]*aria-label="Studio"[^>]*aria-current="page"/,
    );
    assert.doesNotMatch(html, />Studio<\/span>|>Friends<\/span>/);
  }
});
test("The reader keeps its action row across routes and puts sign-out only inside the account menu", () => {
  for (const page of [
    "Home",
    "Explore",
    "Saved",
    "My feeds",
    "Studio",
    "Profile",
    "Feed",
    "People",
    "Liked",
  ]) {
    for (const handle of [null, "reader"]) {
      for (const editing of [false, true]) {
        const html = renderToStaticMarkup(
          createElement(ReaderNav, {
            page,
            editing,
            handle,
            ready: true,
            canBack: true,
            friends: null,
            go: noop,
            create: noop,
            preferences: noop,
            graph: noop,
          }),
        );
        const [bar, menu] = html.split("<dialog");
        assert.doesNotMatch(html, /Post connections|Your graph/);
        assert.match(menu, />Graph<\/button>/);
        const controls = [
          ...bar.split("</nav>")[1].matchAll(/<button class="([^"]+)"/g),
        ].map((m) => m[1]);
        assert.deepEqual(
          controls,
          [
            "primary make",
            "navGraph",
            "navStudio",
            ...(handle ? [] : ["signin"]),
            "openMenu",
          ],
          page,
        );
        assert.doesNotMatch(bar, /Sign out/);
        assert.equal(menu.includes("Sign out"), !!handle);
        if (handle)
          assert.ok(menu.indexOf("Sign out") > menu.indexOf("Send feedback"));
      }
    }
  }
});
test("Studio offers a single reset and only shows Apply with pending edits", () => {
  for (const dirty of [false, true]) {
    const html = renderToStaticMarkup(
      createElement(Studio, {
        data: { prefs: { theme: original, stickers: [] } } as unknown as State,
        busy: false,
        act: async () => {},
        go: noop,
        settings: async () => {},
        preview: noop,
        browse: noop,
        advanced: noop,
        t: original,
        dirty,
        reset: noop,
      }),
    );
    assert.equal(html.includes(">Apply<"), dirty);
    assert.equal(html.includes("Discard changes"), dirty);
    assert.match(html, /Reset style/);
    assert.doesNotMatch(html, /curator styles|>Applied</i);
  }
});
