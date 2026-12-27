import type { Theme } from "../lib/model";
import { useRef } from "react";
import { useEyes } from "./use-eyes";

function Glint({
  x,
  y,
  size = 1,
  color = "#fffcef",
}: {
  x: number;
  y: number;
  size?: number;
  color?: string;
}) {
  return (
    <path
      transform={"translate(" + x + " " + y + ") scale(" + size + ")"}
      d="M0 -14 Q1 -2 11 0 Q2 1 0 14 Q-1 2 -11 0 Q-2 -1 0 -14Z"
      fill={color}
      stroke="#19161d"
      strokeWidth="2.3"
      strokeLinejoin="round"
    />
  );
}

// A raised faceplate. The faders reflect the number of selected platforms,
// topics and exclusions. The whole instrument opens the corresponding settings.
export function Deck({ counts }: { counts: number[] }) {
  return (
    <svg
      className="mixDeck"
      viewBox="0 0 290 185"
      fill="none"
      stroke="#19161d"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d="M72 96C18 90 13 53 48 50s17 33-3 16S59 10 118 37"
        strokeWidth="6"
      />
      <path
        d="M72 96C18 90 13 53 48 50s17 33-3 16S59 10 118 37"
        stroke="#fffcef"
        strokeWidth="1.4"
      />
      <path
        d="M40 117 165 57 269 106 144 176Z"
        fill="#19161d"
        stroke="none"
        opacity=".14"
      />
      <path
        d="M38 92 166 27 264 70V98Q264 102 259 105L149 165Q144 168 138 165L41 119Q38 117 38 113Z"
        fill="#fece4d"
      />
      <path d="m143 141 121-68v25q0 4-5 7l-110 60-6 2Z" fill="#e49a43" />
      <path
        d="M42 87 155 30Q161 27 168 30L260 69Q268 73 260 78L149 140Q144 143 137 140L42 94Q34 91 42 87Z"
        fill="#fffdf4"
      />
      <path d="M55 108 87 123m-32-10 32 15" strokeWidth="2" />
      {Array.from({ length: 7 }, (_, i) => (
        <path key={i} d={"M" + (201 + i * 7) + " " + (119 - i * 3.8) + "v9"} />
      ))}
      <path d="M59 89 101 68 115 74 73 95Z" fill="#19161d" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path
          key={i}
          d={"M" + (67 + i * 6) + " " + (88 - i * 3) + "l6 3"}
          stroke={i > 3 ? "#ff81b6" : "#a9e779"}
          strokeWidth="3"
        />
      ))}
      <path d="M86 101 112 88M92 104l26-13M98 107l26-13" strokeWidth="2" />
      {["#ff79aa", "#8cdeeb", "#b59af9"].map((color, i) => {
        const x = 114 + i * 21,
          y = 105 + i * 9;
        const range = Math.min(counts[i] || 0, 8);
        const t = [33, 14, 48][i] + range * 2;
        return (
          <g key={color}>
            <path d={"M" + x + " " + y + "l78-41"} strokeWidth="5" />
            {[0, 1, 2, 3, 4, 5, 6].map((j) => (
              <path
                key={j}
                d={"M" + (x - 7 + j * 13) + " " + (y - 4 - j * 6.85) + "l-4-2"}
                strokeWidth="1.7"
              />
            ))}
            <g
              className="deckSwitch"
              style={{
                transform:
                  "translate(" + (x + t) + "px," + (y - t * 0.526) + "px)",
              }}
            >
              <path d="M-16-11 16-6V0L7 5 -16-5Z" fill={color} />
              <path d="M-16-11 -7-16 16-6 7-1Z" fill={color} />
              <path d="M16-6V0L7 5V-1Z" fill="#19161d" />
              <path d="M-6-11 7-5" strokeWidth="1.5" />
            </g>
          </g>
        );
      })}
      {[0, 1, 2].map((i) => (
        <g
          key={i}
          transform={"translate(" + (127 + 21 * i) + " " + (60 - i * 10) + ")"}
        >
          <path d="M-9-11V0C-9 7 9 7 9 0V-11" fill="#19161d" />
          <ellipse
            cy="-11"
            rx="9"
            ry="5"
            fill={["#82dbed", "#ff86b3", "#ffe65a"][i]}
          />
          <path d="M0-11 6-14" strokeWidth="1.8" />
        </g>
      ))}
      <path d="M165 142v-3m8-1v-3m8-1v-3" strokeWidth="4" />
      <Glint x={233} y={30} size={1.1} />
      <Glint x={252} y={41} size={0.56} color="#ff86b3" />
      <Glint x={37} y={144} size={0.78} color="#ff86b3" />
    </svg>
  );
}

