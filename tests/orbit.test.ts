import { layoutRows } from "../lib/graph-layout";
import { constellation } from "../lib/constellation";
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

test("The server lays out a bounded page without changing the ranking or expanding the graph", () => {
  const posts = Array.from({ length: 65 }, (_, i) => ({
    ...rows[i % rows.length],
    post: { ...rows[i % rows.length].post, id: "p" + i },
  }));
  const links = [link("p0", "p1"), link("p5", "p6")];
  const snapshot = layoutRows(posts, links);
  assert.deepEqual(layoutRows([], links), []);
  assert.deepEqual(
    snapshot,
    layoutRows(posts, [
      ...links,
      link("p0", "p60"),
      link("p0", "missing"),
      link("p2", "p2"),
    ]),
  );
  assert.equal(snapshot.filter((r) => r.xyz).length, 60);
  assert.ok(posts.every((row, i) => !row.xyz && row.post === snapshot[i].post));
  assert.ok(
    snapshot
      .slice(0, 60)
      .every(
        (r) =>
          r.xyz?.length === 3 &&
          r.xyz.every((v) => Number.isInteger(v) && Math.abs(v) <= 1020),
      ),
  );
  assert.notDeepEqual(snapshot, layoutRows(posts, []));
});

test("Both views use the server coordinates, including after a source change", () => {
  const links = [link("p0", "p1")];
  const posts = layoutRows(rows, links);
  const all = universe(posts, links, []);
  for (const lens of ["all", "cross", "X"] as const) {
    const selection = throughLens(all, lens);
    for (const body of arrange(selection, selection.worlds).nodes) {
      if (body.row)
        assert.deepEqual(
          [body.x, body.y, body.z],
          posts[body.row.index].xyz!.map((v) => v / 1000),
        );
    }
  }
  const branches = [
    { label: "Studio", kind: "interest" as const, posts: [0, 2, 3] },
  ];
  const net = constellation(posts, links, branches);
  assert.deepEqual(
    net.positions,
    constellation(posts, links, branches).positions,
  );
  assert.equal(net.dots.length, Object.keys(net.positions).length);
  assert.equal(net.positions.p0.x, (posts[0].xyz![0] / 1000) * 490);
  for (const { x, y } of Object.values(net.positions))
    assert.ok(Number.isFinite(x) && Number.isFinite(y));
});
