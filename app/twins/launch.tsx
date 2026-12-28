import { useEffect, useRef, useState } from "react";
import { ChevronsRight } from "lucide-react";
import { parseInvite } from "../../lib/twins";
import { Star, ink } from "./art";
import { Buddy, HeartStamp } from "./scene";

function Opening() {
  return (
    <span className="smStage" aria-hidden="true">
      <svg viewBox="0 0 800 600" fill="none" className="smFilm">
        <g className="smImpact">
          {Array.from({ length: 22 }, (_, i) => (
            <path
              key={i}
              d={i % 3 === 0 ? "M0 -219L-28 -359H28Z" : "M0 -204L-12 -315H12Z"}
              fill="#fff9cc"
              transform={`translate(400 340) rotate(${(i * 360) / 22})`}
            />
          ))}
        </g>
        {[0, 1].map((i) => (
          <g
            key={i}
            transform={`translate(${i ? 552 : 248} 347) scale(${i ? -1 : 1} 1)`}
          >
            <g className="smArrive">
              <g transform="rotate(12) scale(1.18)">
                <Buddy pose={i ? "send" : "stash"} opening />
              </g>
            </g>
          </g>
        ))}
        <g className="smFireworks">
          <Star x={90} y={215} size={68} angle={10} color="#ff8cbf" />
          <Star x={687} y={442} size={76} color="#cba8ff" angle={7} />
          <Star x={70} y={421} size={36} color="#fffbee" />
          <Star x={703} y={168} size={49} color="#fffbee" angle={-7} />
          <path
            d="M53 289l19 7M48 316l17-3M742 299l-32 12M713 288l13-19M224 501l6-18M590 495l-13-17"
            fill="none"
            stroke={ink}
            strokeWidth={8}
            strokeLinecap="round"
          />
        </g>
        <g transform="translate(400 261) rotate(-7)">
          <g className="smHeart">
            <HeartStamp />
          </g>
        </g>
      </svg>
      <span className="smLogo" data-print="Scrollmates">
        Scrollmates
      </span>
      <span className="smHook">What’s your internet personality?</span>
    </span>
  );
}

export function Launch({ replay }: { replay: boolean }) {
  const [dismiss, skip] = useState(false);
  const intro = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = intro.current;
    if (!el || dismiss) return;
    const finish = () => skip(true);
    if (!replay && parseInvite(location.hash)?.length === 2) return finish();
    const animation = el
      .getAnimations?.()
      .find((a) => a instanceof CSSAnimation && a.animationName === "smExit");
    if (!animation) return finish();
    animation.finished.then(finish, finish);
    function key(e: KeyboardEvent) {
      if (["Escape", "Tab", "Enter", " "].includes(e.key)) {
        if (e.key !== "Tab") e.preventDefault();
        finish();
      }
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [dismiss, replay]);
  if (dismiss) return null;
  return (
    <button
      ref={intro}
      className="ttLaunch"
      type="button"
      aria-label="Skip intro"
      onClick={() => skip(true)}
    >
      <span className="smCurtain" aria-hidden="true" />
      <Opening />
      <span className="smBy">unfeed.</span>
      <span className="smSkip">
        Skip intro <ChevronsRight />
      </span>
    </button>
  );
}
