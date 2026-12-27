import { useRef } from "react";
import type { Theme } from "../lib/model";
import { useEyes } from "./use-eyes";

type Look = Theme["character"];

// One physical pair, pinned to the wall. On the landing page it releases
// before the face crosses and reappears mirrored on the opposite edge.
function Hands() {
  return (
    <g
      className="wallGrip"
      stroke="#161419"
      strokeWidth="4"
      fill="var(--mascot-detail)"
    >
      {[38, 151].map((y, i) => (
        <g
          key={y}
          transform={"translate(-5 " + y + ") rotate(" + (i ? -9 : 9) + ")"}
        >
          <rect width="33" height="14" rx="7" />
          <rect y="12" width="37" height="14" rx="7" />
          <rect y="24" width="32" height="14" rx="7" />
        </g>
      ))}
    </g>
  );
}

export function Peeker({
  look,
  reverse = false,
  docked = false,
}: {
  look: Look;
  reverse?: boolean;
  docked?: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);
  useEyes(ref);
  if (look === "Off") return null;
  return (
    <svg
      ref={ref}
      width="320"
      height="220"
      viewBox={docked ? "0 0 240 220" : "0 0 320 220"}
      className="wallSprite"
      preserveAspectRatio={docked ? "xMinYMid meet" : "xMidYMid meet"}
      data-docked={docked}
      data-reverse={reverse}
      aria-hidden="true"
      fill="#161419"
      stroke="none"
    >
      <g className="travelFace">
        <g className="leanFace">
          <path d="M42 126C40 65 90 26 164 29C228 31 278 73 278 129C278 188 229 207 155 207C80 207 43 185 42 126Z" />
          {look === "Cat" && (
            <path d="M56 91 67 11Q69 4 75 10L133 49H195L245 10Q251 4 253 13L265 91Z" />
          )}
          {look === "Phones" && (
            <g stroke="#161419" strokeWidth="4">
              <path
                fill="none"
                strokeWidth="19"
                d="M44 119C21-20 305-27 276 122"
              />
              <path
                fill="none"
                strokeWidth="11"
                stroke="#bc9af9"
                d="M44 119C21-20 305-27 276 122"
              />
              {[46, 275].map((x) => (
                <g key={x} transform={"translate(" + x + " 121)"}>
                  <ellipse rx="20" ry="33" fill="#c398ff" />
                  <path d="M-8 0H8M0-9V9" stroke="#fffaee" strokeWidth="5" />
                </g>
              ))}
            </g>
          )}
          {[109, 211].map((x) => (
            <g key={x} transform={"translate(" + x + " 102) rotate(-7)"}>
              <ellipse rx="33" ry="15.5" fill="var(--mascot-detail)" />
              <circle className="followEye" r="8.4" />
            </g>
          ))}
          {look === "Cat" ? (
            <g strokeWidth="4.5" fill="none" strokeLinecap="round">
              <path
                stroke="var(--mascot-detail)"
                d="M130 132Q148 153 160 130Q176 152 194 131M153 126H167L160 132Z"
              />
              <path
                stroke="#161419"
                d="M56 118 24 104M54 131 19 134M268 119 302 105M269 132 302 134"
              />
            </g>
          ) : (
            <path
              d="M112 130C151 145 195 132 210 124Q218 122 212 129C190 151 139 154 110 134Q105 129 112 130Z"
              fill="var(--mascot-detail)"
            />
          )}
        </g>
      </g>
      <Hands />
    </svg>
  );
}
