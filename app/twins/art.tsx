import { type Habits, type Kind, kinds } from "../../lib/twins";

export const ink = "#171518";
const cream = "#fffdf2";

export function Star({
  x,
  y,
  size,
  color = "#ffdf39",
  angle = 0,
}: {
  x: number;
  y: number;
  size: number;
  color?: string;
  angle?: number;
}) {
  return (
    <path
      transform={`translate(${x} ${y}) rotate(${angle}) scale(${size / 42})`}
      fill={color}
      stroke={ink}
      strokeWidth="2.6"
      strokeLinejoin="round"
      d="M0-22Q3-4 20 0Q3 3 0 22Q-4 4-20 0Q-4-4 0-22Z"
    />
  );
}

export function Phones({ accent, color }: { accent: string; color: string }) {
  return (
    <>
      <path d="M-112 14C-133-155 120-161 113 14" fill="none" strokeWidth="24" />
      <path
        d="M-112 14C-133-155 120-161 113 14"
        fill="none"
        stroke={accent}
        strokeWidth="16"
      />
      <path
        d="M-92-60Q-60-107-2-106"
        fill="none"
        stroke={cream}
        strokeWidth="4"
      />
      {[-1, 1].map((side) => (
        <g key={side} transform={`scale(${side} 1) rotate(-9 113 21)`}>
          <rect x="99" y="-37" width="21" height="54" rx="6" fill={color} />
          <rect x="93" y="-14" width="39" height="81" rx="18" fill="#46414c" />
          <rect x="102" y="-13" width="33" height="76" rx="15" fill={accent} />
          <path d="M111 0v26" stroke={cream} strokeWidth="4" />
          <rect x="120" y="-4" width="24" height="56" rx="12" fill={color} />
          <path d="M128 6v17" stroke={cream} strokeWidth="3" />
        </g>
      ))}
    </>
  );
}

function Hat({ color, accent }: { color: string; accent: string }) {
  return (
    <g transform="translate(-10 -70) rotate(-9)">
      <path fill={accent} d="M-65 20C-62-62 68-56 79 13L70 30Q17 6-65 20Z" />
      <path d="M-11 9Q-15-30 6-37" fill="none" strokeWidth="2" />
      <ellipse cx="6" cy="-38" rx="9" ry="5" fill={color} />
      <path
        fill={color}
        d="M-68 12C-80 12-123 30-120 39C-115 52-75 44-38 39S45 19 70 30Q38 1-68 12Z"
      />
      <path
        d="M-101 34Q-43 14 25 18"
        fill="none"
        stroke={cream}
        strokeWidth="3"
      />
      <Star x={-36} y={-5} size={23} />
    </g>
  );
}

function ObjectInHand({ kind }: { kind: Kind }) {
  const { accent, color } = kinds[kind];
  if (kind === "sound")
    return (
      <g transform="translate(10 -2) rotate(20)">
        <circle r="64" fill={ink} stroke={cream} strokeWidth="3" />
        <path
          fill="#4d4856"
          stroke="none"
          d="M0 0L-56-17A59 59 0 0 1-31-50ZM0 0L31 50A59 59 0 0 1 56 17Z"
        />
        {[55, 48, 42, 36, 31].map((r) => (
          <circle
            key={r}
            r={r}
            stroke="#746c7a"
            opacity=".7"
            strokeWidth="1.1"
            fill="none"
          />
        ))}
        <circle r="25" fill="#ff9062" strokeWidth="2" />
        <circle r="6" fill={cream} strokeWidth="2" />
        <path d="M-13-9Q0-20 13-9M-6 13H6" fill="none" strokeWidth="2.5" />
      </g>
    );
  if (kind === "screen")
    return (
      <g transform="rotate(-14)">
        <path fill="#f64f52" d="M-42-27H53L38 66H-24Z" />
        <path
          stroke={cream}
          strokeWidth="14"
          d="M-20-21L-10 62M13-18V60M40-25L28 62"
        />
        <path
          fill="#ffebbd"
          d="M-40-20q-16-22 4-28Q-39-70-17-64Q-2-89 11-66Q37-77 36-54Q64-49 51-26L18-14Z"
        />
        <path
          fill="none"
          strokeWidth="2.5"
          d="M-23-42q2-11 12-7M9-43q6-16 15-6"
        />
        <rect x="-44" y="-30" width="100" height="16" rx="6" fill={cream} />
      </g>
    );
  if (kind === "play")
    return (
      <g transform="rotate(11) translate(-12 0)">
        <path
          fill={accent}
          d="M-43-34Q-66-31-66 26Q-67 65-39 45L-22 24H25L43 43Q72 63 68 21Q64-34 43-34Z"
        />
        <path d="M-32-16v29M-47-2h29" strokeWidth="10" />
        <circle cx="28" cy="3" r="7" fill={cream} />
        <circle cx="45" cy="-11" r="7" fill="#ffdf34" />
        <path d="M-5 11h11" strokeWidth="3" />
      </g>
    );
  if (kind === "build")
    return (
      <g transform="rotate(9) translate(-14 4)">
        <rect x="-72" y="-45" width="144" height="98" rx="10" fill={accent} />
        <path d="M-77 53H77V66H-77Z" fill={cream} />
        <path
          d="M-21-6l-12 11 12 11M21-6 33 5 21 16M5-13-5 20"
          strokeWidth="6"
          fill="none"
        />
      </g>
    );
  if (kind === "roam")
    return (
      <g transform="rotate(9)">
        <path d="M-52-20h21l4-16h46l6 16h31v73H-52Z" fill={accent} />
        <circle cy="16" r="27" fill={cream} />
        <circle cy="16" r="18" fill={ink} />
        <circle cx="-6" cy="9" r="6" fill={cream} stroke="none" />
        <path d="M34-6h9" strokeWidth="6" />
      </g>
    );
  if (kind === "art")
    return (
      <g transform="rotate(18)">
        <path d="M-48-49h95V70H-48Z" fill={cream} />
        <path d="M-52-40h98V70H-52Z" fill={accent} />
        <path d="M-36-40V68" />
        <Star x={5} y={2} size={40} color={cream} />
        <path d="M-12 42H23" />
      </g>
    );
  return (
    <path
      fill={accent}
      d="M0-38C-42-88-91-20-40 21L0 59L49 12C84-33 34-80 0-38Z"
    />
  );
}

