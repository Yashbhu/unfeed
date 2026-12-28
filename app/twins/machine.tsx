import { useEffect, useRef } from "react";
import { Phones, Star, ink } from "./art";
import { family, kinds } from "../../lib/twins";
import { TopicIcon } from "./topics";

function Peek({ count }: { count: number }) {
  return (
    <g transform="translate(253 183) scale(1.24)">
      <g className="ttPeek" fill={ink} strokeWidth="4">
        <path d="M-109 98C-110 14-107-85-7-85S104-8 109 98Z" />
        <Phones accent="#c2a0ff" color="#9375dc" />
        <g className="ttFace" transform="rotate(-6)">
          {[-1, 1].map((side) => (
            <g key={side} transform={`translate(${side * 41} -4)`}>
              <g className="ttLid">
                <ellipse fill="#fff6b2" rx="28" ry="16" stroke="none" />
                <ellipse
                  className="ttPupil"
                  cx={[-10, -8, 0, 9][count]}
                  cy={count ? 5 : 2}
                  rx="8"
                  ry="9"
                  stroke="none"
                />
              </g>
            </g>
          ))}
          {count === 3 ? (
            <>
              <path
                d="M-38 21Q0 42 38 21Q5 81-38 21"
                fill="#fff9e7"
                stroke="#fff9e7"
                strokeWidth="2"
              />
              <path
                d="M-16 43Q4 33 18 43Q4 53-16 43"
                stroke="none"
                fill="#ff8cab"
              />
            </>
          ) : (
            <path
              d="M-34 24Q-7 43 33 24"
              stroke="#fff6b2"
              fill="none"
              strokeWidth="4"
            />
          )}
          {count > 0 &&
            [-1, 1].map((side) => (
              <path
                key={side}
                d={`M${side * 56} 17 l-3 5m11-5-3 5`}
                stroke="#ff9db6"
                strokeWidth="3"
              />
            ))}
        </g>
      </g>
    </g>
  );
}

function Grip({ side }: { side: number }) {
  return (
    <g
      transform={`translate(${side === 1 ? 95 : 411} 252) scale(${side} 1) rotate(9)`}
    >
      <path
        d="M-44 15Q-50-7-36-16Q-37-30-21-29Q-12-44 3-35Q18-38 24-25Q48-17 34 3L9 21Z"
        fill={ink}
      />
      <path
        fill="#fffbea"
        d="M-38 0C-35-18-26-21-18-20C-13-36 3-34 8-24C22-27 30-18 27-9C41 0 28 28 15 21Q8 33-6 24Q-17 32-27 18Q-42 17-38 0Z"
      />
      <path
        d="M-27 18Q-32 7-26-5M-6 24Q-12 14-5-4M15 21Q10 9 17-1"
        fill="none"
        strokeWidth="3.4"
      />
    </g>
  );
}

const reelIcons = ["Music", "Travel", "Gaming", "Art", "Food", "Movies"];
function Window({ tag, x, reel }: { tag?: string; x: number; reel?: number }) {
  return (
    <g transform={`translate(${x} 296)`}>
      <rect x="0" y="3" width="102" height="95" rx="16" fill="#7b6654" />
      <rect
        width="102"
        height="94"
        rx="16"
        fill={tag ? kinds[family(tag)].color : "#fffbea"}
      />
      <path
        d="M4 34V16Q4 4 18 4H84Q98 4 98 16V34Q89 22 51 22Q13 22 4 34Z"
        fill="#634326"
        opacity=".12"
        stroke="none"
      />
      {tag ? (
        <g className="ttLanded" key={tag}>
          <svg x="19" y="15" width="64" height="64" viewBox="0 0 40 40">
            <TopicIcon tag={tag} />
          </svg>
        </g>
      ) : (
        <>
          {reel !== undefined && (
            <svg
              x="5"
              y="5"
              width="92"
              height="84"
              className="ttReel"
              viewBox="0 0 92 84"
            >
              <g style={{ animationDelay: reel * 90 + 130 + "ms" }}>
                {reelIcons.map((_, i) => (
                  <svg
                    key={i}
                    x="15"
                    y={10 + i * 84}
                    viewBox="0 0 40 40"
                    width="62"
                    height="62"
                    className="ttReelIcon"
                  >
                    <TopicIcon
                      tag={reelIcons[(i + 2 * reel) % reelIcons.length]}
                    />
                  </svg>
                ))}
              </g>
            </svg>
          )}
          <path
            className={reel !== undefined ? "ttStop" : undefined}
            style={
              reel !== undefined
                ? { animationDelay: reel * 90 + 890 + "ms" }
                : undefined
            }
            stroke="none"
            fill="#c9bd9e"
            d="M29 36C28 11 76 9 73 36Q73 45 61 52Q56 55 56 60H43Q41 50 51 44Q62 36 56 32Q48 25 43 38ZM43 67H57V80H43Z"
          />
        </>
      )}
    </g>
  );
}

