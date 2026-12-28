import { useId } from "react";
import { Star, Phones, ink } from "./art";

const cream = "#fffbee",
  gum = "#ff80b0",
  lilac = "#c3a0ff",
  lemon = "#ffdf42";

export function HeartStamp() {
  return (
    <g fill={gum} stroke={ink} strokeWidth="3" strokeLinejoin="round">
      <path d="M0 38H-8V30H-16V22H-24V14H-32V6H-40V-19H-32V-27H-10V-19H-3V-12H3V-19H10V-27H32V-19H40V6H32V14H24V22H16V30H8V38Z" />
      <path
        d="M-28-5V-15H-17M19-3V9M13 3H25"
        fill="none"
        stroke={cream}
        strokeWidth="5"
      />
    </g>
  );
}
function Bow() {
  return (
    <g transform="translate(65 -77) rotate(20)" fill={gum}>
      <path d="M0-4Q-62-68-63-11T-1 9Q58 52 60-7T0-4Z" />
      <path d="M-34-12-8 1-30 7M31-11 6 2 24 8" strokeWidth="3" fill="none" />
      <ellipse rx="14" ry="17" fill="#ffb2cf" />
      <path d="M-50-13Q-46-36-29-21M36-18L43-22" fill="none" stroke={cream} />
    </g>
  );
}

type Pose = "stash" | "send" | "study" | "space";
export function Buddy({
  pose,
  opening = false,
}: {
  pose: Pose;
  opening?: boolean;
}) {
  const ribbon = pose === "send" || pose === "space";
  return (
    <g
      fill={ink}
      stroke={ink}
      strokeWidth="5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M-111 54C-124 6-104-93-34-99Q39-112 84-63C109-37 106 9 120 48Q137 110 12 115C-43 118-102 108-111 54Z" />
      {ribbon ? (
        <g transform={opening ? "scale(-1 1)" : undefined}>
          <Bow />
        </g>
      ) : (
        <Phones accent={lilac} color="#9562e3" />
      )}
      <g className={opening ? "smLook" : undefined} transform="translate(0 -2)">
        {[-1, 1].map((side) => (
          <g
            key={side}
            transform={`translate(${side * 45} 0) rotate(${side * -11})`}
          >
            <g className="smBlink">
              <ellipse rx="36" ry="19" fill="#fff1a2" stroke="none" />
              <g
                className="smPupils"
                transform={`translate(${opening ? 9 : pose === "study" ? -10 : 5} ${opening ? -1 : 4})`}
                stroke="none"
              >
                <circle r="12" />
                <circle cx="3" cy="-4" r="3.2" fill={cream} />
              </g>
            </g>
            <path d="M-15 30l-6 7M-3 30l-6 7" stroke={gum} strokeWidth="4" />
          </g>
        ))}
      </g>
      {ribbon ? (
        <path
          d="M-26 35Q-2 49 23 33Q9 78-13 56Z"
          fill={gum}
          stroke={cream}
          strokeWidth="4"
        />
      ) : (
        <path
          d="M-26 36Q-6 63 29 31"
          stroke="#fff1a2"
          strokeWidth="5"
          fill="none"
        />
      )}
    </g>
  );
}