export function Rider({ look }: { look: Theme["character"] }) {
  const ref = useRef<SVGSVGElement>(null);
  useEyes(ref);
  return (
    <span className="riderLane" aria-hidden="true">
      <svg viewBox="0 0 300 224" fill="none" className="riderStage">
        <g stroke="#19161d" strokeLinejoin="round" strokeWidth="2.5">
          <path
            d="M17 173 205 135 283 166 97 211 17 185Z"
            fill="color-mix(in srgb, var(--mascot-detail) 75%, #19161d)"
          />
          <path
            d="M97 198 283 157V169L97 211Z"
            fill="color-mix(in srgb, var(--mascot-detail) 62%, #19161d)"
          />
          <path
            d="M17 173 202 132 283 157 97 198Z"
            fill="color-mix(in srgb, var(--mascot-detail) 60%, white)"
          />
          <path
            d="M44 181 231 141M72 190 258 150M65 162 144 188M111 152 189 178M156 142 237 167"
            strokeWidth="1.5"
            opacity=".52"
          />
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              d={"M" + (22 + i * 6) + " " + (175 + i * 1.88) + "l-4 9"}
              strokeWidth="1.4"
            />
          ))}
        </g>
        <Glint x={27} y={81} size={1.1} />
        <Glint x={50} y={62} size={0.6} color="#ff78ac" />
        <Glint x={276} y={84} size={0.8} />
      </svg>
      <span className="riderRun">
        <svg
          ref={ref}
          className="littleRider"
          viewBox="0 0 210 206"
          fill="#151318"
          stroke="#151318"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <ellipse
            cx="112"
            cy="187"
            rx="77"
            ry="7"
            stroke="none"
            opacity=".16"
          />
          {[64, 156].map((x) => (
            <g key={x} transform={"translate(" + x + " 177)"} strokeWidth="3.7">
              <circle r="10" fill="var(--mascot-detail)" />
              <circle r="2" />
            </g>
          ))}
          <path
            d="M18 152Q25 162 47 162H170Q185 162 193 153Q202 145 204 154Q205 175 169 175H48Q16 174 9 159Q4 148 18 152Z"
            fill="#ff7eb2"
            strokeWidth="4"
          />
          <g className="riderJelly">
            <path d="M68 129 58 155Q54 165 66 165H91Q106 164 95 153L87 143 128 139 141 160Q144 166 168 164Q179 160 166 152L150 125Z" />
            <g transform="rotate(-10 105 94)">
              {look === "Cat" && (
                <path d="M30 86 38 15Q39 6 48 14L84 42H126L166 13Q174 7 175 16L182 86Z" />
              )}
              <path d="M16 102C13 61 51 24 106 23C162 21 198 52 195 100C192 139 161 151 101 150C48 149 17 139 16 102Z" />
              {look === "Phones" && (
                <g strokeWidth="4">
                  <path
                    d="M15 88C8-9 187-22 195 91"
                    strokeWidth="15"
                    fill="none"
                  />
                  <path
                    d="M15 88C8-9 187-22 195 91"
                    stroke="#c9a1fd"
                    strokeWidth="8"
                    fill="none"
                  />
                  {[19, 192].map((x) => (
                    <g key={x} transform={"translate(" + x + " 94)"}>
                      <ellipse rx="14" ry="24" fill="#c59bf5" />
                      <path d="M-7 0H7M0 -7V7" stroke="var(--mascot-detail)" />
                    </g>
                  ))}
                </g>
              )}
              {[71, 149].map((x) => (
                <g key={x} transform={"translate(" + x + " 83)"}>
                  <ellipse
                    rx="23"
                    ry="12"
                    stroke="none"
                    fill="var(--mascot-detail)"
                  />
                  <circle className="followEye" r="6.4" />
                </g>
              ))}
              {look === "Cat" ? (
                <g strokeWidth="4" fill="none">
                  <path
                    d="M87 106Q97 121 109 105Q119 121 131 106"
                    stroke="var(--mascot-detail)"
                  />
                  <path d="M41 98 5 89M40 108 6 114M172 97 203 89M172 106 202 114" />
                </g>
              ) : (
                <path
                  fill="var(--mascot-detail)"
                  stroke="none"
                  d="M70 104Q103 120 143 104Q154 100 145 109C126 128 87 126 67 108Q61 101 70 104Z"
                />
              )}
            </g>
          </g>
        </svg>
      </span>
    </span>
  );
}
