import { useEffect, useState } from "react";
import { ArrowLeft, Copy, Share2, Check } from "lucide-react";
import type { Post } from "../lib/content";
import { pickPath, pickTitle } from "../lib/pick-link";
import type { SharedPick } from "../lib/shared-picks";
import { api, recordEvent } from "./client-api";

export function SharePicks({
  posts,
  back,
}: {
  posts: Post[];
  back: () => void;
}) {
  const [rows, load] = useState<SharedPick[]>();
  const [removed, exclude] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [failed, fail] = useState(false);
  const key = JSON.stringify(posts.map((p) => p.id));
  useEffect(() => {
    const controller = new AbortController();
    load(undefined);
    fail(false);
    setMessage("");
    exclude([]);
    api({ op: "pickPreview", ids: JSON.parse(key) }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) load(data.picks);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [key]);
  const ids =
    rows?.filter((r) => !removed.includes(r.id)).map((p) => p.id) ?? [];
  const [manual, show] = useState("");
  const [sending, send] = useState(false);
  async function deliver(native: boolean) {
    const url = new URL(pickPath(ids), location.origin).href;
    show("");
    setMessage("");
    send(true);
    try {
      if (native) await navigator.share({ title: pickTitle(ids.length), url });
      else await navigator.clipboard.writeText(url);
      setMessage(native ? "Shared" : "Link copied");
      recordEvent("picks_share");
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError")) show(url);
    } finally {
      send(false);
    }
  }
  return (
    <div className="shareSheet">
      <button onClick={back}>
        <ArrowLeft /> Back to picks
      </button>
      <h3>Which posts should they see?</h3>
      {failed ? (
        <p role="alert">Couldn’t check these posts. Go back and try again.</p>
      ) : !rows ? (
        <p role="status">Checking posts…</p>
      ) : !rows.length ? (
        <p>These posts are no longer available to share.</p>
      ) : (
        <>
          <p>
            Anyone with the link can see these posts. Your profile stays
            private.
          </p>
          {rows.length < posts.length && (
            <p>Unavailable posts were left out.</p>
          )}
          {rows.map((row) => (
            <label key={row.id}>
              <input
                type="checkbox"
                checked={ids.includes(row.id)}
                disabled={sending}
                onChange={(e) => {
                  setMessage("");
                  show("");
                  exclude(
                    e.target.checked
                      ? removed.filter((id) => id !== row.id)
                      : [...removed, row.id],
                  );
                }}
              />
              <span>
                <b>{row.source}</b>
                <span dir="auto">{row.headline}</span>
              </span>
            </label>
          ))}
          <div className="shareRow">
            {typeof navigator !== "undefined" && !!navigator.share && (
              <button
                className="strongAction"
                disabled={!ids.length || sending}
                onClick={() => deliver(true)}
              >
                <Share2 /> Share
              </button>
            )}
            <button
              className="strongAction"
              disabled={!ids.length || sending}
              onClick={() => deliver(false)}
            >
              {message === "Link copied" ? <Check /> : <Copy />}
              {message === "Link copied" ? "Link copied" : "Copy link"}
            </button>
          </div>
          <span role="status">
            {message === "Link copied" ? (
              <span className="screenReader">{message}</span>
            ) : (
              message
            )}
          </span>
          {manual && (
            <input
              aria-label="Copy this link"
              readOnly
              autoFocus
              onFocus={(e) => e.target.select()}
              value={manual}
            />
          )}
        </>
      )}
    </div>
  );
}
