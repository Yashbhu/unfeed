"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  CircleHelp,
  Download,
  Heart,
  Link2,
  Pencil,
  RotateCcw,
  Share2,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import {
  clean,
  invite,
  kinds,
  match,
  parseInvite,
  persona,
  validName,
  type Taste,
} from "../../lib/twins";
import { FeedRun, differentSelection } from "../../lib/feed-run";
import type { TwinPost } from "../../lib/twin-feed";
import { api } from "../client-api";
import { DarkMode } from "../dark-mode";
import { TasteCard, cardPNG } from "./card";
import { SparkSticker } from "./art";
import { PickMachine } from "./machine";
import { Launch } from "./launch";
import { Picker } from "./picker";

type Result = { mine: Taste; other?: Taste; run?: FeedRun };
function ResultFeed({ mine, other, run }: Result) {
  const [view, switchView] = useState(0);
  const picks = view === 2 && other ? other.picks : mine.picks;
  const friend = view === 0 ? other?.picks : undefined;
  const [posts, setPosts] = useState<TwinPost[]>();
  const [failed, fail] = useState(false);
  const [revision, retry] = useState(0);
  useEffect(() => {
    setPosts(undefined);
    fail(false);
    const controller = new AbortController();
    api({ op: "twinFeed", picks, friend }, controller.signal)
      .then(({ posts }) => {
        if (!controller.signal.aborted) setPosts(posts);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [picks, friend, revision]);
  useEffect(() => {
    if (view === 0 && posts?.some((p) => p.mindcase))
      run?.result(false, posts.length);
  }, [posts, run, view]);
  return (
    <section className="ttFeed" aria-label="Ranked posts" aria-live="polite">
      <h2>{other ? "Swap feeds" : "Your three-pick feed"}</h2>
      {other && (
        <>
          <p>
            See what each of you would read, or find a post to send each other.
          </p>
          <nav className="ttSwitch" aria-label="Choose a feed">
            {[
              "Our mix",
              mine.name || "My picks",
              other.name || "Their picks",
            ].map((label, i) => (
              <button
                key={i}
                aria-pressed={view === i}
                onClick={() => {
                  if (i !== view) {
                    setPosts(undefined);
                    switchView(i);
                  }
                }}
              >
                {label}
              </button>
            ))}
          </nav>
        </>
      )}
      {failed ? (
        <p>
          Couldn’t reach the library.{" "}
          <button
            className="ttQuiet"
            onClick={() => {
              fail(false);
              retry((n) => n + 1);
            }}
          >
            Try again
          </button>
        </p>
      ) : !posts ? (
        <p>Finding posts in the Unfeed library…</p>
      ) : !posts.length ? (
        <p>No posts for these picks yet. Your card is ready to share.</p>
      ) : (
        <div key={view} className="ttDeal">
          {posts.map((post) => (
            <a key={post.url} href={post.url} target="_blank" rel="noreferrer">
              <span>
                {post.topic} · {post.source}
                {post.mindcase && " via Mindcase"} <ArrowUpRight />
              </span>
              <strong>{post.title}</strong>
              <span>{post.author}</span>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

function Score({ mine, other }: { mine: Taste; other: Taste }) {
  const { score, pairs } = match(mine.picks, other.picks);
  const [shown, setShown] = useState(score);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let frame = 0;
    function tick(now: number) {
      const progress = Math.min(1, (now - start) / 1300);
      setShown(Math.round(score * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [score]);
  return (
    <>
      <h1>
        <span className="ttPercent" aria-label={score + " percent"}>
          {shown}%
        </span>{" "}
        match.
      </h1>
      <p className="ttIntro">
        {score === 100
          ? "Internet twins. You picked the same three interests."
          : score >= 66
            ? "You’d send each other the same posts."
            : score >= 33
              ? "A little overlap and a lot to show each other."
              : "Two very different corners of the internet."}
      </p>
      <div className="ttMeter" aria-hidden="true">
        <i style={{ width: score + "%" }} />
      </div>
      <div className="ttPairs">
        <div>
          <b>{mine.name || kinds[persona(mine.picks)].title}</b>
          <Heart />
          <b>{other.name || kinds[persona(other.picks)].title}</b>
        </div>
        {pairs.map(({ left, right, points }) => (
          <div key={left}>
            <span>{left}</span>
            <em data-pts={points}>
              {["Different", "Related", "Same"][points]}
            </em>
            <span>{right}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function Help({ pop }: { pop: React.RefObject<HTMLDialogElement | null> }) {
  return (
    <dialog
      ref={pop}
      className="ttDialog"
      aria-labelledby="ttHow"
      onClick={(e) => {
        if (e.target === e.currentTarget) pop.current?.close();
      }}
    >
      <article>
        <button
          aria-label="Close"
          className="ttQuiet"
          onClick={() => pop.current?.close()}
        >
          <X />
        </button>
        <h2 id="ttHow">How it works</h2>
        <p>
          <b>Play three rounds.</b> Choose an answer or press 1–4. Tap a pick to
          change it. Switch to Pick topics to choose interests directly or add
          your own. Your choices carry over.
        </p>
        <p>
          <b>Reveal your card.</b> Your most common category sets your card.
          Your first recognized pick breaks a tie. Add a nickname after the
          reveal if you like.
        </p>
        <p>
          <b>Compare with a friend.</b> Send an invite or pass them your phone.
          They choose before they see your picks.
        </p>
        <p>
          <b>Check the score.</b> Each identical interest earns two points.
          Related picks in the same category, like jazz and guitar, earn one.
          Each pick counts once. We round your points out of six to a
          percentage. Unrecognized topics only match exactly.
        </p>
        <p>
          <b>Keep control.</b> Anyone with the link can read the cards it
          contains. Only the topics are used to find posts in Unfeed’s library.
          No sign-in or reading history required.
        </p>
      </article>
    </dialog>
  );
}

export default function Twins() {
  const [game, setGame] = useState(true);
  const [picks, setPicks] = useState<string[]>([]);
  const [other, setOther] = useState<Taste>();
  const [done, setDone] = useState<Taste>();
  const [nickname, setName] = useState("");
  const [status, tell] = useState("");
  const photo = useRef<HTMLDialogElement>(null);
  const [png, setPng] = useState("");
  const [manual, setManual] = useState("");
  const [broken, invalid] = useState(false);
  const [shared, setShared] = useState(false);
  const [run, setRun] = useState<FeedRun>();
  const previous = useRef<string[]>([]);
  const help = useRef<HTMLDialogElement>(null);
  const deck = useRef<HTMLDivElement>(null);
  const resultTitle = useRef<HTMLDivElement>(null);
  const name = clean(nickname);
  const mine = done && { ...done, name: validName(name) ? name : "" };
  const identity = mine && kinds[persona(mine.picks)];
  const pair = !!mine && !!other;
  // A result only exists after hydration, so SSR never needs a request host.
  const url =
    mine && validName(name)
      ? location.origin +
        location.pathname +
        (other ? invite(other, mine) : invite(mine))
      : "";
  function reset() {
    setGame(true);
    setPicks([]);
    setDone(undefined);
    setName("");
    setManual("");
    tell("");
    setShared(false);
    setRun(undefined);
  }
  function clearHash() {
    if (location.hash)
      history.replaceState(null, "", location.pathname + location.search);
  }
  function start(friend?: Taste) {
    clearHash();
    reset();
    setOther(friend);
    invalid(false);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const open = () => {
      const link = parseInvite(location.hash);
      reset();
      invalid(!link);
      setOther(link?.[0]);
      if (link?.length === 2) {
        setShared(true);
        setDone(link[1]);
        setName(link[1].name);
      }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  useEffect(() => {
    if (done) {
      resultTitle.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, [done]);
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => tell(""), 3200);
    return () => clearTimeout(timer);
  }, [status]);

  function generate(topics: string[]) {
    const chosen = [...topics, ...(other?.picks ?? [])];
    if (differentSelection(chosen, previous.current)) {
      const build = new FeedRun();
      build.begin(window.mindcase);
      setRun(build);
      previous.current = chosen;
    }
    setDone({ name: "", picks: topics });
  }
  async function send(copyOnly: boolean) {
    if (!mine || !validName(name)) return;
    const text = other
      ? `We matched ${match(mine.picks, other.picks).score}% on Unfeed. Can you beat us?`
      : "I picked 3 things I could scroll forever. Can you get a 100% match?";
    setManual("");
    if (!copyOnly && navigator.share) {
      try {
        await navigator.share({ title: "Internet Twins", text, url });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      tell("Link copied");
    } catch {
      setManual(url);
    }
  }
  async function save() {
    const art = deck.current?.querySelector<SVGSVGElement>("svg.tasteCard");
    if (!art) return;
    try {
      const data = await cardPNG(art);
      if (!art.isConnected) return;
      setPng(data);
      photo.current?.showModal();
    } catch {
      tell("Couldn’t save the image. Try a screenshot.");
    }
  }

  return (
    <div className="twins">
      <Launch />
      <nav className="ttNav" aria-label="Internet Twins">
        <a href="/?view=Discover" aria-label="Unfeed home" className="ttBrand">
          unfeed.
          <svg viewBox="0 0 36 36" aria-hidden="true">
            <path d="M17 2Q18 0 19 2L23 12L34 13Q36 14 34 16L26 23L28 33Q28 35 26 34L17 29L8 34Q6 35 6 33L8 22L1 15Q0 13 2 13L13 12Z" />
          </svg>
        </a>
        <button className="ttQuiet" onClick={() => help.current?.showModal()}>
          <CircleHelp />
          How it works
        </button>
        <DarkMode compact />
      </nav>
      <main className={mine ? "ttBoard ttResult" : "ttBoard"}>
        {!mine && (
          <div className="ttHeader">
            {broken && (
              <p className="ttHint" role="alert">
                That link is incomplete. You can still make a new card.
              </p>
            )}
            <h1>
              {other ? "Are you" : "Find your"}
              <br />
              internet{" "}
              <span>
                {other ? "twins?" : "twin."}
                <svg
                  viewBox="0 0 190 22"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path d="M4 18Q56 -2 183 8L177 14Q100 10 4 21Z" />
                  <path d="M29 21Q86 8 187 15" fill="none" strokeWidth="3" />
                </svg>
              </span>
            </h1>
            <p className="ttIntro">
              {other ? (
                <>
                  <b>{other.name || "A friend"}</b> challenged you. Make three
                  picks to see your match.
                </>
              ) : (
                <>
                  What would you both stop scrolling for? Make three picks and
                  challenge a friend.
                </>
              )}
            </p>
          </div>
        )}
        <div className="ttScene">
          {!mine ? (
            <PickMachine picks={picks} />
          ) : (
            <div className="ttReveal" key={pair ? "pair" : "solo"}>
              <div className="ttStack" ref={deck}>
                <div className="ttPrint">
                  <TasteCard profile={mine} url={url} friend={other} />
                </div>
                <div className="ttSticker">
                  <SparkSticker />
                </div>
                <svg className="ttRays" viewBox="0 0 58 53" aria-hidden="true">
                  <path d="M8 41 39 43 M16 15 43 32 M43 5 52 23" />
                </svg>
              </div>
              <div className="ttBurst" aria-hidden="true">
                {Array.from({ length: 16 }, (_, i) => (
                  <i
                    key={i}
                    style={
                      {
                        "--ray": i * 22.5 + "deg",
                        "--radius": (i % 2 ? 63 : 77) + "%",
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
            </div>
          )}
        </div>
        {!mine ? (
          <div className="ttControls">
            <Picker
              key={other ? invite(other) : "solo"}
              picks={picks}
              setPicks={setPicks}
              game={game}
              setGame={setGame}
              comparing={!!other}
              submit={generate}
            />
            {other && (
              <button className="ttQuiet ttReset" onClick={() => start()}>
                Make a solo card instead
              </button>
            )}
          </div>
        ) : (
          <div className="ttDetails" ref={resultTitle} tabIndex={-1}>
            {other ? (
              <>
                <Score mine={mine} other={other} />
                {!shared && (
                  <button
                    className="ttQuiet ttJump"
                    onClick={() =>
                      document.querySelector(".ttFeed")?.scrollIntoView({
                        block: "center",
                        behavior: matchMedia("(prefers-reduced-motion: reduce)")
                          .matches
                          ? "instant"
                          : "smooth",
                      })
                    }
                  >
                    Swap feeds ↓
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="ttKicker">
                  <Sparkles />
                  Your internet personality
                </div>
                <h1>{identity?.title}</h1>
                <p className="ttIntro">{identity?.bio}</p>
              </>
            )}
            {!shared && (
              <label className="ttName">
                <Pencil />
                <input
                  type="text"
                  aria-label="Nickname"
                  placeholder="Add a nickname (optional)"
                  maxLength={16}
                  value={nickname}
                  onChange={(e) => {
                    setName(e.target.value);
                    tell("");
                    setManual("");
                  }}
                />
              </label>
            )}
            {!validName(name) && (
              <p className="ttHint" role="alert">
                Use letters or numbers for your nickname.
              </p>
            )}
            <div className="ttActions">
              <button
                className="ttMain"
                disabled={!validName(name)}
                onClick={() => send(false)}
              >
                <Share2 />
                {pair ? "Share our result" : "Challenge a friend"}
              </button>
              <button
                className="ttBox"
                title="Copy link"
                aria-label="Copy link"
                disabled={!validName(name)}
                onClick={() => send(true)}
              >
                {status === "Link copied" ? <Check /> : <Link2 />}
              </button>
              <button
                className="ttBox"
                aria-label="Save image"
                title="Save image"
                disabled={!validName(name)}
                onClick={save}
              >
                <Download />
              </button>
            </div>
            {manual && (
              <input
                aria-label="Select and copy link"
                readOnly
                onFocus={(e) => e.currentTarget.select()}
                value={manual}
              />
            )}
            <div className="ttNote" role="status">
              {status ||
                (pair
                  ? "The link and QR code include both cards."
                  : "Your link and QR code reveal your picks.")}
            </div>
            <div className="ttAlternates">
              {!shared && (
                <button
                  className="ttQuiet"
                  disabled={!validName(name)}
                  onClick={() => {
                    if (other) {
                      clearHash();
                      setOther(undefined);
                      setManual("");
                      tell("");
                      setRun(undefined);
                    } else start(mine);
                  }}
                >
                  {pair ? (
                    <>
                      <Sparkles />
                      Get my solo card
                    </>
                  ) : (
                    <>
                      <Smartphone />
                      Pass the phone
                    </>
                  )}
                </button>
              )}
              <button
                className="ttQuiet"
                onClick={() => {
                  if (shared) return start();
                  setDone(undefined);
                  setManual("");
                  setRun(undefined);
                  tell("");
                  window.scrollTo(0, 0);
                }}
              >
                <RotateCcw />
                {shared ? "Make my own card" : "Change picks"}
              </button>
            </div>
          </div>
        )}
      </main>
      {mine && !shared && (
        <ResultFeed
          key={pair ? "duo" : "solo"}
          mine={mine}
          other={other}
          run={run}
        />
      )}
      <footer className="ttFoot">
        <span>Internet Twins by Unfeed</span>
        <a href="/privacy">Privacy</a>
      </footer>
      <Help pop={help} />
      <dialog
        ref={photo}
        className="ttDialog ttExport"
        aria-label="Save your card"
        onClick={(e) => {
          if (e.target === e.currentTarget) photo.current?.close();
        }}
        onClose={() => setPng("")}
      >
        <article>
          <button
            className="ttQuiet"
            aria-label="Close image"
            onClick={() => photo.current?.close()}
          >
            <X />
          </button>
          {png && (
            <>
              <img
                src={png}
                alt={pair ? "Your match card" : "Your internet ID"}
              />
              <a
                href={png}
                download={pair ? "unfeed-twins.png" : "unfeed-id.png"}
                className="ttMain"
              >
                <Download /> Download PNG
              </a>
              <p>On mobile, you can also hold the image to save it.</p>
            </>
          )}
        </article>
      </dialog>
    </div>
  );
}
