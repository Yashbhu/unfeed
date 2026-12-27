import type { StickerName } from "../lib/stickers";
const pink = "#ff5898",
  yellow = "#ffea62",
  purple = "#ba97ff",
  lime = "#d5fa57",
  ink = "#181618";
const eyes = (
  <g fill={ink}>
    <ellipse cx="43" cy="44" rx="3" ry="8" />
    <ellipse cx="67" cy="44" rx="3" ry="8" />
    <path
      d="M34 59Q55 86 76 59"
      strokeWidth="4"
      strokeLinecap="round"
      fill="none"
    />
  </g>
);
function drawing(kind: StickerName) {
  switch (kind) {
    case "Cherries":
      return (
        <>
          <path
            fill="none"
            strokeWidth="5"
            d="M27 64 Q63 39 56 10 Q80 19 78 62"
          />
          <path fill={lime} d="M58 16Q29-2 12 23Q34 35 58 16Z" />
          <circle fill="#ff4073" cx="29" cy="69" r="22" />
          <circle fill="#ed235a" cx="77" cy="68" r="22" />
          <path
            d="M15 66q1-8 10-10M64 64q2-7 9-8"
            fill="none"
            stroke="white"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </>
      );
    case "Headphones":
      return (
        <g transform="rotate(-8 55 50)">
          <ellipse cx="55" cy="57" rx="39" ry="32" />
          <path
            d="M10 56C6-6 105-5 100 54"
            fill="none"
            stroke={ink}
            strokeWidth="11"
          />
          <path
            d="M10 56C6-6 105-5 100 54"
            fill="none"
            stroke={purple}
            strokeWidth="7"
          />
          {[16, 94].map((x) => (
            <g key={x}>
              <rect
                x={x - 11}
                y="40"
                rx="10"
                height="35"
                width="22"
                fill={purple}
              />
              <path stroke="white" strokeWidth="3" d={`M${x} 51v13m-6-6h12`} />
            </g>
          ))}
          {[40, 71].map((x) => (
            <g key={x}>
              <ellipse
                cx={x}
                cy="51"
                rx="10"
                ry="6"
                fill="var(--mascot-detail)"
              />
              <circle cx={x + 3} cy="50" r="2" />
            </g>
          ))}
          <path
            d="M45 66 Q57 73 71 62"
            stroke="var(--mascot-detail)"
            fill="none"
          />
        </g>
      );
    case "Cat nap":
      return (
        <>
          <path d="M7 81Q7 34 45 43 Q77 9 98 56 Q115 88 74 85Z" />
          <path d="M10 60L12 17L31 37L53 36L69 15L74 60Q42 96 10 60Z" />
          <path
            stroke="var(--mascot-detail)"
            fill="none"
            strokeLinecap="round"
            d="M19 50q6 7 13 0 M48 50q6 7 13 0 M34 61q4 4 7-1q3 5 7 1"
          />
          <text
            x="73"
            y="28"
            fontSize="27"
            fontStyle="italic"
            fontWeight="900"
            fill={purple}
            strokeWidth="1.5"
          >
            z
          </text>
          <path
            stroke={purple}
            fill="none"
            strokeWidth="5"
            d="M15 74Q44 82 66 73"
          />
        </>
      );
    case "Mixtape":
      return (
        <g transform="rotate(7 55 50)">
          <rect x="6" y="17" width="98" height="67" rx="6" fill={purple} />
          <rect x="13" y="24" width="84" height="42" rx="4" fill="#fff9d9" />
          <path d="M15 43H96" stroke={pink} strokeWidth="9" />
          <rect x="25" y="40" width="60" height="19" rx="9" />
          {[36, 74].map((x) => (
            <circle
              key={x}
              cx={x}
              cy="49"
              r="7"
              fill="white"
              strokeDasharray="3 2"
            />
          ))}
          <path d="M26 84L32 72H78L84 84Z" fill={pink} />
          <text
            x="20"
            y="35"
            stroke="none"
            fontSize="11"
            fontFamily="Lilita, sans-serif"
          >
            SIDE A
          </text>
        </g>
      );
    case "Disco":
      return (
        <>
          <circle cx="53" cy="51" r="43" fill="#cdb9f6" />
          {["#fafaff", "#a4faff", "#fff8a8", "#ffbce9", "#fbebff"].map(
            (c, i) => (
              <path
                key={c}
                stroke={c}
                strokeWidth="14"
                d="M53 51L29 24"
                transform={`rotate(${i * 72} 53 51)`}
              />
            ),
          )}
          <circle
            cx="53"
            cy="51"
            r="31"
            fill="none"
            stroke="#fff"
            strokeWidth="1"
          />
          <circle cx="53" cy="51" r="14" fill="#f5edff" />
          <circle cx="53" cy="51" r="6" fill="#fff" />
          <path
            d="M85 3L88 18L104 22L88 26L85 41L81 26L65 22L81 18Z"
            fill="white"
          />
        </>
      );
    case "Soda":
      return (
        <>
          <path d="M60 33L79 7H94" strokeWidth="8" fill="none" />
          <path d="M60 33L79 7H94" strokeWidth="4" stroke={pink} fill="none" />
          <path d="M19 30H87L77 92H29Z" fill={pink} />
          <rect x="15" y="24" width="76" height="10" rx="3" fill="#fff8e3" />
          <path fill={yellow} d="M20 68L63 40L54 56L85 47L40 82L47 63Z" />
        </>
      );
    case "Flower":
      return (
        <>
          {Array.from({ length: 8 }, (_, i) => (
            <ellipse
              key={i}
              cx="55"
              cy="24"
              rx="14"
              ry="20"
              transform={`rotate(${45 * i} 55 50)`}
              fill={pink}
            />
          ))}
          <circle cx="55" cy="50" r="23" fill={yellow} />
          <g transform="translate(24 21) scale(.56)">{eyes}</g>
        </>
      );
    case "Ghost":
      return (
        <>
          <path
            d="M9 89V36H19V23H31V12H78V23H90V36H100V89H83V76H65V89H46V76H27V89Z"
            fill="#a2efff"
          />
          {[24, 59].map((x) => (
            <g key={x}>
              <rect x={x} y="35" width="21" height="24" fill="white" />
              <rect x={x + 10} y="46" width="9" height="11" />
            </g>
          ))}
        </>
      );
    case "Butterfly":
      return (
        <>
          {[1, -1].map((n) => (
            <g key={n} transform={`translate(55 49) scale(${n} 1)`}>
              <path d="M0 0C47-78 66-22 28 5C51 30 19 60 0 12Z" fill={purple} />
              <path
                d="M9 2C37-38 46-28 21 1L12 5L24 20Q27 34 13 22Z"
                fill={pink}
              />
              <circle cx="33" cy="-22" r="5" fill="white" />
              <path fill="none" d="M0 0Q2-20 13-22" />
            </g>
          ))}
          <ellipse cx="55" cy="54" rx="4" ry="16" />
        </>
      );
    case "Lucky eight":
      return (
        <>
          <circle cx="55" cy="50" r="45" />
          <circle cx="49" cy="44" r="29" fill="#fff6dc" />
          <text
            x="49"
            y="62"
            textAnchor="middle"
            fontSize="48"
            fontFamily="Lilita, sans-serif"
            stroke="none"
          >
            8
          </text>
          <path
            d="M17 52Q14 30 36 17"
            stroke="#fff"
            fill="none"
            strokeLinecap="round"
          />
        </>
      );
    case "Smile":
      return (
        <g transform="rotate(15 55 50)">
          <circle cx="55" cy="50" r="45" fill={lime} />
          {eyes}
        </g>
      );
    case "Bolt":
      return (
        <>
          <path fill={pink} d="M45 8H95L69 40H94L25 95L41 56H16Z" />
          <path fill={yellow} d="M38 5H87L60 36H84L17 91L33 52H9Z" />
        </>
      );
  }
}
export function ExtraArt({ kind }: { kind: StickerName }) {
  return (
    <svg
      viewBox="0 0 110 100"
      aria-hidden="true"
      fill={ink}
      stroke={ink}
      strokeWidth="2.5"
      strokeLinejoin="round"
    >
      {drawing(kind)}
    </svg>
  );
}
