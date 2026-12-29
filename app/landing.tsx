import { recordEvent } from "./client-api";
import { invitedTopics, inviteExamples } from "../lib/topic-invite";
import { tagIndex } from "../lib/tag-ideas";
import { DarkMode } from "./dark-mode";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { answers } from "../lib/public-pages";
import { HowItWorks } from "./how";
import type { PostLookup } from "./use-post-lookup";
import { FeedMap } from "./feed-map";
import { TopicFolder } from "./topic-folder";
import { topicPreviews } from "../lib/topic-preview";
import { Mixer, MixPreview, PublicGlobe } from "./tour";
import { NavbarPins } from "./decals";

import { builder, draftKey, loadView, storeView } from "./memory";
import {
  addTopics,
  initialMix,
  mixRule,
  mixSchema,
  libraryTopics,
  recentExamples,
  type Mix,
} from "../lib/tour";
import type { Source } from "../lib/content";
import {
  Search,
  PencilLine,
  ArrowUp,
  ArrowUpRight,
  Shuffle,
  Check,
  Plus,
  ArrowRight,
} from "lucide-react";
import { firstAction, libraryExample } from "../lib/onboarding";
import { Brand } from "./source-picker";
import type { Theme, Algo, Config, Pref } from "../lib/model";
import type { Entry } from "../lib/discovery";