function Hand({ x, y, a = 0 }: { x: number; y: number; a?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${a})`} fill={cream}>
      <path d="M-23 2Q-24-11-15-12Q-9-24 0-18Q15-21 16-10Q31-7 21 10C16 21-22 23-23 2Z" />
      <path d="M-14-11l1 10M0-17v13M15-10l-1 9" fill="none" strokeWidth="2.7" />
    </g>
  );
}
function Window({
  x,
  y,
  angle,
  mark,
}: {
  x: number;
  y: number;
  angle: number;
  mark: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <rect width="120" height="94" rx="9" fill={cream} />
      <path d="M0 22V8Q0 0 9 0H111Q120 0 120 8V22Z" fill={mark ? gum : lemon} />
      <path d="M11 11h1m10 0h1m10 0h1m57 0h17" strokeWidth="5" />
      {mark ? (
        <path d="M44 34h33v45L60 68 44 79Z" fill={gum} />
      ) : (
        <>
          <circle cx="28" cy="47" r="12" fill={lilac} />
          <path d="M50 43h49M50 54h29M17 71h85" strokeWidth="5" />
        </>
      )}
    </g>
  );
}
function Laptop() {
  return (
    <g transform="translate(207 207) rotate(-4)">
      <path
        d="M-114 54-98-43Q-97-55-82-55H107Q120-54 116-41L99 54"
        fill="#a27cdf"
      />
      <path
        d="M-108 54-91-43Q-89-55-78-55H112Q126-53 122-41L106 54"
        fill={lilac}
      />
      <path
        d="M-85-30l1-7q1-10 15-10h68"
        fill="none"
        stroke={cream}
        strokeWidth="5"
      />
      <g transform="translate(13 -5) rotate(-7) scale(.63)">
        <HeartStamp />
      </g>
      <Star x={-55} y={9} size={34} color={cream} />
      <circle cx="79" cy="-27" r="16" fill={lemon} />
      <path d="M73-33v3m10-3v3m-12 6q7 7 14 0" fill="none" strokeWidth="2.5" />
    </g>
  );
}
function Chat() {
  return (
    <>
      <g className="smChatter">
        <path
          d="M50 36h96q22 0 22 21v23q0 21-25 21H94l-26 18 5-18H50q-21 0-21-22V57Q29 36 50 36Z"
          fill={cream}
        />
        {[68, 98, 128].map((cx) => (
          <circle key={cx} cx={cx} cy={69} r={7} fill={ink} />
        ))}
      </g>
      <g transform="translate(329 42) rotate(8)">
        <rect width="60" height="46" rx="23" fill="#f54f64" />
        <text
          x="30"
          y="32"
          textAnchor="middle"
          stroke="none"
          fill="white"
          fontSize="24"
          fontWeight="900"
        >
          99+
        </text>
      </g>
      <g transform="translate(134 187) rotate(-19)">
        <rect x="-38" y="-65" width="78" height="130" rx="15" fill={lilac} />
        <rect x="-32" y="-65" width="78" height="130" rx="15" fill="#9f7cf2" />
        <rect x="-24" y="-56" width="36" height="35" rx="9" fill={lilac} />
        <circle cx="-13" cy="-45" r="6" fill={ink} />
        <circle cx="1" cy="-31" r="6" fill={ink} />
        <Star x={4} y={15} size={42} color={lemon} />
        <Hand x={-24} y={33} a={71} />
      </g>
    </>
  );
}
function Lens() {
  return (
    <g transform="translate(168 112) rotate(34)">
      <rect x="-12" y="52" width="24" height="105" rx="10" fill={gum} />
      <rect x="-15" y="65" width="30" height="14" rx="6" fill={lemon} />
      <circle r="66" fill={lemon} />
      <circle r="58" fill="#353146" />
      <ellipse rx="51" ry="30" transform="rotate(-27)" fill="#fff1a2" />
      <circle cx="-8" cy="6" r="21" fill={ink} />
      <circle cx="-13" cy="0" r="5" fill="white" stroke="none" />
      <path
        d="M-45-19Q-35-43-14-44"
        fill="none"
        stroke="white"
        strokeWidth="6"
      />
      <Hand x={-5} y={104} a={66} />
    </g>
  );
}
function Saucer() {
  return (
    <g transform="translate(212 203) rotate(-8)">
      <ellipse cy="26" rx="152" ry="47" fill="#835ed3" />
      <ellipse rx="164" ry="43" fill={lilac} />
      <ellipse cy="-13" rx="126" ry="27" fill={ink} />
      <path
        d="M-110-21Q-107-156 0-158Q106-155 111-19"
        strokeWidth="5"
        stroke={cream}
        strokeDasharray="73 5 8 20"
        fill="none"
      />
      {[-120, -80, -40, 0, 40, 80, 120].map((x) => (
        <ellipse
          key={x}
          cx={x}
          cy={32 - (x * x) / 820}
          rx="9"
          ry="7"
          fill={x % 80 === 0 ? gum : lemon}
          strokeWidth={2.5}
        />
      ))}
      <Hand x={-80} y={5} />
      <Hand x={62} y={11} />
    </g>
  );
}
export function Moment({ pose }: { pose: Pose }) {
  const id = useId().replace(/[^\w]/g, "");
  const space = pose === "space";
  const [x, y, a] = {
    stash: [208, 127, -9],
    send: [245, 144, 12],
    study: [213, 112, 5],
    space: [210, 117, -7],
  }[pose];
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 420 246"
      className="smMoment"
      fill="none"
      stroke={ink}
      strokeLinejoin="round"
      strokeLinecap="round"
      strokeWidth="4"
    >
      <defs>
        <pattern id={id} patternUnits="userSpaceOnUse" width="6" height="6">
          <circle
            cx="2"
            cy="2"
            r="1.15"
            stroke="none"
            fill={ink}
            opacity=".24"
          />
        </pattern>
      </defs>
      <circle
        r={space ? 185 : 154}
        cx="210"
        cy="149"
        fill={space ? "#625293" : "#fff6f055"}
        stroke="none"
      />
      <circle r="151" cx="210" cy="149" fill={`url(#${id})`} stroke="none" />
      {pose === "stash" && (
        <>
          <Window x={247} y={30} angle={8} mark={false} />
          <Window x={28} y={68} angle={-14} mark />
        </>
      )}
      {pose === "study" && (
        <>
          <Window x={265} y={91} angle={20} mark={false} />
          <Window x={43} y={36} angle={-7} mark={false} />
        </>
      )}
      {space && (
        <>
          <ellipse cx="66" cy="76" rx="28" ry="28" fill={gum} />
          <ellipse
            cx="66"
            cy="76"
            rx="49"
            ry="10"
            transform="rotate(-30 66 76)"
            stroke={cream}
          />
          <Star x={324} y={34} color={cream} size={25} />
        </>
      )}
      <Star x={380} y={125} color={lemon} size={38} angle={10} />
      <Star x={63} y={155} color={cream} size={27} angle={-12} />
      <g className="smActor">
        <g
          transform={`translate(${x} ${y}) rotate(${a}) scale(${space ? 0.73 : 0.85})`}
        >
          <Buddy pose={pose} />
        </g>
        {pose === "stash" && (
          <>
            <Laptop />
            <Hand x={98} y={203} a={74} />
          </>
        )}
        {pose === "send" && <Chat />}
        {pose === "study" && <Lens />}
        {space && <Saucer />}
      </g>
      {pose === "send" && (
        <g transform="translate(53 180) rotate(-18) scale(.42)">
          <HeartStamp />
        </g>
      )}
    </svg>
  );
}
