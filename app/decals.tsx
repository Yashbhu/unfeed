import { Rider } from "./mix-art";
import { Peeker } from "./peek";
import { ExtraArt } from "./sticker-art";
import { shelf, starters, type StickerName } from "../lib/stickers";
import { ShoppingBag } from "lucide-react";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { Theme } from "../lib/model";
type Decal = NonNullable<Theme["decals"]>[number];
export function Mascot({
  look,
  mini = false,
}: {
  look: Theme["character"];
  mini?: boolean;
}) {
  if (look === "Off") return null;
  if (look === "Skate") return <Rider look={look} />;
  return (
    <span
      aria-hidden="true"
      className={mini ? "peekTile" : "riderLane wallLane"}
    >
      <Peeker look={look} docked />
    </span>
  );
}
export function Art({ kind }: { kind: Decal["kind"] }) {
  if (!starters.includes(kind)) return <ExtraArt kind={kind} />;
  return (
    <svg
      viewBox="0 0 110 100"
      aria-hidden="true"
      fill="#171517"
      stroke="#171517"
      strokeWidth="2.5"
      strokeLinejoin="round"
    >
      {kind === "Skater" ? (
        <g transform="rotate(-10 55 50)">
          <path d="M31 58L25 73h18l7-11m15-4 4 14h18L75 53" />
          <ellipse cx="55" cy="37" rx="37" ry="27" />
          <g fill="#fff2a2" stroke="none">
            <ellipse cx="48" cy="33" rx="9" ry="5" />
            <ellipse cx="76" cy="31" rx="8" ry="5" />
          </g>
          <circle cx="51" cy="32" r="1.6" />
          <circle cx="79" cy="30" r="1.6" />
          <path d="M54 44q13 4 23-4" fill="none" stroke="#fff2a2" />
          <g fill="#ffec7b">
            <circle cx="32" cy="86" r="7" />
            <circle cx="80" cy="86" r="7" />
          </g>
          <path
            d="M9 69Q55 80 101 67Q108 79 87 81H24Q5 79 9 69Z"
            fill="#ff75ad"
          />
        </g>
      ) : kind === "Heart" ? (
        <g>
          <path
            d="M15 14h30v10h20V14h30v10h10v30H95v10H85v10H75v10H65v10H45V84H35V74H25V64H15V54H5V24H15Z"
            fill="#fb449e"
          />
          <path
            fill="#fff"
            stroke="none"
            d="M17 26h18v8H25v10h-8zm52 13h6v7h7v6h-7v7h-6v-7h-7v-6h7Z"
          />
        </g>
      ) : kind === "Star" ? (
        <path
          fill="#ffdf36"
          d="M52 5L67 34L103 31L78 56L89 91L54 73L23 94L29 59L4 36L40 34Z"
        />
      ) : (
        <g>
          <path
            fill="#d8ff50"
            d="M17 62Q-4 49 14 35Q14 14 39 21Q58 3 75 23Q104 17 99 42Q114 59 93 68Q91 85 65 79Q45 95 30 77Q13 82 17 62Z"
          />
          <text
            x="55"
            y="48"
            fontFamily="Arial,sans-serif"
            fontSize="16"
            fontStyle="italic"
            fontWeight="900"
            textAnchor="middle"
            stroke="none"
          >
            too
          </text>
          <text
            x="55"
            y="65"
            fontFamily="Arial,sans-serif"
            fontSize="19"
            fontStyle="italic"
            fontWeight="900"
            textAnchor="middle"
            stroke="none"
          >
            online
          </text>
        </g>
      )}
    </svg>
  );
}
const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));
// Pins are click-through outside Move mode. Check a small fixed number of
// points beneath each one, so a long feed never requires a full DOM scan.
function usePinVisibility(items: Decal[] | undefined) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const layer = ref.current;
    if (!layer || !items?.length) return;
    let timer = 0;
    const measure = () => {
      timer = 0;
      const pins = Array.from(layer.querySelectorAll<HTMLElement>(".placed"));
      const crowded = pins.map((pin) => {
        const box = pin.getBoundingClientRect();
        for (const x of [0.5, 0.2, 0.8])
          for (const y of [0.5, 0.2, 0.8]) {
            const below = document.elementFromPoint(
              box.x + box.width * x,
              box.y + box.height * y,
            );
            if (!below || below.matches(".thumb")) continue;
            if (
              below.closest(
                "button, a, input, textarea, select, summary, [role=button], .studioBar, .tools",
              )
            )
              return true;
            // Wide headings can have room for a sticker beyond their last word.
            const text = below.closest(
              "label, .by, p, h1, h2, h3, small, legend, time",
            );
            if (!text) continue;
            const range = document.createRange();
            range.selectNodeContents(text);
            if (
              Array.from(range.getClientRects()).some(
                (rect) =>
                  rect.left < box.right &&
                  rect.right > box.left &&
                  rect.top < box.bottom &&
                  rect.bottom > box.top,
              )
            )
              return true;
          }
        return false;
      });
      pins.forEach((pin, i) => pin.toggleAttribute("data-crowded", crowded[i]));
    };
    function schedule() {
      if (!timer) timer = window.setTimeout(measure, 65);
    }
    measure();
    const changes = new MutationObserver(schedule);
    changes.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        "hidden",
        "open",
        "data-skin",
        "data-canvas",
        "data-design",
      ],
    });
    const sizes = new ResizeObserver(schedule);
    sizes.observe(layer);
    window.addEventListener("scroll", schedule, true);
    return () => {
      changes.disconnect();
      sizes.disconnect();
      window.removeEventListener("scroll", schedule, true);
      clearTimeout(timer);
    };
  }, [items]);
  return ref;
}
export function Layer({
  items = [],
  edit,
  selected,
  pick,
}: {
  items?: Decal[];
  edit?: (d: Decal[]) => void;
  selected?: number;
  pick?: (i: number) => void;
}) {
  const layer = usePinVisibility(edit ? undefined : items);
  return (
    <div ref={layer} className="decals" aria-hidden={edit ? undefined : true}>
      {items.map((d, i) => {
        const move = (x: number, y: number) =>
          edit?.(
            items.map((v, j) =>
              i === j ? { ...v, auto: false, x: clamp(x), y: clamp(y) } : v,
            ),
          );
        return (
          <div
            key={i}
            className="placed"
            data-edit={!!edit}
            data-auto={(!edit && d.auto) || undefined}
            data-active={selected === i}
            role={edit ? "button" : undefined}
            tabIndex={edit ? 0 : undefined}
            aria-label={edit ? "Move " + d.kind : undefined}
            style={{
              width:
                "min(" +
                d.size +
                "px,clamp(44px," +
                d.size / 6 +
                "vw,24vw),20dvh)",
              left: d.x + "%",
              top: d.y + "%",
              transform:
                "translate(-" +
                d.x +
                "%,-" +
                d.y +
                "%) rotate(" +
                d.angle +
                "deg)",
              ...({
                "--tilt": d.angle + "deg",
                "--pinSize": (d.size / 96) * 40 + "px",
              } as React.CSSProperties),
            }}
            onPointerDown={(e) => {
              if (!edit) return;
              pick?.(i);
              e.currentTarget.setPointerCapture(e.pointerId);
              const el = e.currentTarget;
              const x = e.clientX,
                y = e.clientY;
              el.onpointermove = (p) => {
                if (el.hasPointerCapture(p.pointerId))
                  move(
                    d.x +
                      (100 * (p.clientX - x)) /
                        Math.max(
                          1,
                          el.parentElement!.clientWidth - el.offsetWidth,
                        ),
                    d.y +
                      (100 * (p.clientY - y)) /
                        Math.max(
                          1,
                          el.parentElement!.clientHeight - el.offsetHeight,
                        ),
                  );
              };
            }}
            onKeyDown={(e) => {
              if (e.key.startsWith("Arrow")) {
                e.preventDefault();
                move(
                  d.x +
                    Number(e.key === "ArrowRight") -
                    Number(e.key === "ArrowLeft"),
                  d.y +
                    Number(e.key === "ArrowDown") -
                    Number(e.key === "ArrowUp"),
                );
              } else if (e.key === "Enter" || e.key === " ") pick?.(i);
            }}
          >
            <Art kind={d.kind} />
          </div>
        );
      })}
    </div>
  );
}
// Start at opposite edges. Choose the least crowded slot after manual drags.
export function freePin(items: Decal[]) {
  const slots = [60, 0, 40, 100, 20, 80].flatMap((y) =>
    [0, 100].map((x) => ({ x, y })),
  );
  const distance = ({ x, y }: (typeof slots)[number]) =>
    Math.min(...items.map((p) => Math.hypot((p.x - x) * 0.75, p.y - y)));
  return slots.reduce((best, p) => (distance(p) > distance(best) ? p : best));
}
export function Tray({
  t,
  set,
  browse,
  owned,
}: {
  t: Theme;
  set: (v: Theme) => void;
  browse: () => void;
  owned?: StickerName[];
}) {
  const items = t.decals ?? [];
  const [index, select] = useState(items.length ? 0 : -1),
    [ready, mount] = useState(false);
  useEffect(() => mount(true), []);
  const [moving, move] = useState(false);
  useEffect(() => {
    if (!moving) return;
    function cancel(e: KeyboardEvent) {
      if (e.key === "Escape") move(false);
    }
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [moving]);
  useEffect(() => {
    if (moving) document.body.dataset.movingPins = "true";
    return () => {
      delete document.body.dataset.movingPins;
    };
  }, [moving]);
  useEffect(() => {
    if (!items.length) move(false);
    if (index >= items.length || index < 0) select(items.length ? 0 : -1);
  }, [index, items.length]);
  const current = items[index];
  const collection = shelf(owned, items);
  const update = (decals: Decal[]) => set({ ...t, decals });
  return (
    <div className="tray">
      <button className="browseStickers" onClick={browse}>
        <ShoppingBag />
        Sticker market <span>{collection.length} owned</span>
      </button>
      <b>My stickers</b>
      <small>
        {items.length === 10
          ? "Unpin one to add another."
          : "Tap to pin across Unfeed."}{" "}
        {items.length}/10 pinned
      </small>
      <div className="pack">
        {collection.map((kind) => (
          <button
            key={kind}
            disabled={items.length >= 10}
            aria-label={"Pin " + kind}
            title={"Pin " + kind}
            onClick={() => {
              select(items.length);
              update([
                ...items,
                { kind, ...freePin(items), auto: true, size: 96, angle: -8 },
              ]);
            }}
          >
            <Art kind={kind} />
          </button>
        ))}
      </div>
      {items.length > 0 && (
        <>
          <button className="movePins" onClick={() => move(true)}>
            Move stickers
          </button>
          <small>
            <span className="mobilePinHint">
              New pins sit below the header on phones. Drag to place them
              elsewhere.{" "}
            </span>
            Overlapping pins fade so you can read underneath.
          </small>
          <div className="tools">
            {items.map((d, i) => (
              <button
                key={i}
                aria-pressed={i === index}
                onClick={() => select(i)}
              >
                {d.kind} {i + 1}
              </button>
            ))}
          </div>
        </>
      )}
      {current && (
        <>
          {(["size", "angle"] as const).map((k) => (
            <label key={k}>
              {k === "size" ? "Size" : "Rotate"}
              <input
                type="range"
                min={k === "size" ? 44 : -90}
                max={k === "size" ? 170 : 90}
                value={current[k]}
                onChange={(e) =>
                  update(
                    items.map((v, i) =>
                      index === i ? { ...v, [k]: Number(e.target.value) } : v,
                    ),
                  )
                }
              />
            </label>
          ))}
          <button
            onClick={() => {
              update(items.filter((_, i) => i !== index));
              select(Math.min(index, items.length - 2));
            }}
          >
            Unpin sticker
          </button>
        </>
      )}
      {ready &&
        moving &&
        createPortal(
          <>
            {moving && (
              <div
                className="pinShield"
                role="group"
                aria-label="Move stickers with drag or arrow keys"
              >
                <div>
                  <strong>Drag to pin</strong>
                  <button autoFocus onClick={() => move(false)}>
                    Done
                  </button>
                </div>
              </div>
            )}
            <Layer
              items={items}
              selected={moving ? index : undefined}
              pick={moving ? select : undefined}
              edit={moving ? update : undefined}
            />
          </>,
          document.body,
        )}
    </div>
  );
}
