import { useEffect, useRef, useState, useMemo } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  X,
  RotateCcw,
} from "lucide-react";
import type { Ranked } from "../lib/rank";
import { excerpt } from "../lib/excerpt";
import { dailyPicks } from "../lib/trails";
import { allowedImage, mediaAction } from "../lib/media";
import { postImage } from "../lib/platforms";
import { storeView, loadView } from "./memory";
import { Brand } from "./source-picker";
import { z } from "zod";

const edition = z.object({
  day: z.number(),
  ids: z.array(z.string().max(300)).max(5),
  index: z.number().int().min(0).max(5),
});
type Issue = z.infer<typeof edition>;

function Stack() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 60 56"
      className="fiveArt"
      fill="none"
      stroke="#18151a"
      strokeWidth="2.4"
      strokeLinejoin="round"
    >
      <rect
        x="8"
        y="13"
        width="32"
        height="38"
        rx="5"
        transform="rotate(-14 24 32)"
        fill="#88e8ee"
      />
      <rect x="13" y="8" width="32" height="38" rx="5" fill="#fffbea" />
      <g transform="rotate(15 32 25)">
        <rect x="19" y="5" width="32" height="38" rx="5" fill="#ff84b0" />
        <path
          fill="#fff69a"
          d="M35 11 38 20 48 20 40 26 43 36 35 30 27 36 30 26 22 20 32 20Z"
        />
      </g>
    </svg>
  );
}

export function Edition({
  day,
  items,
  saved,
  storageKey,
  save,
  busy,
  fail,
}: {
  day: number;
  items: Ranked[];
  saved: string[];
  storageKey?: string;
  save: (id: string, on: boolean) => void;
  busy: boolean;
  fail?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [seen, restore] = useState<Issue>();
  const [open, display] = useState(false);
  const pool = useMemo(() => dailyPicks(items, day), [items, day]);
  const posts = useMemo(
    () => new Map(items.map((row) => [row.post.id, row.post])),
    [items],
  );
  useEffect(() => {
    restore(storageKey ? loadView(storageKey, edition) : undefined);
  }, [storageKey]);
  const stable =
    seen?.day === day &&
    seen.ids.length > 0 &&
    seen.ids.every((id) => posts.has(id));
  const ids = stable ? seen.ids : pool,
    index = stable ? seen.index : 0;
  const post = posts.get(ids[index]);
  const image =
    post &&
    (postImage(post) ??
      post.media?.images.find((url) => allowedImage(post.source, url)));
  const marked = post && saved.includes(post.id);
  function move(i: number) {
    const next = { day, ids, index: i };
    restore(next);
    if (storageKey) storeView(storageKey, next);
    ref.current?.scrollTo({ top: 0, behavior: "instant" });
  }
  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal();
  }, [open]);
  function close() {
    ref.current?.close();
    display(false);
  }
  if (!ids.length) return null;
  return (
    <>
      <button
        className="five"
        aria-haspopup="dialog"
        aria-label={
          index >= ids.length
            ? "Daily picks, all read"
            : index
              ? "Daily picks, resume at " + (index + 1) + " of " + ids.length
              : "Daily picks"
        }
        title="Up to five picks from your feed each day"
        onClick={() => {
          move(index);
          display(true);
        }}
      >
        <Stack />
        Daily picks
        {index >= ids.length ? (
          <Check aria-hidden />
        ) : (
          index > 0 && (
            <span className="editionPosition">
              {index + 1}/{ids.length}
            </span>
          )
        )}
      </button>
      <dialog
        ref={ref}
        className="issue"
        aria-labelledby="issueName"
        onClose={() => display(false)}
      >
        {open && (
          <>
            <div className="issueTop">
              <Stack />
              <h2 id="issueName">Daily picks</h2>
              <button aria-label="Close daily picks" onClick={close}>
                <X />
              </button>
            </div>
            <div className="issueProgress" aria-label="Daily picks progress">
              {ids.map((id, i) => (
                <button
                  aria-label={"Go to pick " + (i + 1)}
                  key={id}
                  data-filled={i <= index}
                  aria-current={i === index ? "step" : undefined}
                  onClick={() => move(i)}
                />
              ))}
            </div>
            {post ? (
              <div className="issueSheet">
                <div
                  className="issueAuthor"
                  aria-live="polite"
                  aria-atomic="true"
                >
                  <Brand s={post.source} />
                  <b>{post.community || post.author}</b>
                  <span>
                    {index + 1} of {ids.length}
                  </span>
                </div>
                <a
                  className="issueCopy"
                  key={post.id}
                  href={post.url}
                  rel="noreferrer"
                  target="_blank"
                >
                  {image && (
                    <img
                      width={480}
                      height={360}
                      src={image}
                      key={image}
                      data-full={!!post.media}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={(e) => (e.currentTarget.hidden = true)}
                    />
                  )}
                  <p dir="auto">{post.title || excerpt(post.body)}</p>
                  {post.title && post.body && (
                    <p dir="auto">{excerpt(post.body)}</p>
                  )}
                  <span>
                    {post.media
                      ? mediaAction(post.media.kind, post.source)
                      : post.source === "YouTube"
                        ? "Watch on YouTube"
                        : "Read on " + post.source}{" "}
                    <ArrowUpRight />
                  </span>
                </a>
                {fail && <p role="alert">{fail}</p>}
                <div className="issueActions">
                  <button
                    onClick={() => move(index - 1)}
                    disabled={index === 0}
                    aria-label="Previous pick"
                  >
                    <ArrowLeft />
                  </button>
                  <button
                    aria-pressed={!!marked}
                    disabled={busy}
                    onClick={() => save(post.id, !marked)}
                  >
                    <Bookmark fill={marked ? "currentColor" : "none"} />
                    {marked ? "Saved" : "Save"}
                  </button>
                  <button
                    className="strongAction"
                    onClick={() => move(index + 1)}
                  >
                    {index + 1 === ids.length ? "Finish" : "Next pick"}{" "}
                    <ArrowRight />
                  </button>
                </div>
              </div>
            ) : (
              <div className="issueDone" aria-live="polite">
                <Check />
                <h3>You’re caught up.</h3>
                <p>
                  {ids.filter((id) => saved.includes(id)).length} of{" "}
                  {ids.length} saved. Tomorrow’s picks rotate through your
                  ranked feed.
                </p>
                <button onClick={() => move(0)}>
                  <RotateCcw /> Revisit picks
                </button>
                <button className="strongAction" onClick={close}>
                  Back to feed
                </button>
              </div>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
