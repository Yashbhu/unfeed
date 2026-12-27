import { DarkMode } from "./dark-mode";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { answers } from "../lib/public-pages";
import { HowItWorks } from "./how";
import { FeedMap } from "./feed-map";
import { Computer, Star } from "./net-art";
import { Cable, Mixer, MixPreview, TopicGlobe } from "./tour";
import { NavbarPins } from "./decals";
import { Peeker } from "./peek";
import { builder, draftKey, loadView, storeView } from "./memory";
import {
  addTopics,
  initialMix,
  mixRule,
  mixSchema,
  orbitTopics,
  recentExamples,
  starterTopics,
  type Mix,
} from "../lib/tour";
import type { Source } from "../lib/content";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  SlidersHorizontal,
  Shuffle,
  Check,
  Plus,
  ArrowRight,
} from "lucide-react";
import { firstAction, libraryExample } from "../lib/onboarding";
import { Brand } from "./source-picker";
import type { Theme, Algo, Config, Pref } from "../lib/model";
import type { Entry } from "../lib/discovery";

function Mark() {
  return (
    <>
      unfeed.
      <svg viewBox="0 0 34 34" aria-hidden>
        <path d="M13 0h8l-1 12 10-7 4 7-11 5 11 5-4 7-10-7 1 12h-8l1-12-10 7-4-7 11-5-11-5 4-7 10 7Z" />
      </svg>
    </>
  );
}
export function Landing({
  navigate,
  localLink,
  day = 0,
  asOf,
  theme,
  join,
  platforms,
  signed,
  studio,
  feeds,
  entries,
  samples,
  create,
  findPosts,
  library,
  build,
  prefs,
  readTopics,
  providers = [],
  userKey,
}: {
  navigate: (page: string, id?: string) => void;
  localLink: React.MouseEventHandler;
  day?: number;
  asOf?: number;
  theme: Theme;
  join: () => void;
  platforms: Source[];
  signed: boolean;
  studio: () => void;
  feeds: Algo[];
  entries: Entry[];
  samples: boolean;
  create: (text: string) => void;
  findPosts?: (term: string) => void;
  library: () => void;
  build: (rule: Config) => void;
  prefs: Pref;
  readTopics: (topics: string[], topicSearch?: boolean) => Promise<void>;
  providers?: Source[];
  userKey: string;
}) {
  const look = theme.mascot ? (theme.character ?? "Peek") : "Off";
  const pool = useMemo(
    () => feeds.filter((a) => a.public && a.matchingSources?.length !== 0),
    [feeds],
  );
  const examples = useMemo(
    () =>
      recentExamples(entries, asOf, prefs.homeHours).filter(
        (p) => !prefs.platforms || prefs.platforms.includes(p.source),
      ),
    [entries, asOf, prefs.homeHours, prefs.platforms],
  );
  const suggestions = useMemo(
    () => orbitTopics(pool, examples, day),
    [pool, examples, day],
  );
  const [mix, setMix] = useState(initialMix);
  const [topic, typeTopic] = useState<string>();
  const [error, showError] = useState("");
  const [draft, recover] = useState<string>();
  const [tip, explain] = useState<"freshness" | "quality" | "variety">();
  const key = "tour." + userKey;
  useEffect(() => {
    recover(loadView(draftKey(userKey), builder)?.initial.name);
    setMix(loadView(key, mixSchema) ?? initialMix);
  }, [key]);
  function update(value: Mix) {
    setMix(value);
    storeView(key, value);
    if (value.topics !== mix.topics) {
      typeTopic(undefined);
      showError("");
    }
  }
  const rule = useMemo(() => mixRule(mix, platforms), [mix, platforms]);
  function commitInput() {
    if (topic === undefined) return true;
    const result = addTopics([], topic);
    if (!result.topics) {
      showError(result.error);
      document.querySelector<HTMLInputElement>("#start input")?.focus();
      return false;
    }
    update({ ...mix, topics: [...result.topics] });
    return true;
  }
  const starters = useMemo(
    () =>
      samples
        ? []
        : starterTopics(suggestions, examples, prefs.muted).filter(
            (t) =>
              !prefs.muted.some((m) => m.toLowerCase() === t.toLowerCase()),
          ),
    [samples, suggestions, examples, prefs.muted],
  );
  const [startAt, rotate] = useState(0);
  const input = topic ?? mix.topics.join(", ");
  const [saving, save] = useState(false);
  const [lookup, enableLookup] = useState(prefs.topicSearch ?? true);
  const connected = providers.filter(
    (s) => !prefs.platforms || prefs.platforms.includes(s),
  );
  const channelLookup =
    !providers.includes("YouTube") &&
    (!prefs.platforms || prefs.platforms.includes("YouTube"));
  const canLookup =
    signed &&
    !samples &&
    !prefs.paused &&
    (connected.length > 0 || channelLookup);
  const parsed = addTopics([], input);
  const choice = firstAction(
    { ...mix, topics: [...(parsed.topics ?? [])] },
    prefs,
  );
  // Only a first guest choice can skip the confirmation step. Keep drafts,
  // custom mixes, signed-in lookup consent and existing interests editable.
  const instant =
    !signed &&
    !samples &&
    !prefs.paused &&
    !prefs.interests.length &&
    !input.trim() &&
    choice.kind === "browse" &&
    starters.length > 0;
  const deferred = useDeferredValue(input);
  const example = useMemo(() => {
    const topics = addTopics([], deferred).topics;
    if (samples || prefs.paused || !topics?.length) return;
    return libraryExample(examples, [...topics], platforms, prefs.muted);
  }, [deferred, samples, prefs, examples, platforms]);
  async function submit(text: string, editor = false) {
    if (saving) return;
    const result = addTopics([], text);
    if (!result.topics) {
      showError(result.error);
      document.querySelector<HTMLInputElement>("#start input")?.focus();
      return;
    }
    const next = { ...mix, topics: [...result.topics] };
    update(next);
    const action = firstAction(next, prefs);
    if (editor || action.kind === "editor")
      return build({
        ...mixRule(
          next,
          prefs.platforms ?? [...new Set([...platforms, ...connected])],
        ),
        topicSearch: canLookup && lookup,
      });
    if (
      action.kind === "browse" &&
      (!canLookup ||
        !next.topics.length ||
        (!lookup && prefs.topicSearch === false))
    )
      return navigate("Home");
    save(true);
    try {
      await readTopics(
        action.kind === "save" ? [...action.interests] : prefs.interests,
        canLookup ? lookup : undefined,
      );
      storeView(key, undefined);
    } catch {
      showError(
        "Couldn’t open your feed. Try again or browse without changing topics.",
      );
    } finally {
      save(false);
    }
  }
  const parts = input.split(/[,，]/);
  const last = (parts.pop() || "").trim().toLowerCase();
  const typed =
    topic !== undefined &&
    !!last &&
    !starters.some((t) => t.toLowerCase() === last);
  const close = typed
    ? starters.filter(
        (t) =>
          t.toLowerCase().startsWith(last) &&
          !parts.some((p) => p.trim().toLowerCase() === t.toLowerCase()),
      )
    : [];
  const picks = close.length
    ? close
    : [...starters.slice(startAt), ...starters.slice(0, startAt)];
  // The primary action and the topic shortcuts must use the same visible
  // selection, even immediately after shuffling. Never infer a saved interest.
  const visiblePicks = picks.slice(0, 3);
  const starterLabel = instant
    ? visiblePicks.length === 3
      ? "Mix all 3"
      : visiblePicks.length === 2
        ? "Mix both"
        : "Build feed"
    : undefined;
  const selected = (term: string) =>
    input
      .split(/[,，]/)
      .some((t) => t.trim().toLowerCase() === term.toLowerCase());
  function toggleTerm(term: string) {
    const parsed = addTopics([], close.length ? parts.join(", ") : input);
    if (!parsed.topics) return showError(parsed.error);
    const next = selected(term)
      ? {
          topics: parsed.topics.filter(
            (t) => t.toLowerCase() !== term.toLowerCase(),
          ),
        }
      : addTopics([...parsed.topics], term);
    if (!next.topics) return showError(next.error);
    update({ ...mix, topics: [...next.topics] });
  }
  const account = signed ? "My feed" : "Sign in";
  function randomFeed() {
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    if (chosen) navigate("Feed", chosen.id);
  }
  return (
    <div className="front" onClick={localLink} id="top">
      <a className="skipPage" href="#start">
        Skip to feed builder
      </a>
      <div className="frontTop">
        <nav aria-label="Main" className="frontNav frontWidth">
          <a href="#top" className="frontMark">
            <Mark />
          </a>
          <NavbarPins items={theme.decals} />
          <a className="deskBrowse" href="#how">
            How it works
          </a>
          <a className="deskBrowse" href="#explore">
            Explore
          </a>
          {!signed && (
            <a href="/?view=Home" className="openReader">
              Browse feed <ArrowUpRight />
            </a>
          )}
          <DarkMode compact />
          <button className="frontLogin" onClick={library}>
            {account}
          </button>
        </nav>
        <div className="frontWidth opening">
          <div className="manifesto">
            <h1>
              You’re the
              <br />
              <span>
                algorithm.
                <svg
                  aria-hidden
                  viewBox="0 0 500 32"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M7 24Q214 -4 464 9Q502 13 481 19C354 12 223 18 111 24"
                    fill="#ff81ac"
                    stroke="#17141a"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>
            <p>
              {prefs.paused ? (
                "Personalization is paused. Try a topic in the editor."
              ) : prefs.interests.length ? (
                "Add topics to your feed or make a separate one in the editor."
              ) : instant ? (
                visiblePicks.length > 1 ? (
                  "Pick one topic or mix them in one feed. No signup needed."
                ) : (
                  "Pick a topic to build your feed. No signup needed."
                )
              ) : (
                <>
                  Pick a topic. Get your feed.
                  {!signed && " No signup needed."}
                </>
              )}
            </p>
            {!!picks.length && (
              <div
                className="sampleKeys"
                role="group"
                aria-label="Topics in the library"
              >
                {visiblePicks.map((term) => (
                  <button
                    key={term}
                    type="button"
                    disabled={saving}
                    aria-pressed={instant ? undefined : selected(term)}
                    aria-label={
                      instant ? "Build my " + term + " feed" : undefined
                    }
                    onClick={() =>
                      instant ? void submit(term) : toggleTerm(term)
                    }
                    title={instant ? "Build my " + term + " feed" : term}
                  >
                    {!instant && (selected(term) ? <Check /> : <Plus />)}
                    <span>{term}</span>
                    {instant && <ArrowRight aria-hidden />}
                  </button>
                ))}
                {picks.length > 3 && !close.length && (
                  <button
                    className="nextKeys"
                    disabled={saving}
                    aria-label="Show other topics"
                    title="Show other topics"
                    onClick={() => rotate((startAt + 3) % starters.length)}
                  >
                    <Shuffle />
                  </button>
                )}
              </div>
            )}
            <form
              className="startMix"
              id="start"
              onSubmit={(e) => {
                e.preventDefault();
                const typed = String(
                  new FormData(e.currentTarget).get("topics") ?? "",
                );
                void submit(
                  instant && !typed.trim() ? visiblePicks.join(", ") : typed,
                );
              }}
            >
              <input
                aria-label="Topics for your feed"
                name="topics"
                autoComplete="off"
                maxLength={414}
                disabled={saving}
                enterKeyHint="go"
                placeholder={
                  instant ? "Or type your own topics…" : "Type a topic…"
                }
                aria-describedby={error ? "topicError" : undefined}
                aria-invalid={!!error}
                value={input}
                onChange={(e) => {
                  typeTopic(e.target.value);
                  showError("");
                }}
              />
              <button
                disabled={saving}
                aria-busy={saving}
                title={
                  instant
                    ? "Build a feed with " + visiblePicks.join(", ")
                    : undefined
                }
              >
                {saving
                  ? canLookup && lookup
                    ? "Finding…"
                    : "Opening…"
                  : (starterLabel ?? choice.label)}{" "}
                <ArrowRight />
              </button>
            </form>
            {canLookup && !!parsed.topics?.length && (
              <div className="publicLookup">
                <label>
                  <input
                    disabled={saving}
                    type="checkbox"
                    checked={lookup}
                    onChange={(e) => enableLookup(e.target.checked)}
                  />{" "}
                  Find new posts
                </label>
                <details>
                  <summary>How it works</summary>
                  {channelLookup && "YouTube checks matching channels only. "}
                  {!!connected.length && (
                    <>
                      When needed, Unfeed can send saved topics to{" "}
                      {connected
                        .map((s) =>
                          s === "News"
                            ? "News (Global Voices, Mongabay, NASA)"
                            : s,
                        )
                        .join(", ")}
                      .{" "}
                    </>
                  )}
                  Only public results are shared. Turn this off for private
                  topics.
                </details>
              </div>
            )}
            {error && (
              <p role="alert" id="topicError">
                {error}
              </p>
            )}
            <div className="launchRow">
              <a
                className="lightLink"
                href="#tune"
                onClick={(e) => {
                  if (!commitInput()) e.preventDefault();
                }}
              >
                <ArrowDown /> Try the mixer
              </a>
              {choice.kind !== "editor" ? (
                <button
                  className="lightLink"
                  disabled={saving}
                  onClick={() => void submit(input, true)}
                >
                  <SlidersHorizontal /> Open feed editor
                </button>
              ) : pool.length > 0 ? (
                <button className="lightLink" onClick={randomFeed}>
                  Surprise me
                </button>
              ) : null}
            </div>
            {draft && (
              <button className="resumeMix" onClick={() => create("")}>
                Resume draft <b>{draft}</b>
                <ArrowRight />
              </button>
            )}
          </div>
          <div className="firstLook">
            <Computer look={look} />
            <div className="sampleSlip" role="status" aria-atomic="true">
              {example && !error && deferred === input && (
                <a href={example.url} target="_blank" rel="noreferrer">
                  <span>
                    <Brand s={example.source} /> From {example.source}{" "}
                    <ArrowUpRight aria-hidden />
                  </span>
                  <b dir="auto">{example.excerpt}</b>
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
      <Cable />
      <HowItWorks useTopics={commitInput} />
      <section className="frontWidth tourScene" id="tune">
        <div className="consoleWrap">
          <svg viewBox="0 0 600 520" className="ampStars" aria-hidden>
            <Star x={38} y={123} s={1.1} />
            <Star x={66} y={99} s={0.56} c="#161419" />
            <Star x={556} y={398} s={1.05} c="#fb84b3" />
          </svg>
          <Mixer mix={mix} update={update} explain={explain} />
        </div>
        <div className="sceneCopy">
          <h2>Set the mix.</h2>
          <p className="tuneHint" id="knobHelp" aria-live="polite">
            {tip === "freshness"
              ? "Turn up Freshness to bring newer posts closer to the top, even if they have fewer likes."
              : tip === "quality"
                ? "Turn up Quality to push sales pitches and posts packed with links further down."
                : tip === "variety"
                  ? "Turn up Variety to spread out similar posts and make room for more creators and sources."
                  : "Move a slider to see how it changes your feed. The preview shows you the first post that moves."}
          </p>
          <MixPreview rule={rule} enabled={!samples && entries.length > 0} />
          <a href="#topics" className="makeMix">
            {mix.topics.length ? "Edit topics" : "Pick topics"} <ArrowDown />
          </a>
        </div>
      </section>
      <div className="crossing">
        <Cable reverse />
        {look !== "Off" && look !== "Skate" && (
          <div className="roadPal">
            <Peeker look={look} />
          </div>
        )}
      </div>
      <TopicGlobe
        mix={mix}
        update={update}
        pool={starters}
        submit={(value) =>
          build({
            ...mixRule(
              value,
              prefs.platforms ?? [...new Set([...platforms, ...connected])],
            ),
            topicSearch: canLookup && lookup,
          })
        }
      />
      <FeedMap
        signed={signed}
        findPosts={findPosts}
        day={day}
        feeds={pool}
        entries={entries}
        samples={samples}
        create={create}
      />
      <section
        id="questions"
        className="frontWidth quickAnswers"
        aria-labelledby="questions-title"
      >
        <div>
          <h2 id="questions-title">About Unfeed.</h2>
          <a className="lightLink" href="/guides">
            Read the guides <ArrowUpRight />
          </a>
        </div>
        <div>
          {answers.map(({ q, a, guide }, index) => (
            <details key={q} open={index === 0}>
              <summary>
                {q}
                <Plus aria-hidden="true" />
              </summary>
              <p>{a}</p>
              {guide && (
                <a className="lightLink" href={"/guides/" + guide}>
                  Read the guide <ArrowUpRight />
                </a>
              )}
            </details>
          ))}
        </div>
      </section>
      <footer className="frontEnd frontWidth">
        <div className="footLinks">
          <div className="footerCall">
            <h2>Make it yours.</h2>
            <button className="makeMix" onClick={() => build(rule)}>
              Make a feed <ArrowUpRight />
            </button>
          </div>
          <div>
            <b>Discover</b>
            <a className="deskBrowse" href="#how">
              How it works
            </a>
            <a href="/?view=Explore">Feed marketplace</a>
            <a href="/?view=Home">{signed ? "My feed" : "Browse as a guest"}</a>
            {pool.length > 0 && (
              <button onClick={randomFeed}>Surprise me</button>
            )}
          </div>
          <div>
            <b>Personalize</b>
            <a href="#questions">FAQs</a>
            <a href="/feedback" target="_blank" rel="noopener">
              Send feedback
            </a>
            <a href="/privacy">Privacy</a>
            <button onClick={studio}>Studio</button>
            {!signed && (
              <>
                <button onClick={library}>Sign in</button>
                <button onClick={join}>Create account</button>
              </>
            )}
          </div>
          <a className="toTop" aria-label="Back to top" href="#top">
            <ArrowUp />
          </a>
        </div>
        <a href="#top" className="endMark" aria-label="Unfeed, back to top">
          <svg viewBox="0 0 1120 260" aria-hidden>
            <text
              x="-9"
              y="238"
              textLength="966"
              lengthAdjust="spacingAndGlyphs"
            >
              unfeed.
            </text>
            <path
              transform="translate(947 15) rotate(12 78 79) scale(4.6)"
              d="M13 0h8l-1 12 10-7 4 7-11 5 11 5-4 7-10-7 1 12h-8l1-12-10 7-4-7 11-5-11-5 4-7 10 7Z"
            />
          </svg>
        </a>
      </footer>
    </div>
  );
}
