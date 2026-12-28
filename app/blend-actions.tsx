import { ArrowUpRight, ChevronDown, Pin, Reply, Send } from "lucide-react";
import type { Algo } from "../lib/model";
import type { Ranked } from "../lib/rank";
import type { Intent } from "./friend-chat";

type Action = { feed: Algo; open: (intent: Intent) => void };

export function BlendPicks({ feed, open }: Action) {
  if (!feed.picks?.length) return null;
  return (
    <details className="blendPicks">
      <summary>
        <Pin /> {feed.picks.length} {feed.picks.length === 1 ? "pick" : "picks"}{" "}
        <ChevronDown />
      </summary>
      <ul>
        {feed.picks.map((p) => (
          <li key={p.id}>
            <div>
              <p dir="auto">
                <strong>{p.mine ? "You" : "@" + feed.blendWith}</strong>{" "}
                {p.body}
              </p>
              <a href={p.post.url} target="_blank" rel="noreferrer">
                <span>
                  {p.post.sample ? "Sample · " : ""}
                  {p.post.source} · {p.post.title}
                </span>
                <ArrowUpRight />
              </a>
            </div>
            <button
              type="button"
              title="Reply"
              aria-label={
                "Reply to " +
                (p.mine ? "your pick" : "@" + feed.blendWith + "’s pick")
              }
              onClick={() => open({ reply: p })}
            >
              <Reply />
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function BlendMatch({ feed, row }: { feed: Algo; row: Ranked }) {
  const matched = new Set(row.matchedTopics.map((t) => t.toLowerCase()));
  const mine = feed.blendTopics?.mine.find((t) => matched.has(t.toLowerCase()));
  const theirs = feed.blendTopics?.theirs.find((t) =>
    matched.has(t.toLowerCase()),
  );
  if (!mine && !theirs) return null;
  return (
    <p>
      {mine && theirs
        ? "Both of you"
        : mine
          ? "Your topic"
          : "@" + feed.blendWith + "’s topic"}
      {" · "}
      <b dir="auto">{mine || theirs}</b>
      {mine && theirs && mine.toLowerCase() !== theirs.toLowerCase() && (
        <>
          {" "}
          + <b dir="auto">{theirs}</b>
        </>
      )}
    </p>
  );
}

export function BlendAction({ feed, row, open }: Action & { row: Ranked }) {
  const { id, url, source, title, body } = row.post;
  const label = "Send pick to @" + feed.blendWith;
  return (
    <button
      className="blendSend"
      type="button"
      title={label}
      aria-label={label}
      onClick={() =>
        open({
          post: { id, source, title: (title || body).slice(0, 150), url },
        })
      }
    >
      <Send />
    </button>
  );
}