// Open deep links once. A reader can collapse the directory while editing.
function restoreDirectory(node: HTMLDetailsElement | null) {
  if (
    node &&
    (location.hash === "#directory" ||
      new URLSearchParams(location.search).has("browse"))
  )
    node.open = true;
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
  findPosts?: PostLookup;
  library: () => void;
  build: (rule: Config) => void;
  prefs: Pref;
  readTopics: (topics: string[], topicSearch?: boolean) => Promise<void>;
  providers?: Source[];
  userKey: string;
}) {
  const look = theme.mascot ? (theme.character ?? "Phones") : "Off";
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
  const [mix, setMix] = useState(initialMix);
  const [topic, typeTopic] = useState<string>();
  const [error, showError] = useState("");
  const [draft, recover] = useState<string>();
  const [tip, explain] = useState<"freshness" | "quality" | "variety">();
  const key = "tour." + userKey;
  const [ready, setReady] = useState(false);
  const [invitation, setInvitation] = useState("");
  useEffect(() => {
    const openShared = () => {
      const text = invitedTopics(location.hash);
      if (!text) return;
      if (new URLSearchParams(location.search).get("via") !== "picks")
        recordEvent("topic_open");
      setInvitation(text);
      setMix(initialMix);
      typeTopic(text);
      showError("");
    };
    openShared();
    setReady(true);
    window.addEventListener("hashchange", openShared);
    return () => window.removeEventListener("hashchange", openShared);
  }, [key]);
  useEffect(() => {
    recover(loadView(draftKey(userKey), builder)?.initial.name);
    if (!invitedTopics(location.hash))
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

  function commitInput() {
    if (topic === undefined && !starter) return true;
    const result = addTopics([], displayedTopic);
    if (!result.topics) {
      showError(result.error);
      document.querySelector<HTMLInputElement>("#start input")?.focus();
      return false;
    }
    update({ ...mix, topics: [...result.topics] });
    return true;
  }
  const starters = useMemo(
    () => (samples ? [] : libraryTopics(examples, pool, day ?? 0, prefs.muted)),
    [samples, pool, examples, day, prefs.muted],
  );
  const groups = useMemo(
    () =>
      samples || prefs.paused
        ? []
        : topicPreviews(examples, starters, platforms, prefs.muted),
    [samples, prefs.paused, examples, starters, platforms, prefs.muted],
  );
  const [startAt, rotate] = useState(0);
  const [tab, selectTab] = useState(0);
  const tabs = groups
    .slice(startAt)
    .concat(groups.slice(0, startAt))
    .slice(0, 3);
  const currentTab = tab < tabs.length ? tab : 0;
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
  // A suggestion is visible in the form, but isn't a saved draft or a
  // request to run the mixer. An explicitly cleared field stays empty.
  const starter =
    instant && topic === undefined && !mix.topics.length
      ? tabs[currentTab]?.topic
      : undefined;
  const displayedTopic = starter ?? input;
  const firstPrompt = instant && (starter !== undefined || topic !== undefined);
  function previewTab(index: number) {
    selectTab(index);
    if (instant) {
      typeTopic(undefined);
      showError("");
    }
  }
  const deferred = useDeferredValue(input);
  // Typing can preview the shared library. Only an explicit submit may save.
  const rule = useMemo(
    () =>
      mixRule(
        { ...mix, topics: [...(addTopics([], deferred).topics ?? [])] },
        prefs.platforms ?? platforms,
      ),
    [mix, deferred, prefs.platforms, platforms],
  );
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
    if (!editor && !result.topics.length && choice.kind !== "editor") {
      if (firstPrompt) {
        showError("Type a topic or tap one below.");
        document.querySelector<HTMLInputElement>("#start input")?.focus();
        return;
      }
      return navigate("Home");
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
        lookup === (prefs.topicSearch ?? true))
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
  // Use the same related-topic logic as Tune. Completions replace only
  // the unfinished final phrase. Related interests append to the list.
  const suggest = useMemo(
    () =>
      tagIndex(
        samples
          ? []
          : examples
              .slice(0, 80)
              .map((entry) => ({ ...entry, title: "", body: entry.excerpt })),
        pool.map((f) => f.config.topics),
      ),
    [samples, examples, pool],
  );
  const current = parsed.topics ?? [];
  const seed = last || current.at(-1) || "";
  const adding = !!seed;
  const picks = adding
    ? suggest(seed, current, prefs.muted)
    : [...starters.slice(startAt), ...starters.slice(0, startAt)];
  const visiblePicks = picks.slice(0, 3);
  const shared = !!invitation && input === invitation;
  const showFolder = !shared && !input.trim() && groups.length > 0;
  // The invitation stays read-only until the recipient explicitly submits.
  const sharedPosts = useMemo(() => {
    if (!shared || deferred !== input || samples || prefs.paused) return [];
    return inviteExamples(
      examples,
      invitation.split(", "),
      platforms,
      prefs.muted,
    );
  }, [
    shared,
    invitation,
    deferred,
    input,
    samples,
    prefs.paused,
    examples,
    platforms,
    prefs.muted,
  ]);
  const subjectTitle =
    shared && current.length === 1 && current[0].length <= 12
      ? current[0]
      : undefined;
  const selected = (term: string) =>
    input
      .split(/[,，]/)
      .some((t) => t.trim().toLowerCase() === term.toLowerCase());
  function toggleTerm(term: string) {
    const completing = last && term.toLowerCase().startsWith(last);
    const parsed = addTopics([], completing ? parts.join(", ") : input);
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

  const label = saving
    ? canLookup && lookup
      ? "Finding…"
      : "Opening…"
    : firstPrompt
      ? "Generate feed"
      : choice.kind === "editor"
        ? "Preview feed"
        : choice.kind === "browse" &&
            !prefs.interests.length &&
            !signed &&
            !prefs.paused
          ? "Browse feed"
          : choice.label;
  return (
    <div className="front folio" onClick={localLink} id="top">
      <a className="skipPage" href="#start">
        Skip to feed builder
      </a>
      <div className="frontTop coverTop">
        <nav aria-label="Main" className="frontNav coverBar">
          <a href="#top" className="coverLogo" aria-label="Unfeed home">
            unfeed.
            <svg viewBox="0 0 36 36" aria-hidden="true">
              <path d="M17 2Q18 0 19 2L23 12L34 13Q36 14 34 16L26 23L28 33Q28 35 26 34L17 29L8 34Q6 35 6 33L8 22L1 15Q0 13 2 13L13 12Z" />
            </svg>
          </a>
          <NavbarPins items={theme.decals} />
          <a href="#how">How it works</a>
          <DarkMode compact />
          <a className="myFeeds" href="/?view=Home">
            {prefs.interests.length || signed ? "My feed" : "Browse feed"}
          </a>
        </nav>
        <main className="coverIntro">
          <h1 className={shared ? undefined : "topicHeadline"}>
            {subjectTitle ? "Follow" : shared ? "Try this" : "Follow a topic"}{" "}
            <span dir="auto">
              {subjectTitle || (shared ? "feed." : "across the internet.")}
              <svg
                viewBox="0 0 460 110"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <filter
                  id="paintEdge"
                  x="-10%"
                  y="-20%"
                  width="120%"
                  height="140%"
                >
                  <feTurbulence
                    type="fractalNoise"
                    baseFrequency=".15 .46"
                    numOctaves="3"
                    seed="9"
                    result="noise"
                  />
                  <feDisplacementMap
                    in="SourceGraphic"
                    in2="noise"
                    scale="10"
                    xChannelSelector="R"
                    yChannelSelector="G"
                  />
                </filter>
                <path
                  filter="url(#paintEdge)"
                  d="M8 49L21 40L10 39Q14 18 70 10Q154 1 262 5T390 8Q439 10 455 30L447 34L457 41L449 46L458 50L450 67L456 72L445 77L451 82Q448 103 408 104L217 102L72 106Q21 110 8 90L15 85L5 78L13 73L4 69L11 60L2 57Z"
                />
              </svg>
            </span>
          </h1>
          <p>
            {shared ? (
              current.length === 1 ? (
                "Posts, videos and articles from across the web in one feed. Change the topic any time."
              ) : (
                "Follow these topics across apps in one feed. Remove any you don’t want."
              )
            ) : prefs.interests.length && !prefs.paused ? (
              "Follow another interest across the web. Your other topics stay in your feed."
            ) : (
              <>
                Posts, videos and articles from different apps, together in one
                feed.
                {!signed && (
                  <span className="joinNote"> No signup needed.</span>
                )}
              </>
            )}
          </p>
          <form
            className="topicForm"
            id="start"
            onSubmit={(e) => {
              e.preventDefault();
              const typed = String(
                new FormData(e.currentTarget).get("topics") ?? "",
              ).trim();
              void submit(typed);
            }}
          >
            <label htmlFor="startTopics">
              {starter ? <PencilLine aria-hidden /> : <Search aria-hidden />}
            </label>
            <input
              id="startTopics"
              aria-label="Topics for your feed"
              name="topics"
              autoComplete="off"
              maxLength={414}
              disabled={!ready || saving}
              enterKeyHint="go"
              placeholder={
                prefs.interests.length ? "Add a topic…" : "What are you into?"
              }
              aria-describedby={
                error ? "topicError" : instant ? "topicHelp" : undefined
              }
              aria-invalid={!!error}
              value={displayedTopic}
              onFocus={(e) => {
                if (starter) e.currentTarget.select();
              }}
              onChange={(e) => {
                typeTopic(e.target.value);
                showError("");
              }}
            />
            <button
              type="submit"
              disabled={!ready || saving}
              aria-busy={saving}
            >
              {label}
            </button>
          </form>
          {instant && (
            <span className="screenReader" id="topicHelp">
              {starter
                ? "Generate a feed for the selected tab or replace the topic."
                : "Type a topic or choose one below."}
            </span>
          )}
          {shared && (
            <section
              className="sharedPreview"
              aria-label="Shared topic preview"
            >
              {current.length > 1 && (
                <div className="sharedTopics">
                  {current.map((t) => (
                    <button
                      key={t}
                      aria-label={"Remove " + t}
                      onClick={() => {
                        const rest = current.filter((v) => v !== t).join(", ");
                        typeTopic(rest);
                        setInvitation(rest);
                      }}
                    >
                      {t} ×
                    </button>
                  ))}
                </div>
              )}
              {sharedPosts.map((p) => (
                <a key={p.id} href={p.url} target="_blank" rel="noreferrer">
                  <Brand s={p.source} />
                  <span dir="auto">{p.excerpt}</span>
                  <ArrowUpRight aria-hidden />
                </a>
              ))}
              {!sharedPosts.length && !prefs.paused && deferred === input && (
                <p>No preview available. Open the feed to check for matches.</p>
              )}
            </section>
          )}
          {!shared &&
            !showFolder &&
            !!picks.length &&
            (!error || instant) &&
            !!parsed.topics &&
            current.length < 8 && (
              <div
                id="topics"
                className="quickPicks"
                data-wide={
                  visiblePicks.join("").length > (instant ? 31 : 22) ||
                  visiblePicks.some((t) => t.length > 15) ||
                  undefined
                }
                role="group"
                aria-label={
                  instant
                    ? "Create a feed in one tap"
                    : "Add topics to your feed"
                }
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
                {picks.length > 3 && !adding && (
                  <button
                    className="nextKeys"
                    disabled={saving}
                    aria-label="Show other topics"
                    title="Show other topics"
                    onClick={() => rotate((startAt + 3) % starters.length)}
                  >
                    <Shuffle />
                    <span>Shuffle</span>
                  </button>
                )}
              </div>
            )}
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
                    For gaps in the library, Unfeed may send your topic words to
                    Mindcase and selected sources.{" "}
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

          {!shared && example && deferred === input && !error && (
            <a
              className="libraryHit"
              href={example.url}
              target="_blank"
              rel="noreferrer"
            >
              <Brand s={example.source} />
              <span dir="auto">{example.excerpt}</span>
              <ArrowUpRight aria-hidden />
            </a>
          )}
          {choice.kind === "save" && !!prefs.interests.length && (
            <button
              type="button"
              className="separateFeed"
              disabled={saving}
              onClick={() => void submit(input, true)}
            >
              Make a separate feed <ArrowRight aria-hidden />
            </button>
          )}
          {prefs.paused && (
            <p className="topicNote">
              Personalization is paused. New topics open in the editor.
            </p>
          )}
          {!shared && draft && (
            <button className="resumeMix" onClick={() => create("")}>
              Resume draft <b>{draft}</b>
              <ArrowRight />
            </button>
          )}
        </main>
        {showFolder && (
          <TopicFolder
            look={look}
            tabs={tabs}
            current={currentTab}
            select={previewTab}
            shuffle={
              groups.length > 3
                ? () => {
                    previewTab(0);
                    rotate((startAt + 3) % groups.length);
                  }
                : undefined
            }
            saving={!ready || saving}
            instant={instant}
            open={(term) => {
              if (instant) return void submit(term);
              toggleTerm(term);
              document.querySelector<HTMLInputElement>("#start input")?.focus();
            }}
          />
        )}
        {!shared && (
          <div className="topicExtras">
            <div
              className="extraLinks"
              role="navigation"
              aria-label="More ways to use Unfeed"
            >
              <a href="/?view=My%20feeds">My feeds</a>
              <button
                disabled={saving}
                onClick={() => void submit(displayedTopic, true)}
              >
                Open feed editor
              </button>
            </div>
          </div>
        )}
      </div>
      <HowItWorks useTopics={commitInput} />
      <section
        className="folioSection mixScene"
        id="tune"
        aria-labelledby="tuneTitle"
      >
        <div className="mixSide">
          <h2 id="tuneTitle">Choose what shows up first.</h2>
          <p id="knobHelp" aria-live="polite">
            {tip === "freshness"
              ? "Move newer posts to the top."
              : tip === "quality"
                ? "Favor original posts over link dumps and promotions."
                : tip === "variety"
                  ? "Spread similar posts and creators further apart."
                  : "Each feed has its own settings."}
          </p>
          <Mixer
            mix={starter ? { ...mix, topics: [starter] } : mix}
            update={update}
            explain={explain}
          />
        </div>
        <MixPreview rule={rule} enabled={!samples && entries.length > 0} />
        <div className="mixActions">
          <a
            href="#start"
            onClick={() =>
              document
                .querySelector<HTMLInputElement>("#start input")
                ?.focus({ preventScroll: true })
            }
          >
            {displayedTopic.trim() ? "Edit topics" : "Try your topic"}
          </a>
          <button onClick={() => void submit(displayedTopic, true)}>
            Open in editor <ArrowRight />
          </button>
        </div>
      </section>
      <section
        className="folioSection exploreScene"
        id="explore"
        aria-label="Explore public feeds"
      >
        <PublicGlobe feeds={samples ? [] : pool} day={day} />
        <div>
          <h2>
            Explore <br />
            public feeds.
          </h2>
          <p>
            Discover feeds made by the Unfeed community. Follow one you like or
            remix it to make it your own.
          </p>
          <a className="allFeeds" href="/?view=Explore">
            Browse all feeds <ArrowUpRight />
          </a>
        </div>
      </section>
      <section aria-label="Directory">
        <details className="folioDirectory" ref={restoreDirectory}>
          <summary>
            Search feeds, people and posts <Search />
          </summary>
          <FeedMap
            findPosts={findPosts}
            day={day}
            feeds={pool}
            entries={entries}
            samples={samples}
            create={create}
          />
        </details>
      </section>
      <section
        id="questions"
        className="folioSection folioFAQ"
        aria-labelledby="questions-title"
      >
        <h2 id="questions-title">Frequently asked questions</h2>
        <div>
          {answers.map(({ q, a, guide }, index) => (
            <details key={q} open={index === 0}>
              <summary>
                {q}
                <Plus aria-hidden />
              </summary>
              <p>{a}</p>
              {guide && (
                <a href={"/guides/" + guide}>
                  Read the guide <ArrowUpRight />
                </a>
              )}
            </details>
          ))}
        </div>
      </section>
      <footer className="folioSection coverFoot">
        <div className="coverLinks">
          <a
            className="makeAnother"
            href="#start"
            onClick={() =>
              document
                .querySelector<HTMLInputElement>("#start input")
                ?.focus({ preventScroll: true })
            }
          >
            Create feed
          </a>
          <a href="/?view=Explore">Explore</a>
          <a href="/privacy">Privacy</a>
          <a href="/feedback">Feedback</a>
          <details>
            <summary>
              More <Plus />
            </summary>
            <div>
              <a href="/guides">Guides</a>
              <button onClick={studio}>Studio</button>
              {!signed && (
                <>
                  <button onClick={library}>Sign in</button>
                  <button onClick={join}>Create account</button>
                </>
              )}
            </div>
          </details>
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
