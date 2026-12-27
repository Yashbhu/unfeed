import { clamp, project, type arrange, type Camera } from "../lib/orbit";
import { branding as platforms, type Source } from "../lib/platforms";

// Paint the source artwork once per source and size class, not once per post
// per frame. Buttons remain separate for screen readers, focus and hit testing.
function sprite(source: Source, tiny: boolean) {
  const image = document.createElement("canvas");
  image.width = image.height = tiny ? 36 : 144;
  const c = image.getContext("2d")!;
  c.scale(image.width / 48, image.height / 48);
  c.translate(24, 24);
  const ink = source === "X" ? "#191520" : "#fff";
  const fill = source === "X" ? "#fcf7ff" : platforms[source].color;
  function disk(x: number, y: number, r: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  disk(0, 1, 21, "#07041288");
  disk(0, 0, 20, fill);
  const gloss = c.createRadialGradient(-6, -8, 1, -2, -3, 23);
  gloss.addColorStop(0, "#ffffff52");
  gloss.addColorStop(0.5, "#ffffff00");
  gloss.addColorStop(0.92, "#1a042a4d");
  gloss.addColorStop(1, "#ffffff47");
  c.fillStyle = gloss;
  c.fill();
  if (tiny) return image;
  if (source === "Reddit") {
    c.translate(-12, -12);
    c.strokeStyle = ink;
    c.stroke(new Path2D("M12 7l2-5 5 1"));
    disk(19, 3, 2, ink);
    disk(4, 12, 3, ink);
    disk(20, 12, 3, ink);
    c.beginPath();
    c.ellipse(12, 14, 10, 7, 0, 0, Math.PI * 2);
    c.fill();
    disk(8, 13, 1.7, fill);
    disk(16, 13, 1.7, fill);
    c.strokeStyle = fill;
    c.stroke(new Path2D("M8 17q4 3 8 0"));
  } else {
    c.fillStyle = ink;
    if (source === "YouTube") c.fill(new Path2D("M-6 -9L10 0L-6 9Z"));
    else {
      c.font = "bold 21px Arial, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(platforms[source].label, 0, 1, 28);
    }
  }
  return image;
}

type Scene = ReturnType<typeof arrange>;
type View = ReturnType<typeof project>;
export type Highlight = {
  id?: string;
  active?: string;
  previous?: string;
  near: Set<string>;
};

// The stars sit on a static layer. Draw only at mount or resize.
function background(sky: HTMLElement, scale: number) {
  const stars = sky.querySelector("canvas")!;
  const width = Math.round(sky.clientWidth * scale);
  const height = Math.round(sky.clientHeight * scale);
  if (stars.width === width && stars.height === height && stars.dataset.painted)
    return;
  stars.width = width;
  stars.height = height;
  const c = stars.getContext("2d");
  if (!c) return;
  c.scale(scale, scale);
  const sparkle = new Path2D("M0 -9Q0 0 7 0Q0 0 0 9Q0 0 -7 0Q0 0 0 -9");
  for (let i = 0; i < 221; i++) {
    const x = (((i * 0.754877666) % 1) * width) / scale;
    const y = (((i * 0.569840296) % 1) * height) / scale;
    if (i % 33 === 9) {
      c.save();
      c.translate(x, y);
      c.fillStyle = i % 2 ? "#fff4af" : "#ff96ce";
      c.globalAlpha = 1;
      c.fill(sparkle);
      c.restore();
    } else {
      c.fillStyle = "#fff";
      c.globalAlpha = 0.17 + (i % 5) * 0.14;
      c.beginPath();
      c.arc(
        x,
        y,
        0.45 + Math.pow(Math.cos(i * 23.25), 12) * 1.15,
        0,
        2 * Math.PI,
      );
      c.fill();
    }
  }
  stars.dataset.painted = "true";
}

// Measurements and DOM lookups happen once per resize or graph change.
// The camera updates transforms only. The links are painted in a single layer.
export function renderer(
  root: HTMLElement,
  scene: Scene,
  width: number,
  height: number,
) {
  const canvas = root.querySelector<HTMLCanvasElement>("canvas.mapEdges")!;
  const scale = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  ctx?.scale(scale, scale);
  const icons = new Map<Source, HTMLCanvasElement[]>();
  for (const { row } of scene.nodes) {
    const source = row?.post.source;
    if (source && !icons.has(source))
      icons.set(source, [sprite(source, false), sprite(source, true)]);
  }
  const core = root.querySelector<HTMLElement>(".skyCore")!;
  const eyes = core.querySelectorAll<SVGCircleElement>(".planetPupil");
  const sky = root.querySelector<HTMLElement>(".starsLayer")!;
  background(sky, scale);
  const tip = root.querySelector<HTMLElement>(".mapTip")!;
  const buttons = Array.from(root.querySelectorAll<HTMLElement>(".spaceNode"));
  const cells = buttons.map((el) => ({
    el,
    label: el.querySelector<HTMLElement>(".planetName"),
    body: el.firstElementChild as HTMLElement,
  }));
  const colors = new Map<string, string>();
  for (const [i, node] of scene.nodes.entries())
    if (node.world)
      colors.set(
        node.id,
        getComputedStyle(buttons[i]).getPropertyValue("--gas").trim(),
      );
  const small = width < 520 || height < 350;
  function lines(
    c: CanvasRenderingContext2D,
    v: View,
    cam: Camera,
    h: Highlight,
  ) {
    const { cx, cy, center, byId } = v;
    c.clearRect(0, 0, width, height);
    c.strokeStyle = "#f8ddff";
    c.lineWidth = 1;
    c.globalAlpha = 0.1;
    const tilt = ((-17 + Math.sin(cam.yaw) * 12) * Math.PI) / 180;
    for (const r of [center * 2.22, center * 3.67]) {
      c.beginPath();
      c.ellipse(
        cx,
        cy,
        r * 1.74,
        r * (0.8 + 0.23 * Math.sin(cam.pitch)),
        tilt,
        0,
        2 * Math.PI,
      );
      c.stroke();
      c.setLineDash([4, 8]);
    }
    c.setLineDash([2, 6]);
    c.strokeStyle = "#fff6bd";
    for (const { x, y, n } of v.positions)
      if (n.world) {
        c.globalAlpha = !h.id || n.id === h.id || h.near.has(n.id) ? 0.8 : 0.18;
        c.beginPath();
        c.moveTo(cx, cy);
        c.lineTo(x, y);
        c.stroke();
      }
    c.setLineDash([]);
    for (const { a, b, strength } of scene.edges) {
      const lit = h.id === a.id || h.id === b.id;
      const trail =
        lit &&
        h.active === h.id &&
        (h.previous === a.id || h.previous === b.id);
      const from = byId.get(a.id)!,
        to = byId.get(b.id)!;
      const bend = a.world ? 0.12 : 0.036;
      c.strokeStyle = trail
        ? "#fff19b"
        : (colors.get(a.id) ?? (lit ? "#fffce8" : "#c7c2e3"));
      c.globalAlpha = lit ? 1 : h.id ? 0.09 : 0.26 + 0.3 * strength;
      c.lineWidth = trail
        ? 3
        : lit
          ? small
            ? 1.6
            : 2.25
          : small
            ? 0.8
            : a.world
              ? 1.45
              : 1.05;
      c.beginPath();
      c.moveTo(from.x, from.y);
      c.quadraticCurveTo(
        (from.x + to.x) / 2 + (to.y - from.y) * bend,
        (from.y + to.y) / 2 - (to.x - from.x) * bend,
        to.x,
        to.y,
      );
      c.stroke();
    }
  }
  const translate = (x: number, y: number) =>
    "translate3d(" + x.toFixed(2) + "px," + y.toFixed(2) + "px,0)";
  const factor = (s: number) => " scale(" + s.toFixed(3) + ")";
  let last: View | undefined, prev: Camera | undefined;
  return function draw(cam: Camera, h: Highlight) {
    const v =
      prev === cam && last ? last : project(scene.nodes, cam, width, height);
    prev = cam;
    last = v;
    if (ctx) lines(ctx, v, cam, h);
    for (const eye of eyes)
      eye.style.transform =
        "translate(" +
        Math.sin(cam.yaw) * 8 +
        "px," +
        Math.sin(cam.pitch) * 4 +
        "px)";
    sky.style.transform = translate(
      -Math.sin(cam.yaw) * 24,
      Math.sin(cam.pitch) * 16,
    );
    core.style.transform =
      translate(v.cx, v.cy) +
      factor(v.center / 56) +
      " rotate(" +
      Math.sin(cam.yaw) * 7 +
      "deg)";
    for (let i = 0; i < v.positions.length; i++) {
      const { n, r, x, y, z } = v.positions[i];
      const { el, label, body } = cells[i];
      const on = h.id === n.id || h.active === n.id;
      const close = on || h.near.has(n.id);
      if (n.row) {
        // 2D transform keeps the transparent buttons off their own GPU layers.
        el.style.transform =
          "translate(" +
          x.toFixed(1) +
          "px," +
          y.toFixed(1) +
          "px)" +
          (r > 14 ? factor(r / 14) : "");
        if (
          !ctx ||
          x + r + 6 < 0 ||
          y + r + 6 < 0 ||
          x - r - 6 > width ||
          y - r - 6 > height
        )
          continue;
        ctx.globalAlpha =
          h.id && !close ? 0.33 : close ? 1 : clamp(0.88 + z * 0.35, 0.55, 1);
        const size = 1.2 * r;
        const trail = h.id === h.active && n.id === h.previous;
        const icon = icons.get(n.row.post.source)![
          r < 8 && !on && !trail ? 1 : 0
        ];
        ctx.drawImage(icon, x - size, y - size, size * 2, size * 2);
        if (on || trail) {
          ctx.beginPath();
          ctx.strokeStyle = "#fff19b";
          ctx.lineWidth = 2;
          if (trail) ctx.setLineDash([4, 3]);
          ctx.arc(x, y, r + 3.5, 0, Math.PI * 2);
          ctx.stroke();
          if (trail) ctx.setLineDash([]);
        }
        continue;
      }
      el.style.transform = translate(x, y);
      body.style.transform = factor(r / 28);
      if (label)
        label.style.transform = "translate(-50%," + (r + 5).toFixed(1) + "px)";
      el.style.opacity = h.id && !close ? ".33" : "1";
      el.style.zIndex = on ? "90" : "70";
    }
    const p = h.id ? v.byId.get(h.id) : undefined;
    if (p && p.n.row) {
      const x = clamp(
        p.x,
        Math.min(119, width / 2),
        Math.max(width - 119, width / 2),
      );
      tip.style.transform =
        translate(x, p.y < 88 ? p.y + p.r + 9 : p.y - p.r - 10) +
        (p.y < 88 ? " translateX(-50%)" : " translate(-50%,-100%)");
    }
    return v;
  };
}
