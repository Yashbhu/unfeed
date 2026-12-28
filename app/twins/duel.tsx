import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  Dices,
  Grid2X2,
  LoaderCircle,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import { api } from "../client-api";
import {
  clean,
  keyOf,
  mixLimit,
  mixTopic,
  suggestions,
  type Taste,
} from "../../lib/twins";
import { deal, type Choice, type Option } from "../../lib/twin-deal";
import type { PickPost } from "../../lib/twin-library";
import { TopicIcon } from "./topics";
import { PickMachine } from "./machine";

export function Thumb({
  post,
  link = false,
}: {
  post: PickPost;
  link?: boolean;
}) {
  const [failed, fail] = useState(false);
  if (!post.image || failed) return null;
  return (
    <span className="tdPreview">
      <img
        src={post.image}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => fail(true)}
      />
      {link && post.video && (
        <span>
          <Play fill="currentColor" />
        </span>
      )}
    </span>
  );
}

function Poster({
  option,
  side,
  take,
}: {
  option: Option;
  side: number;
  take: () => void;
}) {
  const { topic, post } = option;
  return (
    <article className="tdPoster" data-side={side}>
      {post ? (
        <a
          className="tdSource"
          href={post.url}
          rel="noreferrer"
          target="_blank"
          title={"Open on " + post.source}
        >
          <b>{post.source}</b>
          <span>{post.author === post.source ? "" : post.author}</span>
          {post.video ? "Watch" : "Open"}
          <ArrowUpRight />
        </a>
      ) : (
        <div className="tdSource">Topic only</div>
      )}
      <button
        className="tdSelect"
        type="button"
        aria-label={"Keep " + topic}
        aria-keyshortcuts={String(side)}
        onClick={take}
      >
        <span className="tdContent">
          {post && <Thumb post={post} />}
          <span className="tdCopy" dir="auto">
            {post?.title || topic}
          </span>
          <span className="tdPin">
            <TopicIcon tag={topic} />
          </span>
        </span>
        <span className="tdKeep">
          <span>
            <Plus /> Keep
          </span>
          <strong dir="auto">{topic}</strong>
          <kbd>{side}</kbd>
        </span>
      </button>
    </article>
  );
}

function Topics({
  choices,
  add,
  limit,
  pool,
}: {
  choices: Choice[];
  add: (topic: string) => void;
  limit: number;
  pool: PickPost[];
}) {
  const [input, write] = useState("");
  const [start, shift] = useState(0);
  const [error, fail] = useState("");
  const selected = choices.map((c) => keyOf(c.topic));
  const text = clean(input);
  const catalogue = useMemo(() => {
    const terms = [...suggestions.flat(), ...pool.map((p) => p.topic)];
    return [...new Map(terms.map((t) => [keyOf(t), t])).values()];
  }, [pool]);
  const unpicked = catalogue.filter(
    (t) => !selected.includes(keyOf(t)) && keyOf(t).includes(keyOf(text)),
  );
  const offset = unpicked.length ? start % unpicked.length : 0;
  function choose(t: string) {
    if (!mixTopic(t))
      return fail(
        "Use a topic of up to 32 characters, with letters or numbers.",
      );
    if (selected.includes(keyOf(t))) return fail("Already in your mix.");
    if (choices.length >= limit) return fail("Remove a pick to make space.");
    add(t);
    write("");
    fail("");
  }
  return (
    <section className="tdTopics" aria-label="Pick topics">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          choose(text);
        }}
      >
        <input
          aria-label="Add your own interest"
          placeholder="Find or add any interest"
          value={input}
          maxLength={32}
          onChange={(e) => {
            write(e.target.value);
            shift(0);
            fail("");
          }}
        />
        <button
          disabled={!text || choices.length === limit}
          type="submit"
          aria-label="Add interest"
        >
          <Plus /> Add
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {choices.length === limit ? (
        <p>All slots filled. Tap a pick below to replace it.</p>
      ) : (
        <>
          <div className="tdTags">
            {unpicked
              .slice(offset)
              .concat(unpicked.slice(0, offset))
              .slice(0, 12)
              .map((topic) => (
                <button key={topic} onClick={() => choose(topic)}>
                  <TopicIcon tag={topic} />
                  <span>{topic}</span>
                </button>
              ))}
          </div>
          {!unpicked.length && text && (
            <p>Press Add to include “{text}” in your mix.</p>
          )}
          {unpicked.length > 12 && (
            <button className="ttQuiet" onClick={() => shift(start + 12)}>
              <Shuffle /> More topics
            </button>
          )}
        </>
      )}
    </section>
  );
}

