import { useEffect, useState, type ComponentProps } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  RotateCcw,
} from "lucide-react";
import type { Mix } from "../lib/tuning";
import type { Source } from "../lib/platforms";
import { api } from "./client-api";
import { Score } from "./score";
import { Brand } from "./source-picker";

type Result = {
  semantic: boolean;
  samples: boolean;
  rows: {
    title: string;
    score: number;
    source: Source;
    id: string;
    url?: string;
    author?: string;
    breakdown?: ComponentProps<typeof Score>["r"];
  }[];
};
export function Compare({
  draft,
  issue,
  dirty,
}: {
  draft: Mix;
  issue: string;
  dirty: boolean;
}) {
  const [result, show] = useState<{
      key: string;
      before?: Result;
      after?: Result;
      error?: string;
    }>(),
    [savedKey, toggle] = useState(""),
    [attempt, retry] = useState(0);
  const payload = JSON.stringify(draft);
  const key = attempt + "-" + payload;
  // Derive loading from the request key, so dragging doesn't schedule an
  // extra render on each input. Keep the old list in place until it resolves.
  const pending = result?.key !== key;
  const err = !pending && result?.error;
  const saved = savedKey === key;
  useEffect(() => {
    if (issue) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      api({ op: "compare", draft: JSON.parse(payload) }, ctrl.signal)
        .then((data) => {
          if (!ctrl.signal.aborted) show({ ...data, key });
        })
        .catch((e) => {
          if (!ctrl.signal.aborted) show({ key, error: e.message });
        });
    }, 350);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [key, issue, payload]);
  const { before, after } = result ?? {};
  const top = (saved ? before : after)?.rows.slice(0, 10) ?? [];
  const size = Math.min(
    10,
    Math.max(before?.rows.length ?? 0, after?.rows.length ?? 0),
  );
  const changed = Array.from(
    { length: size },
    (_, i) => after?.rows[i]?.id !== before?.rows[i]?.id,
  ).filter(Boolean).length;
  return (
    <div className="algoPreviewInner">
      <div className="algoLine">
        <h2>{after?.samples ? "Sample preview" : "Feed preview"}</h2>
        <div className="algoChoices" role="group" aria-label="Compare rankings">
          <button aria-pressed={saved} onClick={() => toggle(key)}>
            Saved
          </button>
          <button aria-pressed={!saved} onClick={() => toggle("")}>
            Draft
          </button>
        </div>
      </div>
      {issue ? (
        <p>Fix the highlighted setting to see your preview.</p>
      ) : err ? (
        <p role="alert">
          {err}{" "}
          <button onClick={() => retry((n) => n + 1)}>
            <RotateCcw />
            Retry
          </button>
        </p>
      ) : (
        <>
          <p role="status">
            {pending
              ? "Updating preview…"
              : saved
                ? "Your saved ranking."
                : !dirty
                  ? "Your top posts in Ranked order."
                  : !size
                    ? "No posts to compare."
                    : changed
                      ? changed + " of the top " + size + " positions changed."
                      : "Your top " + size + " stayed in the same order."}
          </p>
          {!pending && !top.length && (
            <div className="algoEmpty">
              <h3>No posts to rank</h3>
              <p>
                {!saved && !!before?.rows.length
                  ? "Try a higher creator limit or broader matching."
                  : "Add sources in Tune feed or choose a wider date range."}
              </p>
            </div>
          )}
          <ol aria-busy={pending}>
            {top.map((r, i) => {
              const prior = before?.rows.findIndex((p) => p.id === r.id) ?? -1;
              return (
                <li key={r.id}>
                  <div className="algoPlace">{i + 1}</div>
                  <div className="algoStory">
                    <div className="algoBy">
                      <Brand s={r.source} />
                      <b>{r.source}</b>
                      {r.author && r.author !== r.source && (
                        <span dir="auto">{r.author}</span>
                      )}
                      {!saved && prior !== i && (
                        <em
                          data-down={prior !== -1 && prior < i}
                          aria-label={
                            prior < 0
                              ? "New to the preview"
                              : "Moved from " + (prior + 1) + " to " + (i + 1)
                          }
                        >
                          {prior < 0 ? (
                            "New"
                          ) : (
                            <>
                              {prior > i ? <ArrowUp /> : <ArrowDown />}
                              {Math.abs(prior - i)}
                            </>
                          )}
                        </em>
                      )}
                    </div>
                    {r.url && /^https:\/\//.test(r.url) && !after?.samples ? (
                      <a href={r.url} target="_blank" rel="noopener noreferrer">
                        <span dir="auto">{r.title}</span>
                        <ArrowUpRight aria-label="Open original post" />
                      </a>
                    ) : (
                      <b dir="auto">{r.title}</b>
                    )}
                    {r.breakdown && (
                      <details>
                        <summary>
                          Why this post? <ChevronDown />
                        </summary>
                        <Score r={r.breakdown} />
                      </details>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          {after && !pending && (
            <p>
              {after.semantic
                ? "Text and meaning matches"
                : "Text matches only"}{" "}
              · Private to you
            </p>
          )}
        </>
      )}
    </div>
  );
}
