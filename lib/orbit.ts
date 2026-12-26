import { branchId, type Branch } from "./personal";
import type { Ranked } from "./rank";
import { topicGroups } from "./topics";
import { connections } from "./trails";
import type { VectorLink } from "./vectors";
import type { Source } from "./platforms";

export const pageSize = 4;
export type World = {
  id: string;
  label: string;
  kind: Branch["kind"] | "topic";
  members: string[];
  color: number;
};
export type Lens = Source | "all" | "cross";
export function postName(post: Ranked["post"]) {
  return (
    (post.title || post.body || post.author)
      .replace(/https?:\/\/\S+/g, "")
      .trim() || post.author
  );
}

// Keep the index from the reader, including when a lens hides earlier posts.
export function universe(
  items: Ranked[],
  links: VectorLink[],
  personal: Branch[],
) {
  const rows = items
    .slice(0, 60)
    .map(({ post, xyz }, index) => ({ post, xyz, index }));
  const byId = new Map(rows.map((r) => [r.post.id, r]));
  const graph = connections([...byId.keys()], links);
  const pairs = [...graph]
    .flatMap(([a, neighbors]) =>
      neighbors.filter((n) => a < n.id).map(({ edge }) => edge),
    )
    .sort((a, b) => b.similarity - a.similarity);
  const bridges = pairs.filter(
    (e) => byId.get(e.from)!.post.source !== byId.get(e.to)!.post.source,
  );
  const cross = new Set(bridges.flatMap((e) => [e.from, e.to]));
  const worlds: World[] = personal.map((n, i) => ({
    id: branchId(n),
    label: n.label,
    kind: n.kind,
    color: i % pageSize,
    members: n.posts.flatMap((i) => (rows[i] ? [rows[i].post.id] : [])),
  }));
  // With no personal evidence, identify repeated topics within this snapshot only.
  if (!worlds.length)
    for (const group of topicGroups(
      rows.map((r) => r.post),
      pageSize,
    )) {
      worlds.push({
        id: "topic." + group.label,
        kind: "topic",
        label: group.label,
        members: [...group.ids],
        color: worlds.length,
      });
    }
  return {
    rows,
    byId,
    pairs,
    bridges,
    cross,
    worlds,
    sources: [...new Set(rows.map((r) => r.post.source))],
  };
}
export type Universe = ReturnType<typeof universe>;
export function throughLens(all: Universe, lens: Lens) {
  const rows = all.rows.filter(
    ({ post }) =>
      lens === "all" ||
      (lens === "cross" ? all.cross.has(post.id) : post.source === lens),
  );
  const ids = new Set(rows.map((r) => r.post.id));
  const pairs = (lens === "cross" ? all.bridges : all.pairs).filter(
    (e) => ids.has(e.from) && ids.has(e.to),
  );
  const graph = connections([...ids], pairs);
  const worlds = all.worlds.map((w) => ({
    ...w,
    members: w.members.filter((id) => ids.has(id)),
  }));
  return { rows, worlds, pairs, graph };
}
export type Snapshot = ReturnType<typeof throughLens>;
type XYZ = { x: number; y: number; z: number };
export type Node = XYZ & {
  id: string;
  world?: World;
  row?: Universe["rows"][number];
};
export type Camera = {
  yaw: number;
  pitch: number;
  zoom: number;
  dx: number;
  dy: number;
};
export const homeCamera: Camera = { yaw: 0, pitch: 0, zoom: 1, dx: 0, dy: 0 };
export const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

