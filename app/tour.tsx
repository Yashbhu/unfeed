import { useState, useEffect, useRef } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Plus,
  RefreshCcw,
  Shuffle,
  X,
} from "lucide-react";
import { Brand } from "./source-picker";
import { Star, Pointer } from "./net-art";
import { api } from "./client-api";
import type { Config } from "../lib/model";
import type { Post } from "../lib/content";
import { addTopics, type Mix, initialMix } from "../lib/tour";

const faders = [
  ["freshness", "Freshness"],
  ["quality", "Quality"],
  ["variety", "Variety"],
] as const;

type MixProps = { mix: Mix; update: (mix: Mix) => void };
export function Mixer({
  mix,
  update,
  explain,
}: MixProps & { explain: (key?: (typeof faders)[number][0]) => void }) {
  return (
    <div className="faderDesk">
      <div className="ampHardware">
        <div className="speaker" aria-hidden />
        <div className="ampDisplay" aria-hidden>
          {Array.from({ length: 19 }, (_, i) => {
            const k = faders[i % 3][0];
            return (
              <i
                key={i}
                style={{
                  height: 10 + mix[k] * (0.45 + Math.sin(i * 2.2) * 0.22) + "%",
                }}
              />
            );
          })}
        </div>
        <button
          aria-label="Reset mixer"
          title="Reset mixer"
          onClick={() => {
            explain();
            update({ ...initialMix, topics: mix.topics });
          }}
        >
          <RefreshCcw />
        </button>
      </div>
      {faders.map(([key, label]) => (
        <label key={key} className={"ampTrack " + key}>
          <span>{label}</span>
          <input
            type="range"
            aria-label={label}
            aria-describedby="knobHelp"
            onFocus={() => explain(key)}
            onPointerDown={() => explain(key)}
            min={0}
            max={100}
            value={mix[key]}
            onChange={(e) => {
              explain(key);
              update({ ...mix, [key]: Number(e.target.value) });
            }}
          />
          <output>{mix[key]}</output>
        </label>
      ))}
      <div className="ampLip" aria-hidden>
        <i />
        <i />
        <i />
        <b>unfeed.</b>
      </div>
    </div>
  );
}

