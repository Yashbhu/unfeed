import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Market } from "../app/market";
import type { Theme } from "../lib/model";

const noop = () => {};
function header(character: Theme["character"], search = "") {
  const html = renderToStaticMarkup(
    createElement(Market, {
      character,
      search,
      entries: [],
      algos: [],
      imported: [],
      filter: "All",
      searchFor: noop,
      filterBy: noop,
      go: noop,
      create: noop,
      follow: () => null,
      remix: noop,
      edit: noop,
      memoryKey: "test",
      samples: false,
      loading: false,
    }),
  );
  const title = html.match(/class="marketTitle">([\s\S]*?)<\/h1>/)?.[1];
  assert.ok(title?.includes("Discover"));
  return title!;
}

test("Discover keeps the selected peeking face in the header even with no results", () => {
  const faces = (["Cat", "Phones", "Peek"] as const).map((look) => {
    const face = header(look, "no results");
    assert.equal(face.match(/class="wallSprite"/g)?.length, 1);
    assert.match(face, /data-docked="true"/);
    assert.equal(face.match(/class="followEye"/g)?.length, 2);
    assert.equal(face.match(/class="wallGrip"/g)?.length, 1);
    return face;
  });
  assert.equal(new Set(faces).size, faces.length);
});

test("Discover respects Skate and No mascot without adding a second face", () => {
  const rider = header("Skate");
  assert.match(rider, /class="littleRider"/);
  assert.doesNotMatch(rider, /wallSprite/);
  assert.doesNotMatch(header("Off"), /<svg|riderLane|peekTile/);
});
