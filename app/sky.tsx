import { renderer, type Highlight } from "./sky-renderer";
import { useMemo, useState, useRef, useLayoutEffect, memo } from "react";
import { Minus, Plus, Scan, Move3d } from "lucide-react";
import {
  arrange,
  clamp,
  homeCamera,
  postName,
  type Camera,
  type Snapshot,
  type World,
} from "../lib/orbit";

import { PeekingPlanet, Planet } from "./planets";

function stars(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    x: ((i * 0.754877666) % 1) * 100,
    y: ((i * 0.569840296) % 1) * 100,
    radius: 0.45 + Math.pow(Math.cos(i * 23.25), 12) * 1.15,
  }));
}
const dots = stars(221);
const Starfield = memo(function Starfield() {
  return (
    <svg className="starDust" aria-hidden>
      {dots.map(({ x, y, radius }, i) =>
        i % 33 === 9 ? (
          <svg
            key={i}
            x={x + "%"}
            y={y + "%"}
            overflow="visible"
            fill={i % 2 ? "#fff4af" : "#ff96ce"}
          >
            <path d="M0 -9Q0 0 7 0Q0 0 0 9Q0 0 -7 0Q0 0 0 -9" />
          </svg>
        ) : (
          <circle
            key={i}
            cx={x + "%"}
            cy={y + "%"}
            r={radius}
            fill="#fff"
            opacity={0.17 + (i % 5) * 0.14}
          />
        ),
      )}
    </svg>
  );
});
type Finger = { x: number; y: number };
function gesture(fingers: Map<number, Finger>) {
  const [a, b] = fingers.values();
  return b
    ? {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      }
    : { ...a, gap: 0 };
}
function constrain(c: Camera, width: number, height: number) {
  const span = (c.zoom - 1) * 0.53;
  return {
    ...c,
    pitch: clamp(c.pitch, -Math.PI / 2, Math.PI / 2),
    dx: clamp(c.dx, -width * span, width * span),
    dy: clamp(c.dy, -height * span, height * span),
  };
}
function zoom(c: Camera, factor: number, x = 0, y = 0) {
  const scale = clamp(c.zoom * factor, 1, 3);
  return {
    ...c,
    zoom: scale,
    dx: x + ((c.dx - x) * scale) / c.zoom,
    dy: y + ((c.dy - y) * scale) / c.zoom,
  };
}
export function Sky({
  snapshot,
  lens,
  worlds,
  active,
  previous,
  select,
  overview,
  preview,
}: {
  snapshot: Snapshot;
  lens: string;
  worlds: World[];
  active?: string;
  previous?: string;
  select: (id: string) => void;
  overview: () => void;
  preview?: string;
}) {
  const scene = useRef<HTMLDivElement>(null);
  const [{ width, height }, resize] = useState({ width: 0, height: 0 });
  const camera = useRef(homeCamera);
  const frame = useRef<number | null>(null);
  const draw = useRef<ReturnType<typeof renderer> | null>(null);
  const positions = useRef<ReturnType<ReturnType<typeof renderer>> | null>(
    null,
  );
  const light = useRef<Highlight>({ near: new Set() });
  const zoomLabel = useRef<HTMLSpanElement>(null);
  const [zoomPct, showZoom] = useState(100);
  const drawnPct = useRef(100);
  function paint() {
    if (!draw.current) return;
    positions.current = draw.current(camera.current, light.current);
    const pct =
      camera.current.zoom === 1
        ? 100
        : camera.current.zoom === 3
          ? 300
          : clamp(Math.round(100 * camera.current.zoom), 101, 299);
    if (drawnPct.current !== pct) {
      if (zoomLabel.current) zoomLabel.current.textContent = pct + "%";
      if (
        pct === 100 ||
        pct === 300 ||
        drawnPct.current === 100 ||
        drawnPct.current === 300
      )
        showZoom(pct);
      drawnPct.current = pct;
    }
  }
  function move(to: Camera | ((c: Camera) => Camera)) {
    camera.current = typeof to === "function" ? to(camera.current) : to;
    if (frame.current === null)
      frame.current = requestAnimationFrame(() => {
        frame.current = null;
        paint();
      });
  }
  const [hover, look] = useState<string>();
  const [dragging, drag] = useState(false);
  // Keep the sky mounted when a filter changes. Preserve rotation and bring
  // the new set back into the frame before paint.
  useLayoutEffect(() => {
    look(undefined);
    move((c) =>
      c.zoom === 1 ? c : { ...homeCamera, yaw: c.yaw, pitch: c.pitch },
    );
  }, [lens]);
  const fingers = useRef(new Map<number, Finger>());
  const moved = useRef(false);
  const layout = useMemo(() => arrange(snapshot, worlds), [snapshot, worlds]);
  const highlighted = hover ?? preview ?? active;
  const focus = layout.nodes.find((n) => n.id === highlighted);
  const tip = (hover || preview) && focus?.row?.post;
  useLayoutEffect(() => {
    if (!width || !height) return;
    draw.current = renderer(scene.current!, layout, width, height);
    return () => {
      draw.current = null;
      positions.current = null;
    };
  }, [layout, width, height]);
  useLayoutEffect(() => {
    const near = new Set<string>();
    for (const { a, b } of layout.edges)
      if (focus === a || focus === b) {
        near.add(a.id);
        near.add(b.id);
      }
    light.current = { id: focus?.id, active, previous, near };
    paint();
  }, [focus, active, previous, layout, width, height]);
  useLayoutEffect(() => {
    const el = scene.current!;
    const observer = new ResizeObserver(() => {
      const w = el.clientWidth,
        h = el.clientHeight;
      resize({ width: w, height: h });
      move((c) => constrain(c, w, h));
    });
    observer.observe(el);
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const factor = Math.exp(
        -clamp(e.deltaY * (e.deltaMode ? 16 : 1), -160, 160) * 0.002,
      );
      move((c) =>
        constrain(
          zoom(
            c,
            factor,
            e.clientX - r.left - r.width / 2,
            e.clientY - r.top - r.height / 2,
          ),
          r.width,
          r.height,
        ),
      );
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
      observer.disconnect();
      el.removeEventListener("wheel", wheel);
    };
  }, []);
  // Reveal selections made in the list, while leaving a manual camera move alone.
  const last = useRef(active);
  useLayoutEffect(() => {
    if (last.current === active) return;
    last.current = active;
    const p = active ? positions.current?.byId.get(active) : undefined;
    if (
      p &&
      (p.x < p.half ||
        p.y < p.r ||
        p.x > width - p.half ||
        p.y > height - p.bottom)
    ) {
      move((c) =>
        constrain(
          { ...c, dx: c.dx + width / 2 - p.x, dy: c.dy + height / 2 - p.y },
          width,
          height,
        ),
      );
    }
  }, [active, width, height]);
  function end(id: number) {
    fingers.current.delete(id);
    if (!fingers.current.size) drag(false);
  }
  function changeZoom(f: number) {
    move((c) => constrain(zoom(c, f), width, height));
  }

  const home = () => {
    move(homeCamera);
    look(undefined);
  };
  return (
    <div className="skyView">
      <div
        ref={scene}
        className="skySpace"
        tabIndex={0}
        role="group"
        aria-label="3D graph. Drag or use the arrow keys to rotate. Zoom with plus and minus. Drag to pan when zoomed. Press 0 to reset."
        data-drag={dragging}
        onKeyDown={(e) => {
          if (e.altKey || e.ctrlKey || e.metaKey) return;
          const dx =
            Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
          const dy =
            Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
          if (dx || dy)
            move((c) =>
              constrain(
                c.zoom > 1 && !e.shiftKey
                  ? { ...c, dx: c.dx - 50 * dx, dy: c.dy - 50 * dy }
                  : {
                      ...c,
                      yaw: c.yaw + dx * 0.18,
                      pitch: c.pitch + dy * 0.18,
                    },
                width,
                height,
              ),
            );
          else if (e.key === "0") home();
          else if (["+", "=", "-"].includes(e.key))
            changeZoom(e.key === "-" ? 0.8 : 1.25);
          else return;
          e.preventDefault();
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const ps = fingers.current;
          if (!ps.size) moved.current = false;
          ps.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const button = (e.target as Element).closest("button");
          (button ?? e.currentTarget).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const ps = fingers.current;
          if (!ps.has(e.pointerId)) return;
          const before = gesture(ps);
          const next = new Map(ps).set(e.pointerId, {
            x: e.clientX,
            y: e.clientY,
          });
          const after = gesture(next),
            dx = after.x - before.x,
            dy = after.y - before.y;
          if (!moved.current && ps.size === 1 && Math.hypot(dx, dy) < 4) return;
          moved.current = true;
          if (!dragging) {
            drag(true);
            look(undefined);
          }
          fingers.current = next;
          const rect = after.gap
            ? e.currentTarget.getBoundingClientRect()
            : null;
          move((c) => {
            if (rect && after.gap && before.gap)
              return constrain(
                zoom(
                  { ...c, dx: c.dx + dx, dy: c.dy + dy },
                  after.gap / before.gap,
                  after.x - rect.left - width / 2,
                  after.y - rect.top - height / 2,
                ),
                width,
                height,
              );
            return constrain(
              c.zoom > 1 && !e.shiftKey
                ? { ...c, dx: c.dx + dx, dy: c.dy + dy }
                : {
                    ...c,
                    yaw: c.yaw + (dx * 4.5) / width,
                    pitch: c.pitch - (dy * 3.3) / height,
                  },
              width,
              height,
            );
          });
        }}
        onPointerUp={(e) => end(e.pointerId)}
        onLostPointerCapture={(e) => end(e.pointerId)}
        onPointerCancel={(e) => end(e.pointerId)}
        onClickCapture={(e) => {
          if (e.detail && moved.current) {
            e.stopPropagation();
            e.preventDefault();
          }
        }}
      >
        <div className="starsLayer">
          <Starfield />
        </div>
        {width > 0 && height > 0 && (
          <>
            <canvas className="mapEdges" aria-hidden />
            <button
              className="skyCore"
              aria-label="Graph overview"
              title="Back to overview"
              onClick={() => {
                home();
                overview();
              }}
            >
              <PeekingPlanet />
            </button>
            {layout.nodes.map((n) => {
              const post = n.row?.post,
                w = n.world;
              const lit = focus === n,
                here = n.id === active;
              return (
                <button
                  key={n.id}
                  className={
                    "spaceNode " + (w ? "worldNode hue" + w.color : "postNode")
                  }
                  aria-label={
                    w
                      ? w.label + ", " + w.members.length + " posts"
                      : post!.source +
                        " · " +
                        post!.author +
                        " · " +
                        postName(post!).slice(0, 92)
                  }
                  aria-pressed={here}
                  data-lit={!!lit}
                  data-trail={active === highlighted && previous === n.id}
                  data-id={n.id}
                  data-source={post?.source}
                  onPointerEnter={(e) => {
                    if (e.pointerType === "mouse" && !fingers.current.size)
                      look(n.id);
                  }}
                  onPointerLeave={() => look(undefined)}
                  onFocus={(e) => {
                    if (e.target.matches(":focus-visible")) {
                      look(n.id);
                      const p = positions.current?.byId.get(n.id);
                      if (!p) return;
                      const { x, y, r } = p;
                      if (x < r || y < r || x > width - r || y > height - r)
                        move((c) =>
                          constrain(
                            {
                              ...c,
                              dx: c.dx + width / 2 - x,
                              dy: c.dy + height / 2 - y,
                            },
                            width,
                            height,
                          ),
                        );
                    }
                  }}
                  onBlur={() => look(undefined)}
                  onClick={() => {
                    look(undefined);
                    select(n.id);
                  }}
                >
                  {w && (
                    <>
                      <Planet color={w.color} />
                      <span className="planetName" dir="auto">
                        {w.label}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
            <div className="mapTip" dir="auto" hidden={!tip || dragging}>
              {tip && (
                <>
                  <b>{tip.author}</b>
                  {postName(tip)}
                </>
              )}
            </div>
          </>
        )}
      </div>
      <div className="skyFoot">
        <span>
          <Move3d aria-hidden />
          {zoomPct > 100 ? "Drag to pan" : "Drag to rotate"}
        </span>
        <div role="group" aria-label="Camera controls">
          <button
            disabled={zoomPct <= 100}
            onClick={() => changeZoom(0.8)}
            aria-label="Zoom out"
          >
            <Minus />
          </button>
          <button onClick={home} title="Reset view" aria-label="Reset view">
            <Scan />
            <span ref={zoomLabel}>100%</span>
          </button>
          <button
            disabled={zoomPct >= 300}
            onClick={() => changeZoom(1.25)}
            aria-label="Zoom in"
          >
            <Plus />
          </button>
        </div>
      </div>
    </div>
  );
}