type Props = {
  prologue?: React.ReactNode;
  editAnswers?: () => void;
  choices: Choice[];
  setChoices: (choices: Choice[]) => void;
  friend?: Taste;
  previous?: string[];
  submit: () => void;
  solo: () => void;
  manual: boolean;
  mode: (manual: boolean) => void;
};
export function Duel({
  prologue,
  editAnswers,
  choices,
  setChoices,
  friend,
  previous,
  submit,
  solo,
  manual,
  mode,
}: Props) {
  const [pool, fill] = useState<PickPost[]>([]);
  const [seed, seedWith] = useState(0);
  const [skips, discard] = useState<string[]>([]);
  const [request, ask] = useState({ page: 0 });
  const [more, hasMore] = useState(false);
  const [loading, load] = useState(true);
  const [failed, fail] = useState(false);
  const limit = friend?.picks.length ?? mixLimit;
  const minimum = friend?.picks.length ?? 3;
  const left = minimum - choices.length;
  const full = choices.length === limit;
  const replay = !!friend?.rivals?.some(Boolean);
  const undo = useRef<{ choices: Choice[]; skips: string[] }[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    load(true);
    fail(false);
    api({ op: "twinDeck", page: request.page }, controller.signal)
      .then(({ posts, more }) => {
        if (controller.signal.aborted) return;
        fill((prev) => [
          ...new Map([...prev, ...posts].map((p) => [p.url, p])).values(),
        ]);
        hasMore(more);
        seedWith((prev) => prev || Math.floor(Math.random() * 2147483647));
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) load(false);
      });
    return () => controller.abort();
  }, [request]);

  const hand = useMemo(
    () =>
      full ? undefined : deal(pool, choices, skips, seed, friend, previous),
    [full, pool, choices, skips, seed, friend, previous],
  );
  function commit(next: Choice[], skipped = skips) {
    undo.current = [...undo.current.slice(-19), { choices, skips }];
    setChoices(next);
    discard(skipped);
  }
  function back() {
    const prior = undo.current.pop();
    if (prior) {
      setChoices(prior.choices);
      discard(prior.skips);
    } else if (choices.length) setChoices(choices.slice(0, -1));
  }
  function remove(i: number) {
    commit(choices.filter((_, n) => i !== n));
  }
  function keep(i: number) {
    if (!hand || full || loading) return;
    const choice = { topic: hand[i].topic, rival: hand[1 - i].topic };
    commit([...choices, choice]);
  }
  function neither() {
    if (hand && !loading)
      commit(choices, skips.concat(hand.map((o) => o.topic)));
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        prologue ||
        manual ||
        e.repeat ||
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        document.querySelector(".ttLaunch,dialog[open]") ||
        (e.target instanceof Element &&
          e.target.closest("input,textarea,select,[contenteditable]"))
      )
        return;
      if (e.key === "1" || e.key === "2") {
        e.preventDefault();
        keep(Number(e.key) - 1);
      }
      if (e.key === "ArrowDown" && hand) {
        e.preventDefault();
        neither();
      }
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });
  if (prologue) return prologue;
  const swap = () => mode(!manual);
  return (
    <main className="tdBoard">
      <div className="tdHeading">
        {!full && (
          <span className="tdBuddy">
            <PickMachine picks={choices.slice(-3).map((c) => c.topic)} />
          </span>
        )}
        <div>
          <h1>
            {manual
              ? "Pick your topics."
              : full
                ? "Your mix is ready."
                : "Which one stays?"}
          </h1>
          <p>
            {friend ? (
              <>
                <b>{friend.name || "A friend"}</b> challenged you.{" "}
                {replay ? "Play their matchups" : "Make " + minimum + " picks"}{" "}
                to see your match.
              </>
            ) : manual ? (
              "Type your own or choose below. Each pick shapes your feed."
            ) : full ? (
              "Reveal your card or remove a pick to keep playing."
            ) : (
              "Keep 3 to reveal your card. Go up to 8 for a deeper mix."
            )}
          </p>
        </div>
      </div>
      {manual ? (
        <Topics
          choices={choices}
          add={(topic) => commit([...choices, { topic }])}
          limit={limit}
          pool={pool}
        />
      ) : full ? (
        <div className="tdReady">
          <PickMachine picks={choices.slice(-3).map((c) => c.topic)} />
        </div>
      ) : loading ? (
        <div className="tdEmpty" role="status">
          <LoaderCircle /> Dealing posts…
        </div>
      ) : hand ? (
        <div className="tdHand" key={hand.map((o) => o.topic).join("/")}>
          <Poster option={hand[0]} side={1} take={() => keep(0)} />
          <span className="tdVersus" aria-hidden="true">
            vs
          </span>
          <Poster option={hand[1]} side={2} take={() => keep(1)} />
        </div>
      ) : (
        <div className="tdEmpty">
          <p>
            {failed
              ? "Couldn’t load the library."
              : !pool.length
                ? "No verified posts available for this round."
                : "You’ve played this set."}
          </p>
          {(failed || more) && (
            <button
              className="ttQuiet"
              onClick={() =>
                ask({ page: failed ? request.page : request.page + 1 })
              }
            >
              {failed ? "Try again" : "Deal more posts"} <ChevronRight />
            </button>
          )}
          {!!skips.length && (
            <button className="ttQuiet" onClick={() => commit(choices, [])}>
              <RotateCcw /> Revisit skipped posts
            </button>
          )}
        </div>
      )}
      <div className="tdActions">
        <button
          className="ttQuiet"
          onClick={back}
          disabled={!undo.current.length && !choices.length}
        >
          <Undo2 /> Undo
        </button>
        {!manual && hand && (
          <button className="ttQuiet" onClick={neither} disabled={loading}>
            <Shuffle /> Neither
          </button>
        )}
        <button className="ttQuiet" onClick={swap}>
          {manual ? (
            <>
              <Dices /> Play posts
            </>
          ) : (
            <>
              <Grid2X2 /> Pick topics
            </>
          )}
        </button>
      </div>
      <div className="tdPocket">
        <div className="tdPicks" aria-live="polite">
          {choices.map(({ topic }, i) => (
            <button
              key={topic}
              title={"Remove " + topic}
              aria-label={"Remove " + topic}
              onClick={() => remove(i)}
            >
              <TopicIcon tag={topic} />
              <span>{topic}</span>
              <X />
            </button>
          ))}
          {Array.from({ length: Math.max(0, left) }, (_, i) => (
            <span className="tdBlank" key={i} aria-hidden="true">
              {i + choices.length + 1}
            </span>
          ))}
        </div>
        <button
          className="ttMain tdReveal"
          data-ready={left <= 0}
          onClick={submit}
          disabled={left > 0}
        >
          {left > 0 ? (
            <>
              {left} more {left === 1 ? "pick" : "picks"}
            </>
          ) : (
            <>
              <Sparkles />
              {friend ? "Reveal our match" : "Reveal my card"}
            </>
          )}
        </button>
      </div>
      {editAnswers && (
        <button className="ttQuiet smEdit" onClick={editAnswers}>
          Edit scroll style
        </button>
      )}
      {friend && (
        <button className="ttQuiet ttReset" onClick={solo}>
          Make a solo card instead
        </button>
      )}
    </main>
  );
}
