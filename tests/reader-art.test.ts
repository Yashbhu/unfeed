import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { VectorMap } from "../app/vector-map";
import type { Personal } from "../app/my-graph";
import { Peeker } from "../app/peek";
import { Mascot } from "../app/decals";
import { branchId, branches } from "../lib/personal";
import type { Ranked } from "../lib/rank";

test("Each peeking face has just one pair of hands, including the moving version", () => {
  for (const look of ["Peek", "Cat", "Phones"] as const) {
    const moving = render(createElement(Peeker, { look, reverse: true }));
    const fixed = render(createElement(Mascot, { look }));
    assert.match(moving, /data-docked="false"/);
    assert.match(fixed, /data-docked="true"/);
    assert.match(fixed, /preserveAspectRatio="xMinYMid meet"/);
    for (const markup of [moving, fixed]) {
      assert.equal(markup.match(/class="wallGrip"/g)?.length, 1);
      assert.equal(markup.match(/<rect /g)?.length, 6);
      assert.equal(markup.match(/class="followEye"/g)?.length, 2);
    }
  }
  assert.equal(render(createElement(Mascot, { look: "Off" })), "");
});

const topics = ["ClaudeCode", "TopologyAI", "NewswireDW"];
const posts = topics.map(
  (label, i) =>
    ({
      post: {
        source: "Reddit",
        id: String(i),
        author: "Author",
        title: "Story " + i,
        body: "",
        community: "r/" + label,
      },
      hits: [label],
      interests: [label],
      evidence: [],
    }) as unknown as Ranked,
);
function display(
  nodes: Personal["nodes"],
  i: number | undefined,
  paused = false,
) {
  return render(
    createElement(VectorMap, {
      close: () => {},
      links: [],
      loading: false,
      samples: false,
      focus: "",
      feedName: "Test",
      personal: {
        paused,
        ranked: true,
        tune: () => {},
        nodes,
        initial: i !== undefined && nodes[i] ? branchId(nodes[i]) : undefined,
      },
      items: posts,
      read: () => {},
    }),
  );
}
test("Three single matches stay distinct, open directly by topic, and contain no model diagnostics", () => {
  const list = branches(posts, topics, true);
  assert.deepEqual(
    list.map((g) => g.posts),
    [[0], [1], [2]],
  );
  assert.equal(display(list, undefined).match(/class="topicStar"/g)?.length, 3);
  for (let i = 0; i < 3; i++) {
    const markup = display(list, i);
    assert.match(markup, new RegExp(topics[i]));
    assert.match(markup, /1 matching post/);
    assert.match(markup, new RegExp("Story " + i));
    assert.equal(markup.match(/class="matchText"/g)?.length, 1);
    assert.match(markup, /Open on Reddit/);
    assert.doesNotMatch(markup, /Related posts/);
    assert.doesNotMatch(markup, /MiniLM|cosine|pgvector|Counts include/);
  }
});
test("Personal graph respects pagination, paused state and empty interests", () => {
  const list = branches(posts, [...topics, "topic four", "topic five"], true);
  const last = display(list, 4);
  assert.match(last, /topic five/);
  assert.match(last, /No matching posts/);
  assert.doesNotMatch(last, /Story 0/);
  assert.match(display(list, undefined), /More interests/);
  assert.doesNotMatch(display(list, 1, true), /TopologyAI|Story/);
  assert.match(display([], 0), /Choose interests/);
});
