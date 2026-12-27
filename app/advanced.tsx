import { useRef, useState } from "react";
import {
  ArrowLeft,
  AudioLines,
  Check,
  ChevronDown,
  CodeXml,
  Eye,
  Hash,
  Heart,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  Undo2,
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
import type { Source } from "../lib/platforms";
import { Room } from "./room";
import { Peeker } from "./peek";
import {
  CreatorLimit,
  Dial,
  Preference,
  SignalMixer,
} from "./ranking-controls";
import { Compare } from "./ranking-preview";
import { presets } from "./ranking-presets";
import "./algorithm.css";

const sections = [
  ["Mix", AudioLines, "What comes first?"],
  ["Topics", Hash, "Tune your topics"],
  ["Sources", Layers, "Pick your favorites"],
  ["Variety", Shuffle, "Keep it varied"],
  ["Taste", Heart, "How much should likes matter?"],
  ["Rule", CodeXml, "Write your own rule"],
] as const;
type Section = (typeof sections)[number][0];

function initial(p: Pref, topic?: string): Mix {
  const tuning = p.tuning ?? defaults;
  const add =
    topic &&
    !tuning.topics.some((t) => t.label.toLowerCase() === topic.toLowerCase()) &&
    tuning.topics.length < 12;
  return {
    tuning: add
      ? { ...tuning, topics: [{ label: topic, points: 0 }, ...tuning.topics] }
      : tuning,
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
    [term, write] = useState(""),
    [filter, search] = useState(""),
    [section, open] = useState<Section>(topic ? "Topics" : "Mix");
  const controls = useRef<HTMLDivElement>(null);
  const t = draft.tuning,
    update = (patch: Partial<Tuning>) =>
      set({ ...draft, tuning: { ...t, ...patch } });
  const ruleIssue = ruleError(t.rule);
  const issue =
    ruleIssue ||
    (!t.weights.some(Boolean)
      ? "Turn up at least one slider in Mix."
      : !tuningSchema.safeParse(t).success
        ? "Check your values."
        : "");
  const saved = initial(prefs);
  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);
  const duplicate = t.topics.some(
    (x) => x.label.toLowerCase() === term.trim().toLowerCase(),
  );
  const sourcesInUse = sources.filter(
    (s) => !prefs.platforms || prefs.platforms.includes(s),
  );
  const visible = sourcesInUse.filter((s) =>
    s.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  const modified = sourcesInUse.filter((s) => !!t.sourceBias[s]);
  const validTerm = term.trim() && !duplicate && t.topics.length < 12;
  function add(label: string) {
    update({ topics: [{ label, points: 10 }, ...t.topics] });
    write("");
  }
  function bias(s: Source, points: number) {
    const sourceBias = { ...t.sourceBias };
    if (points) sourceBias[s] = points;
    else delete sourceBias[s];
    update({ sourceBias });
  }
  function exit() {
    if (!busy && (!dirty || confirm("Discard your unsaved algorithm changes?")))
      close();
  }
  const suggested = prefs.interests.filter(
    (x) => !t.topics.some((y) => y.label.toLowerCase() === x.toLowerCase()),
  );
  const mascot =
    prefs.theme?.mascot === false
      ? "Off"
      : (prefs.theme?.character ?? "Phones");
  const options = presets.map((p, i) =>
    i === 0 ? { ...p, weights: defaults.weights } : p,
  );
  return (
    <Room name="Your algorithm" close={exit}>
      <div className="algoWorkshop" data-preview={mobile}>
        <div className="algoBar">
          <button
            aria-label="Close algorithm editor"
            onClick={exit}
            disabled={busy}
          >
            <ArrowLeft />
          </button>
          <h1>Your algorithm</h1>
          <div className="algoTools">
            {dirty && (
              <button
                aria-label="Undo all changes"
                title="Restore saved settings"
                disabled={busy}
                onClick={() => set(saved)}
              >
                <Undo2 />
                <span>Undo changes</span>
              </button>
            )}
            <button
              aria-label="Reset to defaults"
              title="Reset to defaults"
              disabled={busy}
              onClick={() => set({ tuning: defaults, influence: "balanced" })}
            >
              <RotateCcw />
              <span>Reset</span>
            </button>
            <button
              className="algoSave"
              disabled={busy || !!issue || !dirty}
              onClick={() => commit(draft)}
            >
              <Check />
              {busy ? "Saving…" : "Apply"}
            </button>
          </div>
        </div>
        {(error || issue) && (
          <div className="algoWarning" role="alert">
            {issue || error}
            {issue && (
              <button
                onClick={() => {
                  open(ruleIssue ? "Rule" : "Mix");
                  view(false);
                  controls.current?.scrollTo(0, 0);
                }}
              >
                Edit
              </button>
            )}
          </div>
        )}
        <div className="algoBody">
          <div className="algoRail">
            <nav aria-label="Algorithm settings">
              {sections.map(([name, Icon]) => (
                <button
                  key={name}
                  aria-label={name}
                  aria-pressed={section === name && !mobile}
                  onClick={() => {
                    if (section !== name) controls.current?.scrollTo(0, 0);
                    open(name);
                    view(false);
                  }}
                >
                  <Icon />
                  {name}
                  {name === "Topics" && !!t.topics.length ? (
                    <span>{t.topics.length}</span>
                  ) : name === "Sources" && !!modified.length ? (
                    <span>{modified.length}</span>
                  ) : null}
                </button>
              ))}
            </nav>
            <div className="algoPeeker">
              <Peeker look={mascot} docked />
            </div>
          </div>
          <div className="algoEditor" ref={controls}>
            <fieldset className="algoPane" disabled={busy}>
              <h2>{sections.find((s) => s[0] === section)?.[2]}</h2>
              {prefs.paused && (
                <p className="algoWarning">
                  Personalization is paused. Topic boosts and feedback are
                  inactive.
                </p>
              )}
              {section === "Mix" && (
                <>
                  <p>
                    Move one slider and the others adjust to keep the mix at
                    100%.
                  </p>
                  <div
                    className="algoPresets"
                    role="group"
                    aria-label="Ranking presets"
                  >
                    {options.map(({ label, weights }) => (
                      <button
                        key={label}
                        aria-pressed={weights.every(
                          (w, i) => t.weights[i] === w,
                        )}
                        onClick={() => update({ weights })}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <SignalMixer
                    weights={t.weights}
                    change={(weights) => update({ weights })}
                  />
                </>
              )}
              {section === "Sources" && (
                <>
                  <p>
                    Move posts up or down without hiding a platform. Neutral
                    keeps its usual ranking.
                  </p>
                  {sourcesInUse.length > 5 && (
                    <label className="algoFilter">
                      <Search />
                      <input
                        type="search"
                        value={filter}
                        aria-label="Find a source"
                        placeholder="Find a source"
                        onChange={(e) => search(e.target.value)}
                      />
                    </label>
                  )}
                  {modified.length > 0 && (
                    <div className="algoLine">
                      <small>{modified.length} adjusted</small>
                      <button
                        onClick={() => {
                          const sourceBias = { ...t.sourceBias };
                          for (const s of modified) delete sourceBias[s];
                          update({ sourceBias });
                        }}
                      >
                        Reset sources
                      </button>
                    </div>
                  )}
                  {visible.map((s) => (
                    <Preference
                      key={s}
                      name={s}
                      source={s}
                      points={t.sourceBias[s] ?? 0}
                      change={(v) => bias(s, v)}
                    />
                  ))}
                  {!visible.length && (
                    <p>
                      {filter
                        ? "No matching sources."
                        : "No selected sources have posts yet."}
                    </p>
                  )}
                  <p>
                    Only selected sources with posts appear here. Change your
                    selection in Tune feed.
                  </p>
                </>
              )}
              {section === "Variety" && (
                <>
                  <p>
                    Decide how often the same creators and sources appear
                    together.
                  </p>
                  <Dial
                    label="Mix it up"
                    value={t.diversity}
                    output={t.diversity + "%"}
                    hint="Higher values spread out similar posts, creators and platforms."
                    color="#80dce8"
                    set={(diversity) => update({ diversity })}
                  />
                  <CreatorLimit
                    limit={t.creatorLimit}
                    change={(creatorLimit) => update({ creatorLimit })}
                  />
                </>
              )}
              {section === "Topics" && (
                <>
                  <p>
                    Boost or lower posts that mention a word or phrase. This
                    only changes the order of posts already in your feed.
                  </p>
                  {t.topics.length < 12 ? (
                    <>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (validTerm) add(term.trim());
                        }}
                      >
                        <input
                          placeholder="Word or phrase"
                          aria-label="Topic adjustment"
                          value={term}
                          maxLength={50}
                          onChange={(e) => write(e.target.value)}
                        />
                        <button className="algoAdd" disabled={!validTerm}>
                          <Plus />
                          Boost
                        </button>
                      </form>
                      {duplicate && <p role="status">Already in your list.</p>}
                      {!!suggested.length && (
                        <div className="algoSuggest">
                          {suggested.slice(0, 4).map((x) => (
                            <button key={x} onClick={() => add(x)}>
                              <Plus />
                              {x}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <p>Remove a topic to add another.</p>
                  )}
                  {t.topics.map(({ label, points }, i) => (
                    <Preference
                      key={label}
                      name={label}
                      points={points}
                      change={(v) =>
                        update({
                          topics: t.topics.map((x, j) =>
                            j === i ? { ...x, points: v } : x,
                          ),
                        })
                      }
                      remove={() =>
                        update({ topics: t.topics.filter((_, j) => j !== i) })
                      }
                    />
                  ))}
                  <details>
                    <summary>
                      Related matches
                      <ChevronDown />
                    </summary>
                    <Dial
                      label="Similarity"
                      value={t.similarity}
                      min={35}
                      max={90}
                      output={t.similarity + "%"}
                      hint="When meaning search is available, higher values require closer matches. Exact matches still qualify."
                      set={(similarity) => update({ similarity })}
                    />
                    <p>
                      Phrases use {t.similarity - 5}% and feedback matches use{" "}
                      {t.similarity - 12}%. Topic adjustments together can add
                      or subtract up to 25 points.
                    </p>
                  </details>
                </>
              )}
              {section === "Taste" && (
                <>
                  <p>
                    Choose how strongly likes, saves and “Show less” influence
                    your personalized feeds.
                  </p>
                  {!t.weights[2] && (
                    <p className="algoWarning">
                      Raise Personal taste in Mix to use feedback here.
                    </p>
                  )}
                  <div
                    className="algoPresets"
                    role="group"
                    aria-label="Feedback strength"
                  >
                    {(["light", "balanced", "strong"] as const).map((v) => (
                      <button
                        key={v}
                        aria-pressed={draft.influence === v}
                        onClick={() => set({ ...draft, influence: v })}
                      >
                        {v[0].toUpperCase() + v.slice(1)}
                      </button>
                    ))}
                  </div>
                  <Dial
                    label="Memory"
                    value={t.halfLife}
                    min={1}
                    max={90}
                    output={t.halfLife + (t.halfLife === 1 ? " day" : " days")}
                    hint="How long until an old reaction counts half as much."
                    set={(halfLife) => update({ halfLife })}
                  />
                  <Dial
                    label="Show less"
                    value={t.negative}
                    max={200}
                    output={t.negative + "%"}
                    hint="100% gives a negative vote the same weight as a like."
                    color="#ff85ac"
                    set={(negative) => update({ negative })}
                  />
                  <Dial
                    label="Unfamiliar posts"
                    value={t.explore}
                    min={-20}
                    max={20}
                    output={
                      !t.explore
                        ? "Neutral"
                        : (t.explore > 0 ? "+" : "") + t.explore + " pts"
                    }
                    hint="Slide right to explore beyond your tastes, or left to stick with familiar posts."
                    color="#80dce8"
                    set={(explore) => update({ explore })}
                  />
                </>
              )}
              {section === "Rule" && (
                <>
                  <p>
                    Optional. Combine signals to reward a specific kind of post
                    before variety kicks in.
                  </p>
                  <textarea
                    aria-label="Custom rule"
                    value={t.rule}
                    rows={4}
                    maxLength={160}
                    spellCheck={false}
                    aria-invalid={!!ruleIssue}
                    onChange={(e) => update({ rule: e.target.value })}
                    placeholder="12 * relevance * quality"
                  />
                  <div className="algoLine">
                    <button
                      className="algoAdd"
                      onClick={() =>
                        update({ rule: "12 * relevance * quality" })
                      }
                    >
                      Use example
                    </button>
                    <button
                      disabled={!t.rule}
                      onClick={() => update({ rule: "" })}
                    >
                      Clear
                    </button>
                  </div>
                  <p>
                    The example adds up to 12 points for posts that score high
                    on both relevance and quality.
                  </p>
                  <h3>Available signals</h3>
                  <p>{variables.join(", ")}</p>
                  <p>
                    Each ranges from 0 to 1. Use +, −, * and parentheses. A rule
                    can add or subtract up to 25 points.
                  </p>
                </>
              )}
            </fieldset>
          </div>
          <div className="algoPreview">
            <Compare draft={draft} issue={issue} dirty={dirty} />
          </div>
        </div>
        <button
          className="algoMobile"
          aria-pressed={mobile}
          onClick={() => view(!mobile)}
        >
          {mobile ? (
            <>
              <AudioLines />
              Back to controls
            </>
          ) : (
            <>
              <Eye />
              Preview feed
            </>
          )}
        </button>
      </div>
    </Room>
  );
}
