import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Pencil, Shuffle, X } from "lucide-react";
import { rounds, roundOptions } from "../../lib/twin-rounds";
import { TopicIcon } from "./topics";

type Props = {
  picks: string[];
  onPick: (next: string[]) => void;
  reveal: React.ReactNode;
};

export function QuickPlay({ picks, onPick, reveal }: Props) {
  const [edit, setEdit] = useState<number>();
  const [page, setPage] = useState(0);
  const round = edit ?? picks.length;
  const question = rounds[round];
  const options = question ? roundOptions(round, page, picks) : [];
  const root = useRef<HTMLDivElement>(null);

  function focusNext() {
    requestAnimationFrame(() =>
      root.current
        ?.querySelector<HTMLButtonElement>(".ttAnswer, .ttRevealButton")
        ?.focus({ preventScroll: true }),
    );
  }
  function choose(topic: string, keyboard: boolean) {
    const next = [...picks];
    next[round] = topic;
    onPick(next);
    setEdit(undefined);
    setPage(0);
    if (keyboard) focusNext();
  }
  function change(index: number, keyboard: boolean) {
    setEdit(edit === index ? undefined : index);
    setPage(0);
    if (keyboard) focusNext();
  }

  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.repeat ||
        document.querySelector("dialog[open], .ttLaunch") ||
        (e.target instanceof Element &&
          e.target.closest("input,textarea,select,[contenteditable]"))
      )
        return;
      if (e.key === "Escape" && edit !== undefined) change(edit, true);
      const option = options[Number(e.key) - 1];
      if (option) choose(option[0], true);
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  });

  return (
    <div className="ttGame" ref={root}>
      <div className="ttGameTop">
        <span className="ttProgress" aria-live="polite" aria-atomic="true">
          <span aria-hidden="true">
            {rounds.map((_, i) => (
              <i key={i} data-filled={!!picks[i]} data-current={i === round} />
            ))}
          </span>
          {question ? `Pick ${round + 1} of 3` : "3 of 3"}
        </span>
        {question && (
          <button
            className="ttQuiet"
            type="button"
            onClick={() => setPage((page + 1) % (question.choices.length / 4))}
          >
            <Shuffle /> More options
          </button>
        )}
      </div>
      <h2 id="ttQuestion" aria-live="polite">
        {question?.question ?? "Happy with your picks?"}
      </h2>
      {question && (
        <div className="ttAnswers" role="group" aria-labelledby="ttQuestion">
          {options.map(([topic, answer], i) => (
            <button
              key={topic}
              type="button"
              className="ttAnswer"
              aria-keyshortcuts={String(i + 1)}
              style={{ "--deal-delay": i * 38 + "ms" } as CSSProperties}
              onClick={(event) => choose(topic, event.detail === 0)}
            >
              <span className="ttArt">
                <TopicIcon tag={topic} />
              </span>
              <span>{answer}</span>
              <kbd aria-hidden="true">{i + 1}</kbd>
            </button>
          ))}
        </div>
      )}
      {picks.length > 0 && (
        <div
          className="ttReceipt"
          data-review={!question}
          role="group"
          aria-label="Change your picks"
        >
          {picks.map((pick, i) => (
            <button
              key={i}
              type="button"
              aria-label={(edit === i ? "Cancel changing " : "Change ") + pick}
              aria-pressed={edit === i}
              onClick={(e) => change(i, e.detail === 0)}
            >
              <span className="ttMini">
                <TopicIcon tag={pick} />
              </span>
              <span>{pick}</span>
              {edit === i ? <X /> : <Pencil />}
            </button>
          ))}
        </div>
      )}
      {!question && reveal}
    </div>
  );
}