// This uses the same neutral server preview as the full editor. No imports.
// Wait for the controls to approach the viewport before requesting a ranking.
export function MixPreview({
  rule,
  enabled,
}: {
  rule: Config;
  enabled: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, show] = useState(false);
  const [items, display] = useState<Post[]>([]);
  const [status, setStatus] = useState<"waiting" | "ready" | "error">(
    "waiting",
  );
  const [current, index] = useState(0);
  const lastPreview = useRef<{ key: string; posts: Post[] } | null>(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!ref.current || !enabled) return;
    const observer = new IntersectionObserver(
      (records) => show(!!records[0]?.isIntersecting),
      { rootMargin: "320px" },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [enabled]);
  useEffect(() => {
    if (!near || !enabled) return;
    const key = JSON.stringify(rule);
    if (lastPreview.current?.key === key) {
      setStatus("ready");
      return;
    }
    const request = new AbortController();
    setStatus("waiting");
    const timer = setTimeout(() => {
      api({ op: "read", preview: rule, order: "personal" }, request.signal)
        .then((data) => {
          if (request.signal.aborted) return;
          const next: Post[] = data.samples
            ? []
            : data.items.slice(0, 5).map((row: { post: Post }) => row.post);
          // Diversity can change the second or third result while the first
          // stays put. Show the first changed position, with its real rank.
          const previous = lastPreview.current?.posts;
          const changed = next.findIndex((p, i) => previous?.[i]?.id !== p.id);
          lastPreview.current = { key, posts: next };
          display(next);
          index((i) =>
            changed >= 0 ? changed : Math.max(0, Math.min(i, next.length - 1)),
          );
          setStatus("ready");
        })
        .catch(() => {
          if (!request.signal.aborted) setStatus("error");
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [rule, near, enabled, attempt]);
  const post = items[current];
  return (
    <div
      ref={ref}
      className="mixPreview"
      aria-live="polite"
      aria-busy={status === "waiting" && enabled}
    >
      {!enabled ? (
        <p>No imported posts yet. You can still set your rules.</p>
      ) : status === "error" ? (
        <button onClick={() => retry(attempt + 1)}>
          Retry preview <RefreshCcw />
        </button>
      ) : !post ? (
        <p>
          {status === "waiting"
            ? "Ranking posts…"
            : "No matches yet. Try another topic below."}
        </p>
      ) : (
        <>
          <div className="previewHeading">
            <b>
              {status === "waiting"
                ? "Updating…"
                : "#" + (current + 1) + " in your mix"}
            </b>
            {items.length > 1 && (
              <>
                <button
                  aria-label="Previous ranked post"
                  onClick={() =>
                    index((current + items.length - 1) % items.length)
                  }
                >
                  <ArrowLeft />
                </button>
                <button
                  aria-label="Next ranked post"
                  onClick={() => index((current + 1) % items.length)}
                >
                  <ArrowRight />
                </button>
              </>
            )}
          </div>
          <a
            className="examplePost"
            href={post.url}
            target="_blank"
            rel="noreferrer"
          >
            <span>
              <Brand s={post.source} />
              {post.community || post.author}
            </span>
            <strong dir="auto">{post.title || post.body}</strong>
            <ArrowUpRight />
          </a>
        </>
      )}
    </div>
  );
}

const positions = [
  [155, 66],
  [448, 62],
  [517, 240],
  [442, 429],
  [165, 427],
  [84, 242],
];
export function TopicGlobe({
  mix,
  update,
  pool,
  submit,
}: MixProps & { pool: string[]; submit: (mix: Mix) => void }) {
  const [typed, setInput] = useState(""),
    [error, warn] = useState(""),
    [start, rotate] = useState(0);
  const [picked, aim] = useState<number>();
  const custom = mix.topics.filter((t) => !pool.includes(t));
  const options = [
    ...new Set([
      ...custom.slice(-3),
      ...pool.slice(start),
      ...pool.slice(0, start),
      ...custom,
    ]),
  ].slice(0, 6);
  function drop(topic: string) {
    if (custom.includes(topic)) aim(undefined);
    update({ ...mix, topics: mix.topics.filter((s) => s !== topic) });
    warn("");
  }
  function commit(text: string, finish = false) {
    const next = addTopics(mix.topics, text);
    if (!next.topics) {
      warn(next.error);
      return;
    }
    if (!pool.includes(text) && text.trim()) aim(0);
    const state = {
      ...mix,
      topics: next.topics.map(
        (t) => pool.find((s) => s.toLowerCase() === t.toLowerCase()) ?? t,
      ),
    };
    update(state);
    setInput("");
    warn("");
    if (finish) submit(state);
  }
  function toggle(t: string, i: number) {
    aim(i);
    if (mix.topics.includes(t)) drop(t);
    else commit(t);
  }
  return (
    <section id="topics" className="tourScene frontWidth">
      <div className="sceneCopy">
        <h2>
          Connect
          <br />
          your dots.
        </h2>
        <p>
          Pick a topic on the globe or add your own. You can combine up to eight
          in one feed.
        </p>
        <form
          className="addIdea"
          onSubmit={(e) => {
            e.preventDefault();
            commit(typed);
          }}
        >
          <input
            value={typed}
            onChange={(e) => {
              setInput(e.target.value);
              warn("");
            }}
            name="more-topics"
            autoComplete="off"
            placeholder="Add a topic…"
            aria-label="Add your own topics"
            maxLength={408}
          />
          <button disabled={!typed.trim()} aria-label="Add topics">
            <Plus />
          </button>
        </form>
        {mix.topics.length > 0 && (
          <div className="connected">
            {mix.topics.map((t) => (
              <button onClick={() => drop(t)} key={t}>
                {t}
                <X />
              </button>
            ))}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="makeMix" onClick={() => commit(typed, true)}>
          Preview my feed <ArrowUpRight />
        </button>
      </div>
      <div className="planetGroup">
        <div className="planetPanel">
          <svg
            className="planet"
            aria-hidden
            viewBox="0 0 600 490"
            stroke="#161419"
            strokeWidth="3.6"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <defs>
              <pattern
                id="globeInk"
                width="6"
                height="6"
                patternUnits="userSpaceOnUse"
              >
                <circle r="1.35" cx="3" cy="3" stroke="none" fill="#161419" />
              </pattern>
              <clipPath id="sphere">
                <circle r="142" />
              </clipPath>
            </defs>
            <ellipse
              cx="302"
              cy="244"
              rx="219"
              ry="197"
              strokeWidth="2"
              strokeDasharray="5 9"
            />
            {options.map((topic, i) => {
              const [x, y] = positions[i],
                on = mix.topics.includes(topic);
              return (
                <g key={topic}>
                  <path
                    d={"M" + x + " " + y + "L301 246"}
                    strokeWidth={on ? 10 : 2.5}
                  />
                  {on && (
                    <path
                      d={"M" + x + " " + y + "L301 246"}
                      stroke="#ff76ad"
                      strokeWidth="4"
                    />
                  )}
                </g>
              );
            })}
            <g transform="translate(300 245) rotate(16)">
              <circle r="142" fill="#74deef" />
              <g clipPath="url(#sphere)">
                <path
                  d="M-152-34Q19 156 148-48V150H-150Z"
                  fill="#42bcde"
                  stroke="none"
                />
                <path
                  d="M-159-14Q4 171 148-35V150H-150Z"
                  fill="url(#globeInk)"
                  stroke="none"
                />
                <ellipse rx="110" ry="142" />
                <ellipse rx="58" ry="142" />
                <path d="M0-142V142M-142-1Q0 71 142-1M-130-56Q0 15 130-56M-106-95Q0-36 106-95M-130 55Q0 131 130 55M-105 98Q0 156 105 98" />
                <path
                  d="M-123-40Q-99-99-46-121"
                  stroke="#fffbea"
                  strokeWidth="8"
                />
              </g>
            </g>
            <path
              d="M166 196C-5 217 145 285 275 291S597 262 435 222L439 210C631 255 462 316 271 307S-26 216 170 184Z"
              fill="#ff79b0"
              transform="rotate(-24 300 245)"
            />
            <Star x={74} y={346} s={0.84} />
            <Star x={527} y={137} />
            <Star x={499} y={154} s={0.4} c="#161419" />
            <g
              className={picked === undefined ? "autoArrow" : "nodeArrow"}
              style={
                picked !== undefined
                  ? {
                      transform:
                        "translate(" +
                        (positions[picked][0] + 12) +
                        "px," +
                        (positions[picked][1] + 16) +
                        "px)",
                    }
                  : undefined
              }
            >
              <g transform="scale(.72)">
                <Pointer x={0} y={0} angle={-16} />
              </g>
            </g>
          </svg>
          {options.map((topic, i) => (
            <button
              key={topic}
              type="button"
              aria-pressed={mix.topics.includes(topic)}
              className="planetNode"
              title={topic}
              style={{
                left: positions[i][0] / 6 + "%",
                top: positions[i][1] / 4.9 + "%",
              }}
              onClick={() => toggle(topic, i)}
            >
              {mix.topics.includes(topic) ? <Check /> : <Plus />}
              <span>{topic}</span>
            </button>
          ))}
        </div>
        {pool.length + custom.length > 6 && pool.length > 3 && (
          <button
            className="lightLink"
            onClick={() => {
              rotate((start + 6 - custom.slice(-3).length) % pool.length);
              aim(undefined);
            }}
          >
            <Shuffle /> Other topics
          </button>
        )}
      </div>
    </section>
  );
}

export function Cable({ reverse = false }: { reverse?: boolean }) {
  const d =
    "M-20 43C154 43 167 100 389 87S607 6 545 14S527 115 739 97 957 31 1224 63";
  return (
    <svg
      viewBox="0 0 1200 116"
      className={"cable" + (reverse ? " cableBack" : "")}
      fill="none"
      aria-hidden
      preserveAspectRatio="none"
    >
      <path d={d} stroke="#161419" strokeWidth="12" />
      <path d={d} stroke="#ff8bb9" strokeWidth="5" />
    </svg>
  );
}