// The machine only knows about the current player's picks. Never pass the
// challenger or a predicted persona to the selection artwork.
export function PickMachine({
  picks,
  spinning = false,
}: {
  picks: string[];
  spinning?: boolean;
}) {
  const machine = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (spinning || !machine.current) return;
    const pupils = Array.from(
      machine.current.querySelectorAll<SVGEllipseElement>(".ttPupil"),
    );
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    function reset() {
      cancelAnimationFrame(frame);
      for (const pupil of pupils) {
        pupil.style.removeProperty("cx");
        pupil.style.removeProperty("cy");
      }
    }
    function track(event: PointerEvent) {
      if (motion.matches || event.pointerType !== "mouse") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        for (const pupil of pupils) {
          const matrix = pupil.parentElement?.closest("g")?.getScreenCTM();
          if (!matrix || !matrix.a) continue;
          const point = new DOMPoint(
            event.clientX,
            event.clientY,
          ).matrixTransform(matrix.inverse());
          const distance = Math.max(70, Math.hypot(point.x, point.y));
          pupil.style.setProperty("cx", (point.x / distance) * 15 + "px");
          pupil.style.setProperty("cy", (point.y / distance) * 5 + "px");
        }
      });
    }
    document.addEventListener("pointermove", track, { passive: true });
    document.documentElement.addEventListener("pointerleave", reset);
    motion.addEventListener("change", reset);
    return () => {
      reset();
      document.removeEventListener("pointermove", track);
      document.documentElement.removeEventListener("pointerleave", reset);
      motion.removeEventListener("change", reset);
    };
  }, [spinning]);
  const count = picks.length;
  return (
    <svg
      ref={machine}
      className="ttMachine"
      viewBox="0 0 510 500"
      fill="none"
      aria-hidden="true"
      focusable="false"
      stroke={ink}
      strokeWidth="4.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      data-picks={count}
    >
      <ellipse
        cx="251"
        cy="466"
        rx="197"
        ry="16"
        fill={ink}
        opacity=".12"
        stroke="none"
      />
      <g className="ttOrbit">
        <Star x={68} y={152} size={47} />
        <Star x={453} y={193} size={35} color="#ff83be" />
        <Star x={394} y={53} size={24} color="#ff8bba" />
        <path
          stroke="var(--tt-ink)"
          d="M130 70l-24-27m40 16-7-26M117 85 88 76"
        />
        <g transform="rotate(12 436 102)">
          <path d="M411 108V75l51-12v34" strokeWidth="7" />
          <path d="m413 83 47-11" strokeWidth="6" />
          <ellipse
            cx="401"
            cy="108"
            rx="13"
            ry="9"
            fill="#c9a7ff"
            transform="rotate(-20 401 108)"
          />
          <ellipse
            cx="452"
            cy="97"
            rx="13"
            ry="9"
            fill="#c9a7ff"
            transform="rotate(-20 452 97)"
          />
        </g>
      </g>
      <path
        d="M382 189C477 163 471 295 408 272C379 262 484 192 478 347L451 414"
        strokeWidth="14"
      />
      <path
        d="M382 189C477 163 471 295 408 272C379 262 484 192 478 347L451 414"
        stroke="#ff83b0"
        strokeWidth="6"
      />
      <g transform="rotate(-4 253 300)">
        <Peek count={count} />
        <path
          fill="#e9a341"
          d="M54 269Q54 244 83 244H421Q456 244 456 277L465 412Q467 457 428 457H83Q44 457 44 419Z"
        />
        <rect x="72" y="450" width="64" height="13" rx="6" fill={ink} />
        <rect x="369" y="450" width="64" height="13" rx="6" fill={ink} />
        <path
          fill="#ffdd47"
          d="M54 269Q54 238 87 238H420Q451 238 453 271L462 401Q464 434 432 434H76Q42 434 45 399Z"
        />
        <path
          stroke="#fff7b5"
          strokeWidth="6"
          d="M55 359 61 274Q61 246 88 246H415Q443 246 446 272"
        />
        <path
          d="M57 444Q65 451 82 451H425Q447 451 454 436"
          stroke={ink}
          opacity=".24"
        />
        <g strokeWidth="3.6">
          <rect x="69" y="284" width="369" height="120" rx="24" fill={ink} />
          {[0, 1, 2].map((i) => (
            <Window
              key={i}
              x={83 + i * 119}
              tag={picks[i]}
              reel={spinning ? i : undefined}
            />
          ))}
        </g>
        <rect x="166" y="254" width="173" height="14" rx="7" fill={ink} />
        <path d="M174 258h158" stroke="#69535d" strokeWidth="3" />
        {[0, 1, 2].map((i) => (
          <circle
            key={i}
            cx={92 + i * 17}
            cy="418"
            r="5"
            strokeWidth="2.8"
            fill={count > i ? "#9aff7a" : "#dd9a42"}
          />
        ))}
        <path
          d="M375 414l-5 9m16-9-5 9m16-9-5 9m16-9-5 9m16-9-5 9"
          strokeWidth="4"
        />
        <Grip side={1} />
        <Grip side={-1} />
      </g>
      <g transform="translate(47 318) rotate(-12)">
        <path fill="#ff91be" d="M-15-35 19-35 6-8 28-9-9 36-3 5-28 6Z" />
        <path d="M-11-28H5" stroke="#fff1ea" strokeWidth="4" />
      </g>
      <Star x={458} y={427} size={61} color="#c0a5ff" angle={6} />
    </svg>
  );
}
