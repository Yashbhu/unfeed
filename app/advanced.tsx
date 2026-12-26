import { useEffect, useState } from "react";
import {
  ArrowLeft,
  RotateCcw,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Check,
  X,
} from "lucide-react";
import {
  defaults,
  ruleError,
  tuningSchema,
  type Tuning,
  type Mix,
  variables,
} from "../lib/tuning";
import type { Pref } from "../lib/model";
import { signals } from "../lib/model";
import type { Source } from "../lib/platforms";
import { api } from "./client-api";
import { Room, Eyes } from "./room";

type Result = {
  semantic: boolean;
  samples: boolean;
  rows: { title: string; score: number; source: string; id: string }[];
};
function Scale({
  label,
  min = 0,
  max = 100,
  value,
  set,
  suffix = "",
  step = 1,
}: {
  label: string;
  min?: number;
  max?: number;
  value: number;
  set: (v: number) => void;
  suffix?: string;
  step?: number;
}) {
  return (
    <label className="ufScale">
      <span>{label}</span>
      <input
        aria-label={label}
        type="range"
        {...{ min, max, value, step }}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
      <output>
        {min < 0 && value > 0 ? "+" : ""}
        {value}
        {suffix}
      </output>
    </label>
  );
}
function Compare({ draft, issue }: { draft: Mix; issue: string }) {
  const [result, show] = useState<{ before: Result; after: Result }>(),
    [pending, wait] = useState(true),
    [err, fail] = useState(""),
    [attempt, retry] = useState(0);
  const key = JSON.stringify(draft);
  useEffect(() => {
    if (issue) return;
    wait(true);
    fail("");
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      api({ op: "compare", draft: JSON.parse(key) }, ctrl.signal)
        .then((data) => {
          if (!ctrl.signal.aborted) show(data);
        })
        .catch((e) => {
          if (!ctrl.signal.aborted) fail(e.message);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) wait(false);
        });
    }, 440);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [key, issue, attempt]);
  const { before, after } = result ?? {};
  const top = after?.rows.slice(0, 10) ?? [];
  const changes = top.filter((r, i) => r.id !== before?.rows[i]?.id).length;
  return (
    <div className="ufCompare" aria-busy={pending}>
      <div className="ufLine">
        <h2>For you</h2>
        <span role="status">
          {issue
            ? "Check settings"
            : pending
              ? "Comparing…"
              : err
                ? "Preview unavailable"
                : after?.samples
                  ? "Sample preview"
                  : "Ranked preview"}
        </span>
      </div>
      {issue ? (
        <p>{issue}</p>
      ) : err ? (
        <p role="alert">
          {err} <button onClick={() => retry((n) => n + 1)}>Retry</button>
        </p>
      ) : before && after ? (
        <>
          <p>
            {top.length
              ? changes + " of " + top.length + " top positions changed."
              : "No matches. Broaden your interests or sources."}{" "}
            {after.semantic
              ? "Semantic search available."
              : "Text matching only."}
          </p>
          {!!top.length && (
            <>
              <div className="ufTable ufHead">
                <span>Saved</span>
                <span>Draft</span>
                <span>Post</span>
                <span>Points</span>
              </div>
              {top.map((r, i) => {
                const old = before.rows.findIndex((p) => p.id === r.id);
                return (
                  <div className="ufTable" key={r.id}>
                    <span>{old < 0 ? "New" : old + 1}</span>
                    <strong data-rise={old > i || old === -1}>
                      {i + 1}
                      {old < 0 || old > i ? (
                        <ArrowUp />
                      ) : old < i ? (
                        <ArrowDown />
                      ) : null}
                    </strong>
                    <div>
                      <small>{r.source}</small>
                      <b dir="auto">{r.title}</b>
                    </div>
                    <span>{r.score.toFixed(1)}</span>
                  </div>
                );
              })}
              <p>
                Points include diversity adjustments. Each post competes for its
                position against the remaining posts.
              </p>
            </>
          )}
        </>
      ) : (
        <p>Reading your private ranking…</p>
      )}
    </div>
  );
}
function initial(p: Pref, topic?: string): Mix {
  const tuning = p.tuning ?? defaults;
  const add =
    topic &&
    !tuning.topics.some((t) => t.label.toLowerCase() === topic.toLowerCase()) &&
    tuning.topics.length < 12;
  return {
    tuning: add ? { ...tuning, topics: [{ label: topic, points: 0 }] } : tuning,
    influence: p.influence ?? "balanced",
  };
}
export function Advanced({
  prefs,
  sources,
  topic,
  close,
  commit,
  busy,
  error,
}: {
  prefs: Pref;
  sources: Source[];
  topic?: string;
  close: () => void;
  commit: (mix: Mix) => void;
  busy: boolean;
  error?: string;
}) {
  const [draft, set] = useState(() => initial(prefs, topic)),
    [mobile, view] = useState(false),
    [term, write] = useState("");
  const t = draft.tuning,
    update = (patch: Partial<Tuning>) =>
      set({ ...draft, tuning: { ...t, ...patch } });
  const [section, open] = useState(topic ? "Topics" : "Ranking");
  const issue =
    ruleError(t.rule) ||
    (!t.weights.some(Boolean)
      ? "Give at least one signal a weight."
      : !tuningSchema.safeParse(t).success
        ? "Check your values."
        : "");
  const levels = t.weights.reduce((a, b) => a + b, 0);
  const duplicate = t.topics.some(
    (t) => t.label.toLowerCase() === term.trim().toLowerCase(),
  );
  const sourcesInUse = sources.filter(
    (s) => !prefs.platforms || prefs.platforms.includes(s),
  );
  const groups = [
    [
      "Ranking",
      <>
        <p>
          Set the relative weight of each signal. The total is normalized
          automatically.
        </p>
        <div className="ufBand" aria-hidden>
          {t.weights.map((w, i) => (
            <i key={i} style={{ flex: w }} />
          ))}
        </div>
        {signals.map((s, i) => (
          <Scale
            key={s}
            label={s}
            value={t.weights[i]}
            set={(v) => {
              const weights: Tuning["weights"] = [...t.weights];
              weights[i] = v;
              update({ weights });
            }}
          />
        ))}
        <p>
          {levels} total · Affinity accounts for{" "}
          {Math.round((100 * t.weights[2]) / (levels || 1))}% of the base score.
        </p>
      </>,
    ],
    [
      "Learning",
      <>
        <p>How strongly should feedback shape your feed?</p>
        <div className="ufSegment">
          {(["light", "balanced", "strong"] as const).map((v) => (
            <button
              key={v}
              aria-pressed={draft.influence === v}
              onClick={() => set({ ...draft, influence: v })}
            >
              {v}
            </button>
          ))}
        </div>
        <Scale
          label="Memory"
          min={1}
          max={90}
          value={t.halfLife}
          set={(halfLife) => update({ halfLife })}
          suffix="d"
        />
        <Scale
          label="Show less"
          max={200}
          value={t.negative}
          set={(negative) => update({ negative })}
          suffix="%"
        />
        <Scale
          label="Exploration"
          min={-20}
          max={20}
          value={t.explore}
          set={(explore) => update({ explore })}
        />
        <p>
          Feedback loses half its weight after {t.halfLife} days. Show less
          scales negative votes. Exploration adds or subtracts points for
          unfamiliar posts once you have interests or feedback.
        </p>
        <p>
          These controls need affinity above zero. Feedback strength also
          applies to other personalized feeds.
        </p>
      </>,
    ],
    [
      "Variety & sources",
      <>
        <Scale
          label="Diversity"
          value={t.diversity}
          set={(diversity) => update({ diversity })}
        />
        <Scale
          label="Creator limit"
          value={t.creatorLimit}
          min={1}
          max={20}
          set={(creatorLimit) => update({ creatorLimit })}
        />
        <p>
          Limit posts from one creator per 20 results. Strict caps may shorten
          your feed.
        </p>
        {!!sourcesInUse.length && (
          <>
            <h3>Source adjustments</h3>
            <p>Add or subtract points per source in your library.</p>
          </>
        )}
        {sourcesInUse.map((s) => (
          <Scale
            key={s}
            label={s}
            min={-20}
            max={20}
            value={t.sourceBias[s] ?? 0}
            set={(v) => update({ sourceBias: { ...t.sourceBias, [s]: v } })}
          />
        ))}
      </>,
    ],
    [
      "Topics",
      <>
        <p>
          Adjust matching words or phrases in eligible posts. Combined topic
          changes are limited to ±25 points.
        </p>
        {t.topics.map(({ label, points }, i) => (
          <div className="ufTerm" key={label}>
            <Scale
              label={label}
              value={points}
              min={-20}
              max={20}
              set={(points) =>
                update({
                  topics: t.topics.map((x, j) =>
                    j === i ? { ...x, points } : x,
                  ),
                })
              }
            />
            <button
              aria-label={"Remove " + label}
              onClick={() =>
                update({ topics: t.topics.filter((_, j) => j !== i) })
              }
            >
              <X />
            </button>
          </div>
        ))}
        {t.topics.length >= 12 ? (
          <p>Remove a topic to add another.</p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (term.trim() && !duplicate) {
                update({
                  topics: [...t.topics, { label: term.trim(), points: 0 }],
                });
                write("");
              }
            }}
          >
            <input
              placeholder="Word or phrase"
              aria-label="Topic adjustment"
              maxLength={50}
              value={term}
              onChange={(e) => write(e.target.value)}
            />
            <button disabled={!term.trim() || duplicate}>Add</button>
          </form>
        )}
        <Scale
          label="Similarity"
          min={35}
          max={90}
          value={t.similarity}
          suffix="%"
          set={(similarity) => update({ similarity })}
        />
        <p>
          Minimum semantic similarity for single words. Phrases use{" "}
          {t.similarity - 5}% and feedback neighbors use {t.similarity - 12}%.
          Exact matches stay eligible.
        </p>
      </>,
    ],
    [
      "Custom rule",
      <>
        <p>
          Add up to ±25 points before diversity. Use {variables.join(", ")}.
          Each ranges from 0 to 1. Combine with +, -, * and parentheses.
        </p>
        <textarea
          aria-label="Custom rule"
          value={t.rule}
          rows={3}
          maxLength={160}
          spellCheck={false}
          onChange={(e) => update({ rule: e.target.value })}
          placeholder="12 * relevance * quality"
        />
        <div className="ufLine">
          <button
            className="ufSoft"
            onClick={() => update({ rule: "12 * relevance * quality" })}
          >
            Use example
          </button>
          <button onClick={() => update({ rule: "" })}>Clear</button>
        </div>
        <p>
          For example, the rule above rewards posts that score well on both
          relevance and quality.
        </p>
      </>,
    ],
  ] as const;
  return (
    <Room name="Advanced ranking" close={close}>
      <div className="ufBar">
        <button onClick={close} aria-label="Close advanced ranking">
          <ArrowLeft />
        </button>
        <Eyes />
        <h1>Advanced ranking</h1>
        <div className="ufActions">
          <button
            onClick={() => set({ tuning: defaults, influence: "balanced" })}
            aria-label="Reset to defaults"
          >
            <RotateCcw />
            <span>Reset</span>
          </button>
          <button
            className="ufBlack"
            disabled={busy || !!issue}
            onClick={() => commit(draft)}
          >
            <Check />
            Apply
          </button>
        </div>
      </div>
      <div className="ufSwitch ufSegment">
        <button aria-pressed={!mobile} onClick={() => view(false)}>
          Controls
        </button>
        <button aria-pressed={mobile} onClick={() => view(true)}>
          Preview
        </button>
      </div>
      {(error || issue) && (
        <div className="ufAlert" role="alert">
          {issue || error}
        </div>
      )}
      <div className="ufSplit" data-preview={mobile}>
        <div className="ufTune">
          <div className="ufColumn">
            <span className="ufKicker">Private · For you</span>
            <h2>Shape your feed</h2>
            <p>Changes apply to Ranked order. Preview them before saving.</p>
            {prefs.paused && (
              <p>
                <strong>Personalization is paused.</strong> Interest and
                feedback adjustments are inactive.
              </p>
            )}
            {groups.map(([name, body]) => (
              <div className="ufGroup" key={name}>
                <button
                  aria-expanded={section === name}
                  onClick={() => open(section === name ? "" : name)}
                >
                  {name}
                  <ChevronDown />
                </button>
                {section === name && <div>{body}</div>}
              </div>
            ))}
          </div>
        </div>
        <div className="ufPreview">
          <Compare draft={draft} issue={issue} />
        </div>
      </div>
    </Room>
  );
}
