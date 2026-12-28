import { useState, useEffect, useRef } from "react";
import { ChevronDown, X, ArrowDown } from "lucide-react";
import { defaultHomeHours } from "../lib/model";
import { addTopics } from "../lib/tour";
import { feedIssue } from "../lib/feed-issue";
import { Recipe } from "./recipe";
import { recordBuild } from "./client-api";
import { FeedRun } from "../lib/feed-run";
import { formats } from "../lib/media";
import { rankingKey, changedRules } from "../lib/market";
import type { Ranked } from "../lib/rank";
import { coverUrl, signals, type Config, type Theme } from "../lib/model";
import { availableSources, type Coverage } from "../lib/platforms";
import { storeView } from "./memory";
import { FeedIdentity } from "./feed-identity";
import { Brand, SourcePicker, TopicSearch } from "./source-picker";
import { AgePicker } from "./feed-tuning";
import { Terms } from "./terms";
import { withWeight } from "../lib/tuning";
import { presets } from "./ranking-presets";
export { Brand, Terms };
export function Editor({
  previous,
  requested = false,
  previewed,
  items = [],
  pending,
  previewError,
  curator = "Guest curator",
  suggested = [],
  interests = [],
  samples,
  canRequest,
  providers,
  coverage,
  busy,
  published,
  initial,
  restore,
  memoryKey,
  style,
  save,
  cancel,
  onPreview,
}: {
  previous?: Config;
  requested?: boolean;
  previewed?: Config;
  items?: Ranked[];
  pending?: boolean;
  previewError?: boolean;
  curator?: string;
  suggested?: string[];
  interests?: string[];
  samples?: boolean;
  canRequest?: boolean;
  providers?: Config["sources"];
  coverage: Coverage[];
  busy: boolean;
  published: boolean;
  initial: Config;
  restore: {
    advanced?: boolean;
    original?: string;
    revision?: number;
    fork?: string;
  };
  memoryKey: string;
  style: Theme;
  onPreview: (c: Config, rerank: boolean) => void;
  save: (config: Config, pub: boolean, run: FeedRun) => void;
  cancel: (discard: boolean) => void;
}) {
  const [c, set] = useState(initial);
  // A blank, new feed has no ranking evidence yet. Keep saved feeds, forks
  // and explicitly configured all-topic feeds editable without a prerequisite.
  const [choosing, choose] = useState(
    !restore.original &&
      !restore.fork &&
      !initial.topics.length &&
      initial.name === "My mix" &&
      !requested &&
      !restore.advanced,
  );
  const [first, typeFirst] = useState("");
  const typed = addTopics([], first);
  const [topicPage, flipTopics] = useState(0);
  // Wait for a pause before reading. Never start an import or a build event
  // while the visitor is typing in the initial topic picker.
  const firstRule =
    choosing && typed.topics?.length
      ? { ...initial, topics: [...typed.topics] }
      : undefined;
  const firstKey = firstRule ? rankingKey(firstRule) : "";
  const pickerRequest = useRef("");
  const readyPreview =
    !!firstKey && !!previewed && firstKey === rankingKey(previewed);
  useEffect(() => {
    if (!firstRule || readyPreview || first.trim().length < 2) return;
    const timer = setTimeout(() => {
      pickerRequest.current = firstKey;
      onPreview(firstRule, true);
    }, 420);
    return () => clearTimeout(timer);
  }, [firstKey, readyPreview]);
  const [autoDates, setAutoDates] = useState(
    choosing && initial.windowHours === defaultHomeHours,
  );
  const [widened, setWidened] = useState(false);
  function chooseDates(windowHours: Config["windowHours"]) {
    setAutoDates(false);
    setWidened(false);
    update({ windowHours });
  }
  const automaticName = useRef(
    !restore.original && !restore.fork && initial.name === "My mix",
  );
  function begin(topics: string[]) {
    update({
      topics,
      name: topics.join(" + ").slice(0, 55).trim() || "All topics",
    });
    choose(false);
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>("#editRules .formHead h1")
        ?.focus({ preventScroll: true }),
    );
  }
  const live = availableSources(coverage);
  const [advanced, expand] = useState(restore.advanced ?? false);
  const [uploading, upload] = useState(false);
  const [customize, setCustomize] = useState(
    !!restore.original || !!restore.fork || !!restore.advanced,
  );
  const [identityOpen, setIdentityOpen] = useState(false);
  const update = (patch: Partial<Config>) =>
    set((prev) => ({ ...prev, ...patch }));
  const problem = feedIssue(c);
  const valid = !problem;
  useEffect(() => {
    if (valid && !choosing)
      storeView(memoryKey, { ...restore, initial: c, advanced });
  }, [c, valid, advanced, memoryKey, choosing]);
  const [run] = useState(() => new FeedRun(recordBuild));
  function submit(makePublic: boolean) {
    // A new feed or first publication may start from a restored draft.
    // Share the preview run so a save can never finish it twice.
    if (samples === false && (!restore.original || (makePublic && !published)))
      run.begin(window.mindcase);
    save(c, makePublic, run);
  }
  const priorRules = useRef("");
  const archiveRequest = useRef(false);
  useEffect(() => {
    if (!valid || choosing) return;
    const key = rankingKey(c);
    const rerank = key !== priorRules.current;
    const refresh = () => {
      // Only a submitted mix, explicit remix or manual rule change begins
      // a run. A picker read can already be complete or still in flight.
      if (rerank && !samples && (requested || key !== rankingKey(initial)))
        run.begin(window.mindcase);
      const reuse =
        previewed &&
        !previewError &&
        (!pending || pickerRequest.current === key) &&
        rankingKey(previewed) === key;
      pickerRequest.current = "";
      priorRules.current = key;
      onPreview(c, rerank && !reuse);
    };
    // Commit the first selection before the result effect runs, even if
    // the picker has already loaded it. Only debounce subsequent edits.
    if (!priorRules.current || archiveRequest.current) {
      archiveRequest.current = false;
      return refresh();
    }
    const timer = setTimeout(refresh, rerank ? 320 : 0);
    return () => clearTimeout(timer);
  }, [c, valid, choosing]);
  const review = useRef<HTMLDialogElement>(null);
  const current =
    !choosing &&
    valid &&
    !pending &&
    !!previewed &&
    rankingKey(c) === rankingKey(previewed);
  // Only a new, untouched default window may expand. A chosen date,
  // existing recipe or restored draft always stays exactly as configured.
  const tryArchive =
    current &&
    !previewError &&
    samples === false &&
    !items.length &&
    autoDates &&
    c.topics.length > 0 &&
    c.windowHours === defaultHomeHours;
  useEffect(() => {
    if (tryArchive) {
      archiveRequest.current = true;
      setWidened(true);
      update({ windowHours: 0 });
    } else if (current && !previewError && samples === false) {
      run.result(samples, items.length);
    }
  }, [tryArchive, current, previewError, samples, items, run]);
  const changes = previous ? changedRules(previous, c) : [];
  const counts = c.sources
    .map((s) => [s, items.filter((r) => r.post.source === s).length] as const)
    .filter(([, n]) => n)
    .map(([s, n]) => s + " " + n)
    .join(" · ");
  const [allTopics, showTopics] = useState(false);
  // Include the unfinished term in the live preview. Enter or a comma
  // turns it into a removable chip without starting another feed build.
  const [writing, write] = useState("");
  const entered =
    writing.trim() && writing.trim() === c.topics.at(-1)
      ? c.topics.slice(0, -1)
      : c.topics;
  function changeTopics(topics: string[]) {
    if (widened) setWidened(false);
    update({
      ...(widened ? { windowHours: defaultHomeHours } : {}),
      topics,
      strict: !!topics.length && c.strict,
      ...(automaticName.current
        ? { name: topics.join(" + ").slice(0, 55).trim() || "All topics" }
        : {}),
    });
  }
  function includeTopic(t: string) {
    write("");
    changeTopics([...c.topics, t]);
  }
  const [topicQuery, findTopic] = useState("");
  const preset = presets.find((p) =>
    p.weights.every((w, i) => w === c.weights[i]),
  );
  const rankHelp =
    preset?.label === "Fresh first"
      ? "Give newer posts a bigger boost."
      : preset?.label === "Popular"
        ? "Give engagement more weight within each source."
        : preset
          ? "Balance topic matches, freshness and personal taste."
          : "Using your custom weights from Advanced settings.";

  const choices = [...new Set(suggested)].filter(
    (t) =>
      !c.topics.some((v) => v.toLowerCase() === t.toLowerCase()) &&
      !c.exclude.includes(t),
  );
  const startAt = topicPage < choices.length ? topicPage : 0;
  const title = restore?.fork
    ? "Remix feed"
    : restore?.original
      ? "Edit feed"
      : "New feed";
  if (choosing)
    return (
      <section
        id="editRules"
        tabIndex={-1}
        className="chooseTopic"
        aria-labelledby="newTitle"
      >
        <div className="chooseHead">
          <span>New feed</span>
          <button aria-label="Close" onClick={() => cancel(false)}>
            <X />
          </button>
        </div>
        <h1 id="newTitle">What do you want to follow?</h1>
        <p>Type a topic or pick one below to see matching posts.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (typed.topics?.length) begin([...typed.topics]);
          }}
        >
          <input
            name="topic"
            id="ruleTopics"
            autoFocus
            autoComplete="off"
            aria-label="Topics"
            value={first}
            onChange={(e) => typeFirst(e.target.value)}
            placeholder="Type a topic…"
            enterKeyHint="go"
            maxLength={414}
            aria-invalid={!!typed.error}
            aria-describedby={typed.error ? "newIssue" : undefined}
          />
          <button type="submit" disabled={!typed.topics?.length}>
            Preview
          </button>
        </form>
        {typed.error && (
          <p role="alert" id="newIssue">
            {typed.error}
          </p>
        )}
        {firstRule && first.trim().length >= 2 && (
          <div className="previewPeek" role="status">
            {!readyPreview || pending ? (
              "Checking the library…"
            ) : previewError ? (
              "Couldn’t load posts. Press Preview to retry."
            ) : items.length ? (
              <>
                <strong>
                  {items.length}
                  {items.length === 60 ? "+" : ""}{" "}
                  {items.length === 1 ? "match" : "matches"}
                  {samples ? " · sample" : ""}
                </strong>
                {items.slice(0, 2).map(({ post }) => (
                  <a
                    key={post.id}
                    href={post.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Brand s={post.source} />
                    <span dir="auto">{post.title || post.body}</span>
                  </a>
                ))}
              </>
            ) : (
              "No recent matches. Preview to check older posts."
            )}
          </div>
        )}
        {!first && !!choices.length && (
          <div
            className="topicExamples"
            role="group"
            aria-label="Suggested topics"
          >
            {choices.slice(startAt, startAt + 6).map((t) => (
              <button key={t} onClick={() => begin([t])}>
                {t}
              </button>
            ))}
            {choices.length > 6 && (
              <button
                className="nextTopics"
                onClick={() =>
                  flipTopics(startAt + 6 >= choices.length ? 0 : startAt + 6)
                }
              >
                More topics
              </button>
            )}
          </div>
        )}
        <div className="chooseExisting">
          {!!interests.length && (
            <button onClick={() => begin(interests.slice(0, 8))}>
              Use my topics
            </button>
          )}
          <button onClick={() => begin([])}>Start with all topics</button>
        </div>
      </section>
    );
  return (
    <div className="editor feedForm" id="editRules" tabIndex={-1}>
      <div className="editFields">
        <div className="row formHead">
          <h1 tabIndex={-1}>{title}</h1>
          <button
            onClick={() => {
              if (valid) cancel(false);
              else if (
                confirm(
                  "Close without saving these incomplete changes? Your last valid draft will stay in this tab.",
                )
              )
                cancel(false);
            }}
            aria-label="Close"
            title={valid ? "Close and keep draft" : "Close editor"}
          >
            <X />
          </button>
        </div>

        {previous && restore.fork && (
          <div className="mixOrigin">
            Based on <b>{previous.name}</b>. Your copy saves separately.
          </div>
        )}
        <div className="topicField">
          <label htmlFor="ruleTopics">
            Topics <span>{c.topics.length} / 8</span>
          </label>
          <div
            className="termInput"
            onClick={(e) => {
              if (e.target === e.currentTarget)
                document.getElementById("ruleTopics")?.focus();
            }}
          >
            {entered.map((t, i) => (
              <button
                type="button"
                key={i}
                className="removeTerm"
                aria-label={"Remove " + t}
                onClick={() => {
                  changeTopics(c.topics.filter((_, j) => j !== i));
                }}
              >
                {t}
                <X />
              </button>
            ))}
            <input
              id="ruleTopics"
              aria-invalid={
                c.topics.some((t) => t.length > 50) || c.topics.length > 8
              }
              aria-describedby={!valid ? "ruleIssue" : undefined}
              aria-label="Topics"
              autoComplete="off"
              name="Topics"
              placeholder={entered.length ? "Add another topic…" : "All topics"}
              value={writing}
              disabled={entered.length >= 8}
              onChange={(e) => {
                const parts = e.target.value.split(/[,，]/);
                write(parts.at(-1) || "");
                changeTopics([
                  ...entered,
                  ...parts.map((t) => t.trim()).filter(Boolean),
                ]);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Enter" && writing.trim()) {
                  e.preventDefault();
                  write("");
                } else if (
                  e.key === "Backspace" &&
                  !writing &&
                  entered.length
                ) {
                  e.preventDefault();
                  write(entered[entered.length - 1]);
                }
              }}
              onBlur={(e) => {
                if (
                  !(e.relatedTarget instanceof Element) ||
                  !e.relatedTarget.closest(".topicChoices,.termInput")
                )
                  write("");
              }}
            />
          </div>
        </div>
        {widened && (
          <div className="archiveScope">
            All dates{" "}
            <button type="button" onClick={() => chooseDates(defaultHomeHours)}>
              Use last 7 days
            </button>
          </div>
        )}
        {!previous && !c.topics.length && interests.length > 0 && (
          <button
            type="button"
            className="carryTopics"
            onClick={() => {
              write("");
              const topics = interests.slice(0, 8);
              update({
                topics,
                name:
                  c.name === "My mix"
                    ? topics.join(" + ").slice(0, 55)
                    : c.name,
              });
            }}
          >
            Use my topics <span>{interests.slice(0, 8).join(", ")}</span>
          </button>
        )}
        {choices.length > 0 && c.topics.length < 8 && (
          <div
            className="topicChoices"
            role="group"
            aria-label="Topics in the library"
          >
            {!allTopics &&
              c.topics.length < 8 &&
              choices.slice(0, 3).map((t) => (
                <button key={t} onClick={() => includeTopic(t)}>
                  + {t}
                </button>
              ))}
            {c.topics.length < 8 && (allTopics || choices.length > 3) && (
              <button
                className="toggleSuggestions"
                aria-expanded={allTopics}
                onClick={() => {
                  showTopics(!allTopics);
                  findTopic("");
                }}
              >
                {allTopics ? "Close picker" : "Browse topics"} <ChevronDown />
              </button>
            )}
            {allTopics && c.topics.length < 8 && (
              <div className="topicList">
                <input
                  type="search"
                  value={topicQuery}
                  aria-label="Find a topic"
                  placeholder="Filter suggestions…"
                  autoComplete="off"
                  onChange={(e) => findTopic(e.target.value)}
                />
                <div>
                  {choices
                    .filter((t) =>
                      t.toLowerCase().includes(topicQuery.trim().toLowerCase()),
                    )
                    .map((t) => (
                      <button
                        key={t}
                        onClick={() => {
                          includeTopic(t);
                          findTopic("");
                        }}
                      >
                        + {t}
                      </button>
                    ))}
                  {!choices.some((t) =>
                    t.toLowerCase().includes(topicQuery.trim().toLowerCase()),
                  ) && (
                    <small>
                      No suggestions. You can type your own in Topics.
                    </small>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
        {canRequest && !!c.topics.length && (
          <TopicSearch
            providers={providers}
            selected={c.sources}
            enabled={!!c.topicSearch}
            onChange={(topicSearch) => update({ topicSearch })}
          />
        )}
        <button
          type="button"
          className="customizeFeed"
          onClick={() => setCustomize(!customize)}
          aria-expanded={customize}
          aria-controls="feedSettings"
        >
          Customize feed <ChevronDown aria-hidden />
        </button>
        <div id="feedSettings" hidden={!customize}>
          <details
            className="nameFold"
            open={identityOpen}
            onToggle={(e) => setIdentityOpen(e.currentTarget.open)}
          >
            <summary>
              Name &amp; cover{" "}
              <span>
                {c.name || "Rename"} <ChevronDown aria-hidden />
              </span>
            </summary>
            <FeedIdentity
              compact
              config={c}
              change={(patch) => {
                if (patch.name !== undefined) automaticName.current = false;
                update(patch);
              }}
              uploading={uploading}
              setUploading={upload}
            />
          </details>
          <details className="orderFold">
            <summary>
              Post order{" "}
              <span>
                {preset?.label || "Custom"} <ChevronDown aria-hidden />
              </span>
            </summary>
            <fieldset>
              <legend>What comes first?</legend>
              <div className="formOptions">
                {presets.map(({ label, weights }) => (
                  <button
                    key={label}
                    aria-pressed={weights.every((w, i) => w === c.weights[i])}
                    onClick={() => update({ weights })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <small className="rankHelp" aria-live="polite">
                {rankHelp}
              </small>
            </fieldset>
          </details>
          <details className="sourceFold">
            <summary>
              Sources &amp; filters
              <span>
                {c.sources.length}{" "}
                {c.sources.length === 1 ? "source" : "sources"}{" "}
                <ChevronDown aria-hidden />
              </span>
            </summary>
            <div className="manualRules">
              <AgePicker value={c.windowHours} choose={chooseDates} />
              <label>
                Post format
                <select
                  value={c.format ?? ""}
                  onChange={(e) =>
                    update({
                      format: (e.target.value || undefined) as Config["format"],
                    })
                  }
                >
                  <option value="">All formats</option>
                  {formats.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
              <SourcePicker
                compact
                canRequest={canRequest}
                value={c.sources}
                providers={providers}
                imported={live}
                change={(sources) => update({ sources })}
                showIssue={false}
              />
            </div>
          </details>
          <details
            open={advanced}
            onToggle={(e) => expand(e.currentTarget.open)}
          >
            <summary>
              {c.exclude.length
                ? "Advanced · " + c.exclude.length + " excluded"
                : "Advanced settings"}{" "}
              <ChevronDown aria-hidden="true" />
            </summary>
            <div className="manualRules">
              {" "}
              <Terms
                name="Exclude"
                values={c.exclude}
                change={(exclude) => update({ exclude })}
              />
              <label>
                Description
                <textarea
                  rows={2}
                  value={c.description}
                  maxLength={160}
                  onChange={(e) => update({ description: e.target.value })}
                />
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  disabled={!c.topics.length}
                  checked={c.strict}
                  onChange={(e) => update({ strict: e.target.checked })}
                />
                Exact topic phrases only
              </label>
              <Terms
                name="Require every phrase"
                values={c.required}
                change={(required) => update({ required })}
              />
              {[...signals, "Diversity"].map((s, i) => (
                <label className="range" key={s}>
                  {s}
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={c.weights[i] ?? c.diversity}
                    onChange={(e) => {
                      const value = e.currentTarget.valueAsNumber;
                      if (i === signals.length) update({ diversity: value });
                      else update({ weights: withWeight(c.weights, i, value) });
                    }}
                  />
                  {c.weights[i] ?? c.diversity}
                </label>
              ))}
              {!restore?.fork && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={!!c.theme}
                    onChange={(e) =>
                      update({ theme: e.target.checked ? style : undefined })
                    }
                  />{" "}
                  Publish with my Studio style
                </label>
              )}
            </div>
          </details>
          {changes.length > 0 && (
            <div className="mixOrigin">
              <b>Changed</b> · {changes.join(" · ")}
            </div>
          )}
          <div className="draftChoice">
            <span>
              {valid
                ? "Draft saved in this tab"
                : "Complete the fields to save this draft"}
            </span>
            <button
              onClick={() => {
                if (
                  confirm(
                    "Discard this draft and return to your previous view?",
                  )
                )
                  cancel(true);
              }}
            >
              Discard
            </button>
          </div>
        </div>
      </div>
      <div className="saveRules">
        <div className="matchSummary">
          <div aria-live="polite" aria-atomic="true">
            {!valid ? (
              <span id="ruleIssue" className="ruleIssue">
                {problem}
              </span>
            ) : previewError ? (
              "Preview unavailable"
            ) : !current ? (
              "Updating preview…"
            ) : !items.length ? (
              canRequest &&
              c.topicSearch &&
              c.topics.length &&
              (providers?.some((s) => c.sources.includes(s)) ||
                c.sources.includes("YouTube")) ? (
                c.sources.length === 1 &&
                c.sources[0] === "YouTube" &&
                !providers?.includes("YouTube") ? (
                  "We’ll check matching channels on save."
                ) : (
                  "No matches in these sources."
                )
              ) : (
                "No matches in the library."
              )
            ) : (
              <>
                <strong>
                  {items.length}
                  {items.length === 60 ? "+" : ""} {samples ? "sample " : ""}
                  {items.length === 1 ? "post" : "posts"}
                </strong>
                <small>{counts}</small>
              </>
            )}
          </div>
          {previewError ? (
            <button onClick={() => onPreview(c, true)}>Retry</button>
          ) : valid && current && !items.length && c.windowHours ? (
            <button
              type="button"
              className="reviseRules"
              onClick={() => chooseDates(0)}
            >
              Show older posts
            </button>
          ) : valid &&
            current &&
            !items.length &&
            (c.topics.length ||
              c.exclude.length ||
              c.required.length ||
              c.format ||
              c.strict) ? (
            <button
              type="button"
              className="reviseRules"
              onClick={() =>
                document
                  .querySelector<HTMLElement>(
                    c.topics.length >= 8
                      ? "#editRules .removeTerm"
                      : "#ruleTopics",
                  )
                  ?.focus()
              }
            >
              Edit topics
            </button>
          ) : (
            current &&
            items.length > 0 && (
              <button
                className="toPosts"
                onClick={() => {
                  const el = document.getElementById("readerPreview");
                  el?.scrollIntoView({ block: "start" });
                  el?.focus({ preventScroll: true });
                }}
              >
                Preview <ArrowDown />
              </button>
            )
          )}
        </div>
        <div className="tools">
          <button
            className={!published ? "primary" : undefined}
            disabled={!valid || uploading || busy}
            onClick={() => submit(false)}
          >
            {published
              ? "Make private"
              : restore?.original
                ? "Save changes"
                : "Save privately"}
          </button>
          <button
            className={published ? "primary" : undefined}
            disabled={!valid || uploading || busy || previewError}
            onClick={() => {
              review.current?.showModal();
              review.current?.scrollTo(0, 0);
            }}
          >
            {published ? "Save changes" : "Publish & share"}
          </button>
        </div>
      </div>
      <dialog ref={review} className="review" aria-labelledby="reviewTitle">
        <div className="reviewBody">
          <h2 id="reviewTitle">
            {published ? "Review changes" : "Publish to Discover?"}
          </h2>
          <div className="reviewName">
            <img src={coverUrl(c)} alt="" />
            <div>
              <strong>{c.name}</strong>
              <small>
                {curator}
                {restore.fork && previous ? " · Remix of " + previous.name : ""}
              </small>
            </div>
          </div>
          {c.description && <p>{c.description}</p>}
          <p>
            Anyone can read, follow and remix this feed. Your reactions and
            saved posts stay private.
          </p>
          {curator === "Guest curator" && (
            <p>As a guest, keep this browser’s cookies to manage your feed.</p>
          )}
          {c.theme && (
            <p>
              Includes your Studio style
              {c.theme.decals?.length ? " and stickers" : ""}.
            </p>
          )}
          {previewError ? (
            <p>Preview unavailable. Return to the editor and retry.</p>
          ) : (
            !current && <p>Updating preview…</p>
          )}
          {current && !previewError && !items.length && (
            <p>
              <strong>No matching posts yet.</strong> This feed will open empty
              until new posts match.
            </p>
          )}
          {samples && <p>Preview uses sample posts.</p>}
          <Recipe c={c} />
        </div>
        <div className="reviewActions">
          <button onClick={() => review.current?.close()}>
            Back to editing
          </button>
          <button
            className="primary"
            disabled={!valid || uploading || busy || !current || previewError}
            onClick={() => {
              review.current?.close();
              submit(true);
            }}
          >
            {published ? "Update public feed" : "Publish feed"}
          </button>
        </div>
      </dialog>
    </div>
  );
}
