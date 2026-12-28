import { useEffect, useRef, useState } from "react";
import { ChevronsRight } from "lucide-react";
import { parseInvite } from "../../lib/twins";
import { PickMachine } from "./machine";

// The short animation starts on first paint. It never gates loading the game.
export function Launch() {
  const [skipped, skip] = useState(false);
  const intro = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const node = intro.current;
    if (!node || skipped) return;
    const finish = () => skip(true);
    if (parseInvite(location.hash)?.length === 2) return finish();
    const animation = node.getAnimations?.()[0];
    if (!animation) return finish();
    // Also handles an animation that finished before React hydrated.
    animation.finished.then(finish, finish);
    const dismiss = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" ||
        event.key === "Tab" ||
        event.key === "Enter" ||
        event.key === " "
      ) {
        if (event.key !== "Tab") event.preventDefault();
        finish();
      }
    };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [skipped]);
  if (skipped) return null;
  return (
    <button
      ref={intro}
      type="button"
      className="ttLaunch"
      aria-label="Skip intro"
      onClick={() => skip(true)}
    >
      <span className="ttSplashArt">
        <span className="ttSplashBrand">unfeed.</span>
        <span className="ttSplashTitle">
          Internet <em>Twins</em>
        </span>
        <PickMachine picks={[]} spinning />
        <span className="ttSkip">
          Tap to skip <ChevronsRight />
        </span>
      </span>
    </button>
  );
}
