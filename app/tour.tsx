import { useState, useEffect, useRef, useMemo } from "react";
import {
  ArrowUpRight,
  ArrowDownRight,
  RotateCw,
  Shuffle,
  TrendingUp,
  AudioLines,
  Film,
  Gamepad2,
  Building2,
  BookOpen,
} from "lucide-react";
import { Star } from "./star";
import { api } from "./client-api";
import { Brand } from "./source-picker";
import type { Config, Algo } from "../lib/model";
import type { Post } from "../lib/content";
import { allowedImage } from "../lib/media";
import { type Mix, initialMix, travelOrder, dailyOrder } from "../lib/tour";

const faders = [
  ["freshness", "Freshness"],
  ["quality", "Quality"],
  ["variety", "Variety"],
] as const;
export function Mixer({
  mix,
  update,
  explain,
}: {
  mix: Mix;
  update: (value: Mix) => void;
  explain: (key?: (typeof faders)[number][0]) => void;
}) {
  return (
    <div className="mixBox">
      <div>
        <strong>Mixer</strong>
        <button
          type="button"
          title="Reset mixer"
          aria-label="Reset mixer"
          onClick={() => {
            explain();
            update({ ...initialMix, topics: mix.topics });
          }}
        >
          <RotateCw aria-hidden />
        </button>
      </div>
      {faders.map(([key, label]) => (
        <label key={key}>
          {label}
          <input
            type="range"
            aria-label={label}
            title={String(mix[key])}
            aria-describedby="knobHelp"
            min={0}
            max={100}
            value={mix[key]}
            onFocus={() => explain(key)}
            onPointerDown={() => explain(key)}
            onChange={(e) => {
              explain(key);
              update({ ...mix, [key]: Number(e.target.value) });
            }}
          />
        </label>
      ))}
    </div>
  );
}

function PreviewImage({ post }: { post: Post }) {
  const [failed, fail] = useState(false);
  const url = post.media?.images.find((img) => allowedImage(post.source, img));
  return url && !failed ? (
    <img
      loading="lazy"
      src={url}
      referrerPolicy="no-referrer"
      alt=""
      onError={() => fail(true)}
    />
  ) : (
    <span className="sourceTile">
      <Brand s={post.source} />
    </span>
  );
}

// One read-only preview when in view, never an import or a feed build.
// Associate results with the exact recipe so stale posts can't flash on topic changes.
export function MixPreview({
  rule,
  enabled,
}: {
  rule: Config;
  enabled: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [result, setResult] = useState<{ key: string; posts: Post[] | null }>();
  const [attempt, retry] = useState(0);
  const key = JSON.stringify(rule);
  const active = enabled && !!rule.topics.length;
  useEffect(() => {
    const node = ref.current;
    if (!node || !active) return;
    const observer = new IntersectionObserver(
      ([r]) => setNear(r.isIntersecting),
      { rootMargin: "180px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [active]);
  useEffect(() => {
    if (!near || !active || result?.key === key) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api({ op: "read", preview: rule, order: "personal" }, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted)
            setResult({
              key,
              posts: data.samples
                ? []
                : data.items.slice(0, 3).map((row: { post: Post }) => row.post),
            });
        })
        .catch(() => {
          if (!controller.signal.aborted) setResult({ key, posts: null });
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [active, near, key, rule, attempt, result?.key]);
  const waiting = active && result?.key !== key;
  const travel = travelOrder({
    freshness: rule.weights[1],
    quality: rule.weights[3],
    variety: rule.diversity,
  });
  return (
    <div
      ref={ref}
      className="previewList"
      aria-live="polite"
      aria-busy={waiting}
    >
      <h3>
        <span dir="auto">
          {rule.topics.length ? rule.name : "Your travel feed"}
        </span>
        <small>{rule.topics.length ? "Preview" : "Example"}</small>
      </h3>
      {!rule.topics.length ? (
        travel.map(({ i, title, hours }, pos) => (
          <div key={i} className="previewItem">
            <span aria-hidden className="travelCover" data-cover={i} />
            <div>
              <strong>{title}</strong>
              <small>
                {hours < 24 ? hours + "h ago" : hours / 24 + "d ago"}
              </small>
            </div>
            {pos === 0 && <TrendingUp aria-hidden />}
          </div>
        ))
      ) : !enabled ? (
        <p>
          No imported posts yet. Try another topic or adjust your sources in the
          editor.
        </p>
      ) : waiting ? (
        <p>Ranking posts…</p>
      ) : result?.posts === null ? (
        <button
          onClick={() => {
            setResult(undefined);
            retry((n) => n + 1);
          }}
        >
          Retry preview <RotateCw />
        </button>
      ) : !result?.posts.length ? (
        <p>No matches in the library yet. Try a broader topic.</p>
      ) : (
        result.posts.map((post) => (
          <a
            key={post.id}
            className="previewItem"
            href={post.url}
            target="_blank"
            rel="noreferrer"
          >
            <PreviewImage post={post} />
            <div>
              <strong dir="auto">{post.title || post.body}</strong>
              <small>{post.source}</small>
            </div>
            <ArrowUpRight aria-hidden />
          </a>
        ))
      )}
    </div>
  );
}

const points = [
  [163, 57],
  [452, 57],
  [79, 247],
  [147, 426],
  [459, 426],
];
const icons = [Gamepad2, Film, AudioLines, Building2, BookOpen];

export function PublicGlobe({ feeds, day }: { feeds: Algo[]; day: number }) {
  const [start, move] = useState(0);
  const pool = useMemo(() => dailyOrder(feeds, day, 7), [feeds, day]);
  const options = Array.from(
    { length: Math.min(pool.length, points.length) },
    (_, i) => pool[(i + start) % pool.length],
  );
  return (
    <div className="feedGlobe">
      <div className="globeDrawing">
        <svg
          viewBox="0 0 600 490"
          aria-hidden="true"
          fill="none"
          stroke="#100f11"
          strokeWidth="4.2"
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
              <circle r="1.6" cx="3" cy="3" stroke="none" fill="#161419" />
            </pattern>
            <clipPath id="sphere">
              <circle r="142" />
            </clipPath>
          </defs>
          <ellipse
            cx="302"
            cy="244"
            rx="219"
            ry="214"
            stroke="currentColor"
            opacity=".4"
            strokeWidth="1.5"
            strokeDasharray="5 9"
          />
          {options.map((feed, i) => (
            <path
              key={feed.id}
              d={"M" + points[i].join(" ") + "L301 246"}
              stroke="#ff78ae"
              strokeWidth="6"
            />
          ))}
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
        </svg>
        {options.map((feed, i) => {
          const Icon = icons[i];
          return (
            <a
              href={"/?feed=" + encodeURIComponent(feed.id)}
              key={feed.id}
              title={feed.config.name}
              style={{
                left: points[i][0] / 6 + "%",
                top: points[i][1] / 4.9 + "%",
              }}
            >
              <Icon aria-hidden />
              <span dir="auto">{feed.config.name}</span>
            </a>
          );
        })}
      </div>
      {pool.length > points.length ? (
        <button
          type="button"
          onClick={() => move((n) => (n + points.length) % pool.length)}
        >
          <Shuffle aria-hidden /> Shuffle feeds
        </button>
      ) : pool.length === 0 ? (
        <a href="#start">
          Start your own feed <ArrowDownRight aria-hidden />
        </a>
      ) : null}
    </div>
  );
}