// A common silhouette keeps Peek recognizable on both halves of a match.
export function Mascot({ kind, habits }: { kind: Kind; habits?: Habits }) {
  const { accent, color } = kinds[kind];
  const headset = habits
    ? habits[0] === 1
    : kind === "sound" || kind === "play";
  const glasses = habits
    ? habits[1] === 0
    : kind === "screen" || kind === "build";
  return (
    <g
      stroke={ink}
      strokeWidth="4.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill={ink}
    >
      <path d="M-122 135C-104 83-125 14-89-45C-52-108 63-96 94-40C132 24 92 76 131 135Z" />
      {headset ? (
        <Phones color={color} accent={accent} />
      ) : (
        <Hat color={color} accent={accent} />
      )}
      {glasses ? (
        <g transform="translate(-11 -3)">
          <path d="M-80 3H-10M-10 3H73" stroke={cream} strokeWidth="8" />
          {[-1, 1].map((s) => (
            <g key={s} transform={`translate(${s * 40} 10)`}>
              <rect
                x="-33"
                y="-22"
                width="66"
                height="47"
                rx={kind === "screen" ? 22 : 7}
                fill={kind === "screen" ? "#34313a" : accent}
                stroke={cream}
                strokeWidth="5"
              />
              <path
                d="M-23 6l15-14M-8 10 9-6"
                fill="none"
                stroke={cream}
                strokeWidth="4"
              />
            </g>
          ))}
        </g>
      ) : (
        <g transform="translate(-12 0)">
          {[-1, 1].map((s) => (
            <g key={s} transform={`translate(${s * 40} 7) rotate(${s * -9})`}>
              <ellipse rx="31" ry="19" fill={cream} stroke="none" />
              <ellipse cx="-7" cy="1" rx="9" ry="12" stroke="none" />
              <circle cx="-10" cy="-4" r="3" stroke="none" fill={cream} />
            </g>
          ))}
        </g>
      )}
      <path
        d="M-49 42Q-20 59 8 39Q1 70-23 67Q-40 66-49 42"
        fill="#ff959e"
        stroke={cream}
        strokeWidth="4"
      />
      <path
        d="M-84 36l-4 7m15-8-4 7M44 31l-4 7m15-9-4 7"
        stroke="#ff9b9f"
        strokeWidth="4"
      />
      <g transform="translate(-128 84) rotate(-19)">
        <path d="M4 23Q7 50 50 65" strokeWidth="30" fill="none" />
        <path
          fill={cream}
          d="M-22 28Q-59-2-34-17L-48-52C-56-78-34-82-25-62L-8-28-1-73C4-96 25-90 24-67L20-23C40-19 38-7 32 3Q38 20 15 33Z"
        />
        <path
          d="M-29-18Q-19-28-5-12Q8-3-1 5Q-7 10-20 0M-7-15Q2-24 19-21M28 0Q20-5 10 3Q1 10 10 16"
          fill="none"
          strokeWidth="3.4"
        />
        <rect x="-27" y="24" width="54" height="17" rx="8" fill={cream} />
      </g>
      <g transform="translate(76 85) rotate(-9)">
        <ObjectInHand kind={kind} />
        <path
          fill={cream}
          d="M41 63Q22 55 24 38Q6 5 27 5Q35-14 48-6Q57-21 68-8Q92 0 81 33Q76 47 61 58Z"
        />
        <path
          d="M27 5l8 14M48-6l7 15M68-8l4 11"
          fill="none"
          strokeWidth="3.4"
        />
      </g>
    </g>
  );
}

export function SparkSticker() {
  return (
    <svg viewBox="0 0 110 110" fill="none" aria-hidden="true">
      <path
        fill="#ffdc35"
        stroke={ink}
        strokeWidth="3"
        strokeLinejoin="round"
        d="M51 9Q56-1 61 10L72 34 99 38Q112 39 103 49L83 68 87 94Q88 106 78 101L55 89 30 101Q20 106 22 95L26 68 6 49Q-3 39 10 37L37 34Z"
      />
      <g transform="rotate(-7 55 55)" fill={ink}>
        <ellipse cx="45" cy="51" rx="3.6" ry="7.6" />
        <ellipse cx="66" cy="51" rx="3.6" ry="7.6" />
        <path
          d="M37 63Q52 85 73 63"
          stroke={ink}
          strokeWidth="3.7"
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </svg>
  );
}
