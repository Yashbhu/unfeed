"use client";

import { useEffect, useRef, useState } from "react";
import {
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
  cardIdentity,
  compareTaste,
  personality,
  type Habits,
  type Answer,
  parseInvite,
  validName,
  type Taste,
} from "../../lib/twins";
import { recordEvent } from "../client-api";
import { FeedRun, differentSelection } from "../../lib/feed-run";
import type { Choice } from "../../lib/twin-deal";
import { ResultFeed, MixSummary } from "./mix";
import { DarkMode } from "../dark-mode";
import { TasteCard, cardPNG } from "./card";
import { SparkSticker } from "./art";

import { Instinct } from "./habits";
import { Launch } from "./launch";
import { Duel } from "./duel";

function Score({ mine, other }: { mine: Taste; other: Taste }) {
  const { score, pairs } = compareTaste(mine, other);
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
          ? "Scrollmates. Every pick matched."
          : score >= 66
            ? "You share most of your interests."
            : score >= 33
              ? "A little overlap and a lot to show each other."
              : "Two very different corners of the internet."}
      </p>
      <div className="ttMeter" aria-hidden="true">
        <i style={{ width: score + "%" }} />
      </div>
      <div className="ttPairs">
        <div>
          <b>
            {mine.name || cardIdentity(mine).title}
            {mine.name && mine.habits && (
              <small>{cardIdentity(mine).title}</small>
            )}
          </b>
          <Heart />
          <b>
            {other.name || cardIdentity(other).title}
            {other.name && other.habits && (
              <small>{cardIdentity(other).title}</small>
            )}
          </b>
        </div>
        {pairs.map(({ left, right, points }, i) => (
          <div key={i}>
            <span>{left || "—"}</span>
            <em data-pts={points}>
              {["Different", "Related", "Same"][points]}
            </em>
            <span>{right || "—"}</span>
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
          <b>Find your scroll style.</b> Two questions shape your character.
          Choose a deep dive for a tighter feed or a surprise for more variety.
          You can also skip straight to posts.
        </p>
        <p>
          <b>Keep the one you’d read.</b> Each button names the interest you’ll
          keep. Press 1 or 2, or tap Neither for another pair. The next round
          looks for something related and something new.
        </p>
        <p>
          <b>Make it yours.</b> Choose 3 to 8 interests or add your own in Pick
          topics. Tap a pick to remove it. Reveal your card and try your feed.
        </p>
        <p>
          <b>Send a challenge.</b> Friends get your topic matchups where
          possible. Posts can change. Each identical pick scores two points, a
          related category scores one. Each pick counts once. If you both answer
          the two opening questions, each matching answer also earns two points.
          Your score is the percentage of all available points. Unknown
          interests match exactly.
        </p>
        <p>
          <b>Keep control.</b> Links contain your picks, scroll style answers
          and any nickname. An invite also includes the alternative topics. Only
          you decide whether to save a private feed.
        </p>
      </article>
    </dialog>
  );
}

export default function Twins() {
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [postsOnly, skipHabits] = useState(false);
  const [replays, replay] = useState(0);
  const habits: Habits | undefined =
    answers.length === 2 ? [answers[0], answers[1]] : undefined;
  const [manualMode, setMode] = useState(false);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [ready, hydrated] = useState(false);
  const [opened, openFeed] = useState(false);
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
  const [lastGame, remember] = useState<string[]>([]);
  const help = useRef<HTMLDialogElement>(null);
  const deck = useRef<HTMLDivElement>(null);
  const resultTitle = useRef<HTMLDivElement>(null);
  const name = clean(nickname);
  const mine = done && { ...done, name: validName(name) ? name : "" };
  const identity = mine && cardIdentity(mine);
  const type = mine && personality(mine);
  const canPlay = !other || !!other.habits;
  const pair = !!mine && !!other;
  // A result only exists after hydration, so SSR never needs a request host.
  const url =
    mine && validName(name)
      ? location.origin +
        location.pathname +
        (other ? invite(other, mine) : invite(mine))
      : "";
  function reset() {
    setAnswers([]);
    skipHabits(false);
    setMode(false);
    openFeed(false);
    setChoices([]);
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
      hydrated(true);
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

  function beginFeed(chosen: string[]) {
    if (differentSelection(chosen, previous.current)) {
      const build = new FeedRun(recordEvent);
      build.begin(window.mindcase);
      setRun(build);
      previous.current = chosen;
    }
  }
  function generate() {
    const topics = choices.map((c) => c.topic);
    if (topics.length < (other?.picks.length ?? 3)) return;
    remember(
      choices.flatMap((c) => (c.rival ? [c.topic, c.rival] : [c.topic])),
    );
    const chosen = [...topics, ...(other?.picks ?? [])];
    beginFeed(chosen);
    setDone(
      other && !other.v
        ? { name: "", picks: topics }
        : {
            v: 2,
            name: "",
            picks: topics,
            ...(habits ? { habits } : {}),
            rivals: choices.map((c) => c.rival ?? ""),
          },
    );
  }
  async function send(copyOnly: boolean) {
    if (!mine || !validName(name)) return;
    const text = other
      ? `We matched ${compareTaste(mine, other).score}% on Scrollmates. Can you beat us?`
      : `I got ${identity?.title} on Scrollmates. How much of our feed would we actually share?`;
    setManual("");
    if (!copyOnly && navigator.share) {
      try {
        await navigator.share({ title: "Scrollmates", text, url });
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
    <div className={mine ? "twins tdResults" : "twins tdPlay"}>
      <Launch key={replays} replay={replays > 0} />
      <nav className="ttNav" aria-label="Scrollmates">
        <a href="/?view=Discover" aria-label="Unfeed home" className="ttBrand">
          unfeed.
          <svg viewBox="0 0 36 36" aria-hidden="true">
            <path d="M17 2Q18 0 19 2L23 12L34 13Q36 14 34 16L26 23L28 33Q28 35 26 34L17 29L8 34Q6 35 6 33L8 22L1 15Q0 13 2 13L13 12Z" />
          </svg>
        </a>
        <span className="tdTitle smStill">Scrollmates</span>
        <button
          className="tdTitle smReplay"
          type="button"
          aria-label="Replay Scrollmates intro"
          title="Replay intro"
          onClick={() => replay((n) => n + 1)}
        >
          Scrollmates
        </button>
        <button className="ttQuiet" onClick={() => help.current?.showModal()}>
          <CircleHelp />
          How it works
        </button>
        <DarkMode compact />
      </nav>
      {broken && (
        <p className="ttHint" role="alert">
          That link is incomplete. You can still make a new card.
        </p>
      )}
      {!mine ? (
        ready ? (
          <Duel
            key={other ? invite(other) : "solo"}
            prologue={
              canPlay && !habits && !postsOnly ? (
                <Instinct
                  answers={answers}
                  friend={other}
                  change={setAnswers}
                  skip={() => {
                    setAnswers([]);
                    skipHabits(true);
                  }}
                />
              ) : null
            }
            editAnswers={
              canPlay
                ? () => {
                    skipHabits(false);
                    setAnswers([]);
                    window.scrollTo(0, 0);
                  }
                : undefined
            }
            previous={lastGame}
            choices={choices}
            setChoices={setChoices}
            friend={other}
            manual={manualMode}
            mode={setMode}
            submit={generate}
            solo={() => start()}
          />
        ) : (
          <main className="tdBoard tdStartup">
            <h1>What’s your internet personality?</h1>
            <p>Keep the posts you’d read and compare your mix with a friend.</p>
          </main>
        )
      ) : (
        <main className="ttBoard ttResult">
          <div className="ttScene">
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
          </div>
          <div className="ttDetails" ref={resultTitle} tabIndex={-1}>
            {other ? (
              <>
                <Score mine={mine} other={other} />
                {!shared && (
                  <button
                    className="ttQuiet ttJump"
                    onClick={() =>
                      document.querySelector(".tdFeed")?.scrollIntoView({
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
                  {type ? "Your scroll personality" : "Your internet mix"}
                </div>
                <h1 className="tdName">{identity?.title}</h1>
                {type && <p className="smBio">{type.bio}</p>}
                <MixSummary picks={mine.picks} />
                <button
                  className="ttQuiet tdRead"
                  onClick={() => {
                    document
                      .querySelector(".tdFeed")
                      ?.scrollIntoView({ block: "start" });
                  }}
                >
                  Read your feed ↓
                </button>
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
                  : "Your link and QR code include your choices.")}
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
            {shared && !opened && (
              <button
                className="tdSave"
                onClick={() => {
                  beginFeed([...mine.picks, ...(other?.picks ?? [])]);
                  openFeed(true);
                  requestAnimationFrame(() =>
                    document
                      .querySelector(".tdFeed")
                      ?.scrollIntoView({ block: "start" }),
                  );
                }}
              >
                Build our feed
              </button>
            )}
            {!shared && (
              <button className="ttQuiet tdReplay" onClick={() => start()}>
                Play again
              </button>
            )}
          </div>
        </main>
      )}
      {mine && (!shared || opened) && (
        <ResultFeed
          key={JSON.stringify([
            mine.picks,
            other?.picks,
            mine.habits,
            other?.habits,
          ])}
          mine={mine}
          other={other}
          run={run}
        />
      )}
      <footer className="ttFoot">
        <span>Scrollmates by Unfeed</span>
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
                download={pair ? "scrollmates-match.png" : "scrollmates.png"}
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
