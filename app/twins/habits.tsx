import { ArrowLeft, ArrowRight, SkipForward } from "lucide-react";
import { useEffect, useRef } from "react";
import { dilemmas, type Answer, type Taste } from "../../lib/twins";
import { Moment } from "./scene";

type Props = {
  friend?: Taste;
  answers: Answer[];
  change: (answers: Answer[]) => void;
  skip: () => void;
};
const poses = [
  ["stash", "send"],
  ["study", "space"],
] as const;
export function Instinct({ friend, answers, change, skip }: Props) {
  const step = answers.length;
  const dilemma = dilemmas[step];
  const heading = useRef<HTMLHeadingElement>(null);
  function choose(answer: Answer) {
    change([...answers, answer]);
  }
  useEffect(() => {
    if (step) heading.current?.focus({ preventScroll: true });
  }, [step]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.repeat ||
        e.defaultPrevented ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        document.querySelector(".ttLaunch, dialog[open]")
      )
        return;
      if (e.key === "1" || e.key === "2") {
        e.preventDefault();
        choose(e.key === "1" ? 0 : 1);
      }
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });
  return (
    <main className="smIntro">
      <div className="smProgress" aria-label={`Question ${step + 1} of 2`}>
        {friend
          ? (friend.name || "A friend") + " challenged you"
          : "Your scroll style"}
        <span>{step + 1} / 2</span>
      </div>
      <h1 ref={heading} tabIndex={-1} aria-live="polite">
        {dilemma.prompt[0]} <span>{dilemma.prompt[1]}</span>
      </h1>
      <p>
        {step
          ? "This sets the variety in your feed."
          : "Which one sounds like you?"}
      </p>
      <div className="smScenes" key={step}>
        {([0, 1] as const).map((i) => (
          <button
            type="button"
            key={i}
            className="smOption"
            data-pose={poses[step][i]}
            aria-keyshortcuts={String(i + 1)}
            onClick={() => choose(i)}
          >
            <span className="smPrint">
              <Moment pose={poses[step][i]} />
            </span>
            <span className="smCaption">
              <kbd aria-hidden="true">{i + 1}</kbd>
              {dilemma.options[i]}
              <ArrowRight />
            </span>
          </button>
        ))}
        <span className="smOr" aria-hidden="true">
          or
        </span>
      </div>
      <div className="smUnder">
        {step > 0 && (
          <button className="ttQuiet" onClick={() => change([])}>
            <ArrowLeft />
            Back
          </button>
        )}
        <button className="ttQuiet" onClick={skip}>
          Skip to posts <SkipForward />
        </button>
      </div>
    </main>
  );
}
