import type { Theme } from "../lib/model";
import { GripHorizontal } from "lucide-react";
export type Canvas = NonNullable<Theme["canvas"]>;
export type Tile = keyof Canvas;
type Rect = Canvas[Tile];
export const templates: Record<string, Canvas> = {
  Split: {
    Library: [0, 0, 3, 3],
    Feeds: [0, 3, 3, 5],
    Mascot: [0, 8, 3, 4],
    Stream: [3, 0, 6, 12],
    Controls: [9, 0, 3, 12],
  },
  Stack: {
    Library: [0, 0, 4, 3],
    Feeds: [4, 0, 8, 3],
    Mascot: [8, 8, 4, 4],
    Stream: [0, 3, 8, 9],
    Controls: [8, 3, 4, 5],
  },
  Focus: {
    Library: [9, 0, 3, 4],
    Feeds: [9, 4, 3, 5],
    Mascot: [9, 9, 3, 3],
    Stream: [0, 0, 9, 12],
    Controls: [0, 0, 0, 0],
  },
};
export const tiles = Object.keys(templates.Split) as Tile[];
export function layoutStyle(c: Canvas | undefined, k: Tile) {
  if (!c) return;
  const [x, y, w, h] = c[k];
  return {
    "--cell":
      y +
      1 +
      " / " +
      (x + 1) +
      " / span " +
      Math.max(1, h) +
      " / span " +
      Math.max(1, w),
    "--visible": w ? "flex" : "none",
  } as React.CSSProperties;
}
const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(n, max));
function trial(c: Canvas, k: Tile, r: Rect) {
  const [x, y, w, h] = r;
  return tiles.some((t) => {
    const [a, b, m, n] = c[t];
    return k !== t && m && x < a + m && x + w > a && y < b + n && y + h > b;
  })
    ? null
    : { ...c, [k]: r };
}
export function toggle(c: Canvas, k: Tile) {
  if (c[k][2]) return { ...c, [k]: [0, 0, 0, 0] as Rect };
  for (let y = 0; y <= 10; y++)
    for (let x = 0; x <= 10; x++) {
      const v = trial(c, k, [x, y, 2, 2]);
      if (v) return v;
    }
}
export function Handles({
  c,
  k,
  set,
}: {
  c: Canvas;
  k: Tile;
  set: (next: Canvas) => void;
}) {
  const [x, y, w, h] = c[k];
  function shift(dx: number, dy: number, drop = false) {
    const r: Rect = [clamp(x + dx, 0, 12 - w), clamp(y + dy, 0, 12 - h), w, h];
    const ok = trial(c, k, r);
    if (ok) return set(ok);
    if (drop) {
      const other = tiles.find((t) => {
        const [a, b, m, n] = c[t];
        return (
          k !== t &&
          m &&
          x + w / 2 + dx >= a &&
          x + w / 2 + dx < a + m &&
          y + h / 2 + dy >= b &&
          y + h / 2 + dy < b + n
        );
      });
      if (
        other &&
        (other !== "Stream" || w >= 4) &&
        (k !== "Stream" || c[other][2] >= 4)
      )
        set({ ...c, [k]: c[other], [other]: c[k] });
    }
  }
  return (
    <button
      className="tileMove"
      aria-label={"Move " + k}
      title="Drag to move or swap. Arrow keys also work."
      {...gesture(shift)}
    >
      <GripHorizontal />
      {k}
    </button>
  );
}

function gesture(move: (x: number, y: number, drop?: boolean) => void) {
  return {
    onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (!e.key.startsWith("Arrow")) return;
      e.preventDefault();
      move(
        Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft"),
        Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp"),
      );
    },
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      const el = e.currentTarget,
        main = el.closest("main")!;
      const sx = e.clientX,
        sy = e.clientY,
        snapX = (main.clientWidth - 12) / 12,
        snapY = (main.clientHeight - 12) / 12;
      el.setPointerCapture(e.pointerId);
      const run = (p: PointerEvent, drop: boolean) => {
        if (p.pointerId === e.pointerId && el.hasPointerCapture(p.pointerId))
          move(
            Math.round((p.clientX - sx) / snapX),
            Math.round((p.clientY - sy) / snapY),
            drop,
          );
      };
      el.onpointermove = (p) => run(p, false);
      el.onpointerup = (p) => run(p, true);
    },
  };
}

// Move every touching segment of a shared seam, including T junctions.
function seam(c: Canvas, k: Tile, axis: 0 | 1, end: boolean, delta: number) {
  if (!delta) return c;
  const cross = axis === 0 ? 1 : 0;
  const at = c[k][axis] + (end ? c[k][axis + 2] : 0);
  const group = new Set<Tile>([k]);
  for (const t of group) {
    const a = c[t];
    for (const i of tiles) {
      const b = c[i];
      if (
        !b[2] ||
        a[cross] >= b[cross] + b[cross + 2] ||
        b[cross] >= a[cross] + a[cross + 2]
      )
        continue;
      if (b[axis] === at || b[axis] + b[axis + 2] === at) group.add(i);
    }
  }
  for (let d = delta; d !== 0; d -= Math.sign(d)) {
    const next = { ...c };
    let valid = true;
    for (const i of group) {
      const r: Rect = [...c[i]];
      if (r[axis] === at) {
        r[axis] += d;
        r[axis + 2] -= d;
      } else r[axis + 2] += d;
      if (
        r[axis] < 0 ||
        r[axis] + r[axis + 2] > 12 ||
        r[2] < (i === "Stream" ? 4 : 2) ||
        r[3] < 2
      ) {
        valid = false;
        break;
      }
      next[i] = r;
    }
    if (valid && Array.from(group).every((i) => trial(next, i, next[i])))
      return next;
  }
  return c;
}
export function resize(c: Canvas, k: Tile, edge: string, x: number, y: number) {
  const horizontal = /[we]/.test(edge)
    ? seam(c, k, 0, edge.includes("e"), x)
    : c;
  return /[ns]/.test(edge)
    ? seam(horizontal, k, 1, edge.includes("s"), y)
    : horizontal;
}
export function Borders({ c, set }: { c: Canvas; set: (v: Canvas) => void }) {
  const edges = {
    n: "top",
    s: "bottom",
    w: "left",
    e: "right",
    nw: "top left",
    ne: "top right",
    sw: "bottom left",
    se: "bottom right",
  };
  return (
    <>
      {tiles
        .filter((k) => c[k][2])
        .map((k) => (
          <section key={k} className="edgeFrame" style={layoutStyle(c, k)}>
            {Object.entries(edges).map(([edge, label]) => (
              <button
                key={edge}
                className={"edge " + edge}
                aria-label={"Resize " + k + " " + label}
                {...gesture((dx, dy) => set(resize(c, k, edge, dx, dy)))}
              />
            ))}
          </section>
        ))}
    </>
  );
}

// Size against the reader grid, independent of the Studio toolbar.
export function mascotHeight(c: Canvas, pixels: number, viewport: number) {
  const [, top, width, rows] = c.Mascot;
  if (!width) return c;
  const pitch = (Math.max(13, viewport - 66) - 12) / 12;
  const target = Math.max(2, Math.ceil((pixels + 12) / pitch));
  return top === 0
    ? resize(c, "Mascot", "s", 0, target - rows)
    : resize(c, "Mascot", "n", 0, rows - target);
}
