import { Star } from "./star";

const ink = "#161419",
  pink = "#ff78af",
  lilac = "#c4afff",
  blue = "#78deec",
  paper = "#fffbea",
  yellow = "#ffef88";

function Heart() {
  return (
    <path
      d="M0 19C-8 10-26 1-19-12Q-12-23 0-12Q13-23 20-10C26 2 7 13 0 19Z"
      fill={pink}
    />
  );
}

// A handful of posts entering the same inbox.
export function Inbox() {
  return (
    <>
      <path d="M44 155L126 110 289 142 197 195Z" fill={ink} strokeWidth="6" />
      <path d="M48 102L137 57 287 85 198 132Z" fill="#36aabc" />
      <path d="M50 145V102L138 58V100Z" fill="#429cb5" />
      <g className="lift">
        <g transform="rotate(-15 97 85)">
          <rect x="59" y="35" width="78" height="92" rx="7" fill={paper} />
          <rect x="67" y="43" width="62" height="55" rx="3" fill={lilac} />
          <circle cx="111" cy="56" r="6" fill={yellow} strokeWidth="2.5" />
          <path d="M68 85L86 64 103 83 114 73 129 90V98H68Z" fill={blue} />
          <path d="M71 109H100" />
        </g>
        <g transform="rotate(18 225 89)">
          <path
            d="M194 41H257Q265 41 265 49V104Q265 111 257 111H234L211 128V111H194Q186 111 186 103V49Q186 41 194 41Z"
            fill={paper}
          />
          <circle cx="205" cy="58" r="7" fill={pink} />
          <path d="M222 58H249M199 80H250M199 94H228" />
        </g>
        <g transform="rotate(6 158 64)">
          <rect x="113" y="19" width="92" height="100" rx="10" fill={pink} />
          <path d="M113 39H205M125 29H126M136 29H137M147 29H148" />
          <circle cx="159" cy="74" r="24" fill={paper} />
          <path d="M152 62L170 74 152 86Z" fill={ink} />
        </g>
      </g>
      <path
        d="M198 123L221 111V125L250 109V96L287 77V145L198 193Z"
        fill="#399fb5"
      />
      <path
        d="M48 94L90 102 99 119 150 129 162 116 198 123V193L48 162Z"
        fill={blue}
      />
      <path d="M103 141L147 150V169L103 160Z" fill={paper} />
      <path d="M114 153L136 157" strokeWidth="3" />
      <path d="M42 62L23 52M51 44L43 25M281 100L293 94" fill="none" />
      <Star x={273} y={25} s={0.85} />
      <Star x={291} y={44} s={0.39} c={ink} />
    </>
  );
}

export function Sorter() {
  return (
    <>
      <path d="M33 153L114 101 292 138 210 197Z" fill={ink} strokeWidth="6" />
      <path d="M31 100L112 46 288 82 207 137Z" fill="#e0d3ff" />
      <path d="M31 100V151L207 188V137Z" fill={lilac} />
      <path d="M207 137L288 82V133L207 188Z" fill="#9481d1" />
      <path d="M225 152L272 120M225 164L272 132" strokeWidth="3.5" />
      <g transform="matrix(1 .21 0 1 44 116)">
        <rect width="88" height="26" rx="4" fill={ink} />
        {[9, 14, 19, 10, 7, 13, 18, 9].map((h, i) => (
          <rect
            key={i}
            x={6 + i * 10}
            y={22 - h}
            width="6"
            height={h}
            fill={i > 5 ? pink : blue}
            stroke="none"
          />
        ))}
        <circle cx="114" cy="13" r="7" fill={pink} />
        <circle cx="139" cy="13" r="7" fill={yellow} />
      </g>
      <path d="M65 65V83C65 114 164 114 164 83V65Z" fill={pink} />
      <path
        d="M85 86V99M96 89V102M107 89V103M118 90V104M129 90V103M140 87V101"
        strokeWidth="2.6"
      />
      <ellipse cx="114.5" cy="65" rx="49.5" ry="24" fill="#ffaccc" />
      <g transform="translate(114 65) scale(1 .49)">
        <g className="turn">
          <path d="M0 -20V-41" strokeWidth="11" />
        </g>
      </g>
      <g transform="matrix(1 .21 -.8 .54 193 70)">
        {[0, 1, 2].map((i) => (
          <g key={i} transform={"translate(" + i * 25 + " 0)"}>
            <rect width="7" height="62" rx="3.5" fill={ink} />
            <g transform={"translate(-7 " + [16, 39, 7][i] + ")"}>
              <rect
                width="21"
                height="15"
                rx="4"
                fill={i === 1 ? blue : paper}
              />
              <path d="M6 7H15" strokeWidth="3" />
            </g>
          </g>
        ))}
      </g>
      <path d="M77 34L66 20M101 26L98 9M125 27L132 14" />
      <Star x={241} y={32} s={0.8} c={pink} />
      <Star x={261} y={48} s={0.42} />
    </>
  );
}

export function Printout() {
  return (
    <>
      <path d="M35 151L129 103 284 134 195 194Z" fill={ink} strokeWidth="6" />
      <path d="M36 92L113 48 279 81 199 130Z" fill="#ffb5d3" />
      <path d="M36 92V149L199 183V126Z" fill={pink} />
      <path d="M199 126L279 81V138L199 183Z" fill="#da528b" />
      <path d="M63 121L172 144V156L63 133Z" fill={ink} />
      <path d="M218 136L227 131M240 124L249 119" strokeWidth="7" />
      <path d="M76 85L98 73 237 101 217 114Z" fill={ink} />
      <g transform="matrix(1 .2 0 1 95 86)">
        <path
          d="M0 0V-71L12-65 24-71 36-65 48-71 60-65 72-71 84-65 96-71 108-65 120-71V0Z"
          fill={paper}
        />
        <circle cx="21" cy="-43" r="10" fill={blue} />
        <path d="M42-46H104M42-36H84M42-19H104M42-9H70" strokeWidth="3.5" />
        <rect x="11" y="-23" width="20" height="17" rx="3" fill={lilac} />
      </g>
      <g className="lift">
        <g transform="translate(237 95) rotate(11)">
          <circle r="34" fill={ink} cy="4" />
          <circle r="34" fill={paper} />
          <Heart />
        </g>
      </g>
      <Star x={53} y={39} s={0.98} />
      <Star x={73} y={17} s={0.43} c={ink} />
      <path d="M268 53L278 37M283 68L301 61" />
    </>
  );
}
