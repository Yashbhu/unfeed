import type { Theme } from "../lib/model";
type Props = { theme: Theme; change: (t: Theme) => void };
export function dimensions(t: Theme) {
  const wide = t.layout === "wide";
  return {
    library: wide ? 14 : 19,
    tools: wide ? 19 : 25,
    text: 100,
    media: 100,
    flip: false,
    ...t.panels,
  };
}
const ranges = {
  library: [12, 26],
  tools: [18, 32],
  text: [80, 140],
  media: [45, 100],
} as const;
export function LayoutControls({ theme, change }: Props) {
  const panels = dimensions(theme);
  return (
    <div className="boost">
      <div>
        <b>Layout</b>
        <button
          onClick={() =>
            change({ ...theme, layout: "classic", panels: undefined })
          }
        >
          Reset
        </button>
      </div>
      <small>Drag either edge of the feed or use the sliders.</small>
      {(["library", "tools", "text", "media"] as const).map((k, i) => (
        <label key={k}>
          {["Library", "Controls", "Post text", "Media"][i]}
          <input
            type="range"
            min={ranges[k][0]}
            max={ranges[k][1]}
            value={panels[k]}
            onChange={(e) =>
              change({
                ...theme,
                panels: { ...panels, [k]: Number(e.target.value) },
              })
            }
          />
          <output>{panels[k]}%</output>
        </label>
      ))}
      <button
        aria-pressed={panels.flip}
        onClick={() =>
          change({ ...theme, panels: { ...panels, flip: !panels.flip } })
        }
      >
        ⇄ Swap side panels
      </button>
    </div>
  );
}
export function Dividers({ theme, change }: Props) {
  const panels = dimensions(theme);
  return (
    <>
      {(["left", "right"] as const).map((side) => {
        const key = (side === "left") !== panels.flip ? "library" : "tools";
        const [min, max] = ranges[key],
          dir = side === "left" ? 1 : -1;
        const resize = (v: number) =>
          change({
            ...theme,
            panels: {
              ...panels,
              [key]: Math.max(min, Math.min(max, Math.round(v))),
            },
          });
        return (
          <div
            className={"divider " + side}
            key={side}
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label={"Resize " + key}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={panels[key]}
            onKeyDown={(e) => {
              if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
                e.preventDefault();
                resize(panels[key] + dir * (e.key === "ArrowLeft" ? -1 : 1));
              }
            }}
            onPointerDown={(e) => {
              const el = e.currentTarget;
              const start = e.clientX;
              const parent = el.closest("main")!;
              const css = getComputedStyle(parent);
              const width =
                parent.clientWidth -
                parseFloat(css.paddingLeft) -
                parseFloat(css.paddingRight);
              el.setPointerCapture(e.pointerId);
              el.onpointermove = (ev) => {
                if (el.hasPointerCapture(ev.pointerId))
                  resize(
                    panels[key] + (dir * (ev.clientX - start) * 100) / width,
                  );
              };
            }}
          >
            <span />
          </div>
        );
      })}
    </>
  );
}
