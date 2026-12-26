import test from "node:test";
import assert from "node:assert/strict";
import {
  arrange,
  homeCamera,
  project,
  rotate,
  throughLens,
  universe,
} from "../lib/orbit";
import type { Ranked } from "../lib/rank";
const rows = ["X", "YouTube", "Reddit", "X"].map(
  (source, i) =>
    ({
      post: {
        id: "p" + i,
        author: "@" + i,
        creator: "@" + i,
        source,
        community: "",
        title: "Studio field recordings",
        body: "",
      },
    }) as Ranked,
);
const link = (from: string, to: string) => ({
  from,
  to,
  similarity: 0.6,
  terms: ["studio"],
});
const map = universe(
  rows,
  [link("p0", "p1"), link("p1", "p0"), link("p1", "outside"), link("p0", "p3")],
  [{ kind: "interest", label: "studio", posts: [0, 1, 2] }],
);
test("Across platforms excludes local-only matches, reversed duplicates and out-of-feed endpoints", () => {
  const view = throughLens(map, "cross");
  assert.deepEqual(
    view.rows.map((r) => r.index),
    [0, 1],
  );
  assert.deepEqual(view.worlds[0].members, ["p0", "p1"]);
  assert.deepEqual(view.pairs, [link("p0", "p1")]);
  assert.equal(view.graph.get("p1")?.[0].id, "p0");
  const single = throughLens(map, "X");
  assert.deepEqual(
    single.rows.map((r) => r.index),
    [0, 3],
  );
  assert.deepEqual(single.worlds[0].members, ["p0"]);
  assert.equal(single.pairs.length, 1);
  assert.equal(map.worlds[0].members.length, 3);
});
test("Guests see only recurring topics from this ranking", () => {
  const guest = universe(rows, [], []);
  assert.ok(guest.worlds.length);
  assert.equal(guest.worlds[0].kind, "topic");
  assert.deepEqual(
    guest.worlds[0].members,
    rows.map((r) => r.post.id),
  );
  assert.equal(universe(rows.slice(0, 1), [], []).worlds.length, 0);
});
test("Layout is repeatable, uses depth and never creates edges by proximity", () => {
  const scene = throughLens(map, "all"),
    layout = arrange(scene, scene.worlds);
  assert.deepEqual(layout, arrange(scene, scene.worlds));
  assert.equal(layout.edges.length, 2 + 3);
  const turned = { ...homeCamera, yaw: Math.PI / 2 };
  const p = rotate({ x: 0, y: 0, z: 0.6 }, turned);
  assert.ok(Math.abs(p.x - 0.6) < 0.001 && Math.abs(p.z) < 0.001);
  for (const [w, h] of [
    [320, 242],
    [390, 330],
    [835, 612],
  ])
    for (const c of [homeCamera, turned]) {
      const view = project(layout.nodes, c, w, h);
      for (const { x, y, r, half, bottom } of view.positions) {
        assert.ok(x >= half && x <= w - half && y >= r && y <= h - bottom);
      }
      assert.equal(view.byId.size, 5);
    }
});