// The backend returns each post's position. Filters keep those positions.
// Older cached snapshots and later saved pages use a linear-time spiral.
export function postPosition(xyz: Ranked["xyz"], i: number, count: number) {
  if (xyz) return { x: xyz[0] / 1000, y: xyz[1] / 1000, z: xyz[2] / 1000 };
  const angle = i * 2.39996,
    r = 0.4 + 0.54 * Math.sqrt((i + 0.5) / count);
  return {
    x: r * Math.cos(angle),
    y: r * Math.sin(angle),
    z: 0.63 * Math.sin(i * 3.813 + 0.41),
  };
}
export function arrange(snapshot: Snapshot, worlds: World[]) {
  const planets: Node[] = worlds.map((world, i) => {
    const angle = [
      [-0.71],
      [-2.46, 0.68],
      [-2.55, -0.55, 1.65],
      [-2.48, -0.76, 0.61, 2.29],
    ][worlds.length - 1][i];
    return {
      id: world.id,
      world,
      x: 0.73 * Math.cos(angle),
      y: 0.76 * Math.sin(angle),
      z: 0.36 * Math.sin(i * 4 + 1),
    };
  });
  const moons: Node[] = snapshot.rows.map((row, i) => ({
    id: row.post.id,
    row,
    ...postPosition(row.xyz, i, snapshot.rows.length),
  }));
  const nodes = [...planets, ...moons];
  const index = new Map(nodes.map((n) => [n.id, n]));
  const edges = [
    ...planets.flatMap((n) =>
      n.world!.members.map((id) => ({
        a: n,
        b: index.get(id)!,
        strength: 0.82,
      })),
    ),
    ...snapshot.pairs.map((e) => ({
      a: index.get(e.from)!,
      b: index.get(e.to)!,
      strength: e.similarity,
    })),
  ];
  return { nodes, edges };
}
export function rotate(p: XYZ, c: Camera) {
  const x = p.x * Math.cos(c.yaw) + p.z * Math.sin(c.yaw),
    back = p.z * Math.cos(c.yaw) - p.x * Math.sin(c.yaw);
  const y = p.y * Math.cos(c.pitch) - back * Math.sin(c.pitch);
  const z = p.y * Math.sin(c.pitch) + back * Math.cos(c.pitch);
  const perspective = 3.6 / (3.6 - z);
  return { x: x * perspective, y: y * perspective, z, perspective };
}

// Relax only the projected positions. This keeps the original graph and camera
// reversible while making labels and tiny satellites easier to pick edge-on.
export function project(
  nodes: Node[],
  camera: Camera,
  width: number,
  height: number,
) {
  const compact = width < 520 || height < 350;
  const unit = Math.min(width, height);
  const core = clamp(unit * 0.107, 24, 66);
  const scale = camera.zoom;
  const magnify = Math.sqrt(scale);
  const positions = nodes.map((n) => {
    const p = rotate(n, camera);
    const r = n.world
      ? clamp(unit * 0.056, 16, 34)
      : clamp(unit * 0.024, 8, 15);
    const size =
      r *
      p.perspective *
      magnify *
      (n.world ? 1 : clamp(1 + p.z * 0.32, 0.68, 1.25));
    const label = n.world
      ? Math.min(
          compact ? 90 : 144,
          n.world.label.length * (compact ? 6.5 : 8.5) + 20,
        )
      : 0;
    return {
      n,
      x: p.x * (width * 0.47 - 10) * scale,
      y: p.y * (height * 0.47 - 8) * scale,
      z: p.z,
      r: size,
      half: Math.max(size, label / 2),
      bottom: size + (n.world ? (compact ? 22 : 27) : 0),
    };
  });
  const center = core * magnify;
  for (let pass = 0; pass < (compact ? 9 : 6); pass++) {
    for (let i = 0; i < positions.length; i++) {
      const a = positions[i];
      for (let j = 0; j < i; j++) {
        const b = positions[j],
          x = a.x - b.x,
          y = a.y - b.y;
        const pad = compact ? 7 : 13;
        const sx = a.half + b.half + pad - Math.abs(x);
        if (sx <= 0) continue;
        const sy =
          (y > 0 ? b.bottom + a.r : a.bottom + b.r) + pad - Math.abs(y);
        if (sy <= 0) continue;
        const share =
          a.n.world === b.n.world
            ? 0.5
            : b.n.world
              ? 0.95
              : a.n.world
                ? 0.05
                : 0.5;
        const dx = sx < sy ? Math.sign(x || 1) * sx : 0,
          dy = sx < sy ? 0 : Math.sign(y || 1) * sy;
        a.x += dx * share;
        a.y += dy * share;
        b.x -= dx * (1 - share);
        b.y -= dy * (1 - share);
      }
      const safeX = center * 1.61 + a.half + 8;
      const safeY = center + (a.y > 0 ? a.r : a.bottom) + 8;
      const d = Math.sqrt((a.x / safeX) ** 2 + (a.y / safeY) ** 2);
      if (d < 1) {
        a.x = (a.x || 0.1) / (d || 0.01);
        a.y = (a.y || 0.1) / (d || 0.01);
      }
      const w = (width / 2) * Math.max(1, scale),
        h = (height / 2) * Math.max(1, scale);
      a.x = clamp(a.x, -w + a.half + 5, w - a.half - 5);
      a.y = clamp(a.y, -h + a.r + 5, h - a.bottom - 5);
    }
  }
  const cx = width / 2 + camera.dx,
    cy = height / 2 + camera.dy;
  for (const p of positions) {
    p.x += cx;
    p.y += cy;
  }
  return {
    positions,
    center,
    cx,
    cy,
    byId: new Map(positions.map((p) => [p.n.id, p])),
  };
}
