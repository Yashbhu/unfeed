import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Plus,
  Shuffle,
  SlidersHorizontal,
} from "lucide-react";
import {
  availableSources,
  sources as catalog,
  type Source,
} from "../lib/platforms";
import type { Pref, Theme } from "../lib/model";
import {
  libraryExample,
  setupDraft,
  setupValues,
  topicChoices,
} from "../lib/onboarding";
import { orbitTopics, recentExamples, starterTopics } from "../lib/tour";
import { suggestions } from "../lib/suggestions";
import { loadView, storeView, readLookup, stageLookup } from "./memory";
import { Computer } from "./net-art";
import {
  Brand,
  SourcePicker,
  selectionValid,
  TopicSearch,
} from "./source-picker";

import type { State } from "./home";

type Props = {
  data: State;
  userKey: string;
  look: Theme["character"];
  skip: () => void;
  generate: (
    patch: Pick<Pref, "interests" | "platforms" | "muted" | "topicSearch">,
  ) => Promise<void> | void;
};

export function Setup({ data, userKey, look, skip, generate }: Props) {
  const key = "onboarding." + userKey;
  const imported = availableSources(data.coverage);
  const canRequest =
    !!data.handle &&
    !!data.topicProviders?.length &&
    !data.prefs.paused &&
    !data.samples;
  const [topicSearch, search] = useState(data.prefs.topicSearch ?? true);
  const [selected, select] = useState(data.prefs.interests);
  const [platforms, sources] = useState<Source[]>(
    data.prefs.platforms ??
      (canRequest && imported.length
        ? [...new Set([...imported, ...(data.topicProviders ?? [])])]
        : [...catalog]),
  );
  const [extra, type] = useState("");
  const [muted, mute] = useState(data.prefs.muted.join(", "));
  const [offset, rotate] = useState(0);
  const [show, expand] = useState(false);
  const [ready, mount] = useState(false);
  const [busy, lock] = useState(false);
  const [failure, fail] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const saved = useRef(false);
  const initial = useRef({ selected, platforms, muted });
  const [review, reviewing] = useState(false);
  const [offerStarter, setOfferStarter] = useState(true);
  useEffect(() => {
    const draft = loadView(key, setupDraft);
    if (draft) {
      setOfferStarter(false);
      select(draft.interests);
      sources(draft.platforms);
      type(draft.extra);
      mute(draft.muted);
      rotate(draft.offset);
      expand(draft.step === 1);
    }
    const request = data.handle && readLookup();
    if (!data.handle) stageLookup();
    if (request) {
      stageLookup();
      const existing = draft?.interests ?? data.prefs.interests;
      const input = [draft?.extra, ...request].filter(Boolean).join(", ");
      const next = setupValues(existing, input, "");
      // Keep an over-limit draft editable. Never evict an existing topic.
      if (next.topicIssue) type(input);
      else {
        select(next.interests);
        type("");
      }
      expand(false);
      reviewing(true);
    }
    mount(true);
  }, [key]);

  useEffect(() => {
    if (!ready || saved.current) return;
    // Opening setup alone should never shadow later preference edits.
    const untouched =
      !show &&
      !extra &&
      !offset &&
      muted === initial.current.muted &&
      JSON.stringify(selected) === JSON.stringify(initial.current.selected) &&
      JSON.stringify(platforms) === JSON.stringify(initial.current.platforms);
    storeView(
      key,
      untouched
        ? undefined
        : {
            step: show ? 1 : 0,
            extra,
            muted,
            interests: selected,
            platforms,
            offset,
          },
    );
  }, [key, ready, show, extra, muted, selected, platforms, offset]);

  const entries = useMemo(
    () => recentExamples(data.entries ?? [], data.asOf, data.prefs.homeHours),
    [data],
  );
  const ideas = useMemo(() => {
    const muted = new Set(data.prefs.muted.map((t) => t.toLowerCase()));
    const terms = [
      ...orbitTopics(data.algos, entries, data.day),
      ...suggestions(data),
    ].filter((t) => !muted.has(t.toLowerCase()) && t.length <= 26);
    return starterTopics(terms, entries);
  }, [data, entries]);
  const options = topicChoices(ideas, selected, offset, 5);
  const { interests, topicIssue, mutes, muteIssue } = setupValues(
    selected,
    extra,
    muted,
  );
  const available = platforms.filter((s) => imported.includes(s));
  const valid = selectionValid(platforms, imported, canRequest);
  const selectedKeys = new Set(selected.map((t) => t.toLowerCase()));
  const lastSuggestion = options
    .filter((t) => !selectedKeys.has(t.toLowerCase()))
    .at(-1);
  const canShuffle =
    !!lastSuggestion && ideas.some((t) => !options.includes(t));
  // Offer a single named feed before the first edit. Never put an example
  // into a draft, revive it after a clear, or add it to the reader's picks.
  const starter =
    offerStarter &&
    !review &&
    !show &&
    !data.samples &&
    !data.prefs.paused &&
    !data.prefs.interests.length &&
    !interests.length &&
    !extra &&
    options.find((term) => libraryExample(entries, [term], available, mutes));
  const requested = starter ? [starter] : interests;
  const example =
    data.samples || topicIssue || muteIssue || data.prefs.paused
      ? undefined
      : libraryExample(entries, requested, platforms, mutes);
  const canSave = valid && !topicIssue && !muteIssue;
  function clearDraft() {
    saved.current = true;
    storeView(key, undefined);
  }
  function commit() {
    if (topicIssue) return;
    select(interests);
    type("");
    input.current?.focus();
  }
  function toggle(topic: string) {
    setOfferStarter(false);
    const folded = topic.toLowerCase();
    select((prev) =>
      selectedKeys.has(folded)
        ? prev.filter((t) => t.toLowerCase() !== folded)
        : [...prev, topic],
    );
  }
  async function save() {
    if (busy || !canSave || saved.current) return;
    lock(true);
    fail("");
    try {
      await generate({
        interests: requested,
        muted: mutes,
        platforms,
        topicSearch: canRequest ? topicSearch : undefined,
      });
      clearDraft();
    } catch {
      fail("Couldn’t save your feed. Try again.");
      lock(false);
    }
  }
  return (
    <div className="firstLayout">
      <form
        className="firstForm"
        aria-labelledby="firstHeading"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <h1 id="firstHeading">
          {show ? "Your " : "What are you "}
          <span>
            {show ? "sources" : "into?"}
            <svg
              viewBox="0 0 134 15"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d="M2 10Q64 -2 129 4Q135 5 131 11Q63 7 2 14Z" />
            </svg>
          </span>
        </h1>
        <p className="firstIntro">
          {show
            ? "Choose where your posts come from."
            : data.prefs.paused
              ? "Personalization is paused. Your topics will apply when you resume."
              : review
                ? "Review your topics and sources. Saving updates your Home feed."
                : "Pick one or more topics. You can change them anytime."}
        </p>
        <fieldset disabled={busy}>
          <div hidden={show}>
            <div className="firstInput">
              <input
                ref={input}
                aria-label="Add your own topics"
                name="topics"
                autoComplete="off"
                placeholder="Type a topic, then press Enter"
                maxLength={410}
                enterKeyHint="go"
                value={extra}
                aria-invalid={!!topicIssue}
                aria-describedby={topicIssue ? "topicIssue" : undefined}
                onChange={(e) => {
                  setOfferStarter(false);
                  type(e.target.value);
                }}
              />
              <button
                type="button"
                aria-label="Add topics"
                disabled={!extra.trim() || !!topicIssue}
                onClick={commit}
              >
                <Plus />
              </button>
            </div>
            {topicIssue && (
              <p className="firstIssue" id="topicIssue" role="alert">
                {topicIssue}
              </p>
            )}
            {options.length > 0 && (
              <div className="firstChoices" role="group" aria-label="Topics">
                {options.map((topic) => {
                  const on = selectedKeys.has(topic.toLowerCase());
                  return (
                    <button
                      key={topic}
                      type="button"
                      aria-pressed={on}
                      disabled={!on && interests.length >= 8}
                      onClick={() => toggle(topic)}
                    >
                      {on ? <Check /> : <Plus />}
                      <span>{topic}</span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="firstTools">
              {canShuffle && (
                <button
                  type="button"
                  onClick={() =>
                    rotate((ideas.indexOf(lastSuggestion) + 1) % ideas.length)
                  }
                >
                  <Shuffle />
                  More ideas
                </button>
              )}
              <span role="status">
                {interests.length
                  ? interests.length + " of 8 selected"
                  : "Choose up to 8"}
              </span>
            </div>
          </div>
          <button
            className="firstFilters"
            type="button"
            aria-expanded={show}
            aria-controls="firstOptions"
            onClick={() => {
              setOfferStarter(false);
              expand(!show);
              window.scrollTo({ top: 0, behavior: "instant" });
            }}
          >
            {show ? (
              <>
                <ArrowLeft /> Back to topics
              </>
            ) : (
              <>
                <SlidersHorizontal /> Sources &amp; mutes
              </>
            )}
            <span className="firstBrands" aria-hidden="true">
              {available.slice(0, 3).map((s) => (
                <Brand key={s} s={s} />
              ))}
              {available.length > 3 && <b>+{available.length - 3}</b>}
            </span>
            {!show && <ChevronDown />}
          </button>
          <div id="firstOptions" hidden={!show}>
            <SourcePicker
              canRequest={canRequest}
              compact
              providers={data.topicProviders}
              value={platforms}
              imported={imported}
              change={sources}
              showIssue={false}
            />
            <label>
              Mute words or creators
              <input
                value={muted}
                maxLength={640}
                aria-invalid={!!muteIssue}
                onChange={(e) => mute(e.target.value)}
                placeholder="Separate with commas"
              />
            </label>
          </div>
          {canRequest && !!interests.length && (
            <TopicSearch
              providers={data.topicProviders}
              selected={platforms}
              enabled={topicSearch}
              onChange={search}
            />
          )}
          {show && topicIssue && (
            <p role="alert" className="firstIssue">
              {topicIssue}
            </p>
          )}
          {(!valid || muteIssue) && (
            <p role="alert" className="firstIssue">
              {!valid
                ? imported.length && !canRequest
                  ? "Choose a source from the library."
                  : "Choose at least one source."
                : muteIssue}
            </p>
          )}
          {failure && (
            <p role="alert" className="firstIssue">
              {failure}
            </p>
          )}
        </fieldset>
        <div className="firstActions">
          <button
            className="firstGo"
            type="submit"
            disabled={!ready || busy || !canSave}
          >
            {busy
              ? canRequest && topicSearch && requested.length
                ? "Finding posts…"
                : "Opening…"
              : starter
                ? "Generate " + starter + " feed"
                : review && canRequest && topicSearch && interests.length
                  ? "Save and find posts"
                  : interests.length &&
                      !data.prefs.interests.length &&
                      !data.prefs.paused
                    ? "Generate feed"
                    : "Show my feed"}
            <ArrowRight />
          </button>
          <button
            type="button"
            className="firstSkip"
            disabled={busy}
            onClick={() => {
              clearDraft();
              skip();
            }}
          >
            Skip for now
          </button>
        </div>
      </form>
      <div className="firstAside">
        <div className="entryArt firstArt">
          <Computer look={look} />
        </div>
        <div className="firstSample" aria-live="polite" aria-atomic="true">
          {example ? (
            <a href={example.url} target="_blank" rel="noreferrer">
              <span>
                <Brand s={example.source} />
                From the library <ArrowUpRight />
              </span>
              <b>{example.excerpt}</b>
            </a>
          ) : (
            !!interests.length &&
            !data.prefs.paused &&
            canSave &&
            !data.samples &&
            !!data.entries?.length && (
              <p>
                No direct match in the preview. Try another topic or keep it for
                later.
              </p>
            )
          )}
        </div>
      </div>
    </div>
  );
}
