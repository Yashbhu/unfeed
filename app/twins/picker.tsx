import { useRef, useState } from "react";
import {
  Check,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Gamepad2,
  LayoutGrid,
} from "lucide-react";
import {
  clean,
  family,
  keyOf,
  kinds,
  suggestions,
  validTopic,
  topicDeck,
  nextTopics,
} from "../../lib/twins";
import { QuickPlay } from "./quick-play";
import { TopicIcon } from "./topics";

export function Picker({
  picks,
  setPicks,
  game,
  setGame,
  comparing,
  submit,
}: {
  picks: string[];
  setPicks: (tags: string[]) => void;
  game: boolean;
  setGame: (enabled: boolean) => void;
  comparing: boolean;
  submit: (topics: string[]) => void;
}) {
  const [text, setText] = useState("");
  const [hint, setHint] = useState("");
  const [keys, setKeys] = useState(() =>
    topicDeck(suggestions[0], suggestions[0], picks),
  );
  const reveal = useRef<HTMLButtonElement>(null);
  const selected = (tag: string) =>
    picks.findIndex((p) => keyOf(p) === keyOf(tag));
  const full = picks.length === 3;

  function add(input: string, typed = false) {
    const topic = clean(input);
    if (!validTopic(topic))
      return setHint("Use a short topic like chess, music or sci-fi.");
    if (selected(topic) >= 0) return setHint("That one’s already in.");
    if (full) return;
    const next = [...picks, topic];
    setPicks(next);
    if (typed) {
      setKeys(topicDeck(keys, keys, next));
      if (next.length === 3)
        requestAnimationFrame(() =>
          reveal.current?.focus({ preventScroll: true }),
        );
    }
    if (typed || next.length === 3) setText("");
    setHint("");
  }

  function toggle(tag: string) {
    if (selected(tag) >= 0) {
      setPicks(picks.filter((t) => keyOf(tag) !== keyOf(t)));
      setHint("");
    } else add(tag);
  }

  const revealButton = (
    <button
      type="button"
      className="ttMain ttRevealButton"
      ref={reveal}
      data-ready="true"
      onClick={() => submit(picks)}
    >
      <Sparkles /> {comparing ? "Reveal our match" : "Reveal my card"}
    </button>
  );
  return (
    <div className="ttPicker">
      <div className="ttWays" role="group" aria-label="How to play">
        <button type="button" aria-pressed={game} onClick={() => setGame(true)}>
          <Gamepad2 /> Quick play
        </button>
        <button
          type="button"
          aria-pressed={!game}
          onClick={() => setGame(false)}
        >
          <LayoutGrid /> Pick topics
        </button>
      </div>
      {game ? (
        <QuickPlay
          picks={picks}
          onPick={(next) => {
            setKeys(topicDeck(keys, keys, next));
            setPicks(next);
            setHint("");
          }}
          reveal={revealButton}
        />
      ) : (
        <>
          <div className="ttPickHead">
            <h2 id="ttPick" aria-live="polite" aria-atomic="true">
              {full ? "Your picks" : "Pick 3 interests"}
              <span>{picks.length} / 3</span>
            </h2>
            <button
              type="button"
              className="ttQuiet"
              onClick={() => {
                if (full) setPicks([]);
                else setKeys(nextTopics(keys, picks));
                setHint("");
              }}
            >
              {full ? (
                <>
                  <RotateCcw /> Clear picks
                </>
              ) : (
                <>
                  <Shuffle /> Shuffle
                </>
              )}
            </button>
          </div>
          <div className="ttTags" role="group" aria-labelledby="ttPick">
            {keys.map((tag, index) => {
              const picked = selected(tag) >= 0;
              return (
                <button
                  type="button"
                  key={keyOf(tag)}
                  aria-pressed={picked}
                  disabled={full && !picked}
                  data-long={tag.length > 12}
                  data-wide={tag.length > 9}
                  onClick={() => toggle(tag)}
                  style={
                    {
                      "--chip": kinds[family(tag)].color,
                      "--delay": (index % 4) * 32 + "ms",
                    } as React.CSSProperties
                  }
                >
                  <span className="ttGlyph">
                    <TopicIcon tag={tag} />
                  </span>
                  <span className="ttLabel">{tag}</span>
                  {picked && (
                    <span aria-hidden="true" className="ttTick">
                      <Check size={13} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {full ? (
            revealButton
          ) : (
            <form
              className="ttCustom"
              onSubmit={(e) => {
                e.preventDefault();
                add(text, true);
              }}
            >
              <input
                aria-label="Add your own interest"
                type="text"
                maxLength={24}
                value={text}
                autoComplete="off"
                placeholder="Add your own interest"
                onChange={(e) => {
                  setText(e.target.value);
                  setHint("");
                }}
              />
              <button
                type="submit"
                aria-label="Add interest"
                disabled={!text.trim()}
              >
                <Plus />
              </button>
            </form>
          )}
          {hint && (
            <p className="ttHint" role="alert">
              {hint}
            </p>
          )}
        </>
      )}
    </div>
  );
}
