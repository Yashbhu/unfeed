import type { VectorLink } from "./vectors";
import type { Post } from "./content";

export type Coordinates = [number, number, number];

// The reader already paid for a private ranked snapshot and measured links.
// Send the positions in the same response, with no extra query or graph request.
// Integer coordinates travel with each row through reorder, filtering and saves.
export function layoutRows<T extends { post: Pick<Post, "id"> }>(
  rows: T[],
  links: VectorLink[],
): (T & { xyz?: Coordinates })[] {
  const count = Math.min(rows.length, 60);
  if (!count) return rows;
  const ids = new Map<string, number>();
  const points = Array.from({ length: count }, (_, i) => {
    ids.set(rows[i].post.id, i);
    const a = i * 2.39996,
      r = 0.42 + 0.49 * Math.sqrt((i + 0.5) / count);
    return {
      x: r * Math.cos(a),
      y: r * Math.sin(a),
      z: 0.63 * Math.sin(i * 3.813 + 0.41),
    };
  });
  const springs = links.flatMap(({ from, to, similarity }) => {
    const i = ids.get(from),
      j = ids.get(to);
    if (i === undefined || j === undefined || i === j) return [];
    return [
      {
        a: points[i],
        b: points[j],
        weight: 0.04 + 0.06 * similarity,
        length: 0.51 - 0.27 * similarity,
      },
    ];
  });
  // One symmetric pass over each pair. Ignore distant bodies before square root.
  for (let pass = 0; pass < 32; pass++) {
    const heat = 1 - pass / 35;
    for (const { a, b, weight, length } of springs) {
      const x = a.x - b.x,
        y = a.y - b.y,
        z = a.z - b.z;
      const d = Math.sqrt(x * x + y * y + z * z) || 0.001;
      const pull = (heat * weight * (d - length)) / d;
      a.x -= x * pull;
      b.x += x * pull;
      a.y -= y * pull;
      b.y += y * pull;
      a.z -= z * pull * 0.23;
      b.z += z * pull * 0.23;
    }
    for (let i = 0; i < count; i++) {
      const a = points[i];
      for (let j = 0; j < i; j++) {
        const b = points[j],
          x = a.x - b.x,
          y = a.y - b.y;
        const d2 = x * x + y * y;
        if (d2 >= 0.09) continue;
        const f = (0.3 / (Math.sqrt(d2) || 0.001) - 1) * heat * 0.41;
        a.x += x * f;
        b.x -= x * f;
        a.y += y * f;
        b.y -= y * f;
      }
    }
    for (const p of points) {
      const r = Math.sqrt(p.x * p.x + p.y * p.y) || 0.001;
      const factor = Math.max(0.4, Math.min(r, 1.02)) / r;
      p.x = Math.max(-0.94, Math.min(0.94, p.x * factor));
      p.y = Math.max(-0.94, Math.min(0.94, p.y * factor));
    }
  }
  return rows.map((row, i) => {
    if (i >= count) return row;
    const { x, y, z } = points[i];
    return {
      ...row,
      xyz: [
        Math.round(x * 1000),
        Math.round(y * 1000),
        Math.round(z * 1000),
      ] as Coordinates,
    };
  });
}
