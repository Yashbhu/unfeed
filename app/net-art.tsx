import { useState } from "react";
import { Peeker } from "./peek";
import { Rider } from "./mix-art";
import type { Theme } from "../lib/model";

const ink = "#161419",
  white = "#fffbea",
  pink = "#ff78b0";
import { Star } from "./star";
export { Star };
export function Pointer({
  x,
  y,
  angle = 0,
}: {
  x: number;
  y: number;
  angle?: number;
}) {
  const d = "M0 0V78L19 60 32 89 49 81 36 53 61 51Z";
  return (
    <g
      transform={"translate(" + x + " " + y + ") rotate(" + angle + ")"}
      stroke={ink}
      strokeWidth="4"
      strokeLinejoin="round"
    >
      <path d={d} transform="translate(4 5)" fill={ink} />
      <path d={d} fill={white} />
    </g>
  );
}

function Keyboard() {
  return (
    <g strokeWidth="3.8">
      <path
        d="M25 484V500Q25 507 34 509L387 576Q398 579 405 574L508 507Q513 503 513 494V482L391 538Z"
        fill="#b6a3de"
      />
      <path d="M396 560V576M398 559 512 483" fill="none" />
      <g transform="matrix(.99 .186 -.81 .515 140 407)" strokeWidth="4.6">
        <rect width="378" height="145" rx="13" fill="#ede3ff" />
        <rect x="12" y="16" width="354" height="119" rx="6" fill={ink} />
        {Array.from({ length: 5 }, (_, r) => {
          const lengths = [
            [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2],
            [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5],
            [1.8, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.2],
            [2.3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.7],
            [1.5, 1.3, 1, 6, 1.2, 1, 1, 1],
          ][r];
          return lengths.map((len, i) => {
            const x = 14 + 25 * lengths.slice(0, i).reduce((a, b) => a + b, 0),
              y = 4 + r * 23;
            const wide = len > 1;
            return (
              <g key={r + "." + i} strokeWidth="2.9">
                <rect
                  x={x + 3}
                  y={y + 6}
                  width={len * 25 - 2}
                  height="23"
                  rx="4"
                  fill="#a28cca"
                />
                <rect
                  x={x}
                  y={y}
                  width={len * 25 - 2}
                  height="21"
                  rx="4"
                  fill={
                    (r === 0 && i === 0) || (r === 2 && i === 11)
                      ? pink
                      : len > 5
                        ? "#fff084"
                        : wide
                          ? "#bda7fb"
                          : white
                  }
                />
                <path
                  d={"M" + (x + 5) + " " + (y + 6) + "h" + (wide ? 8 : 4)}
                  strokeWidth="2"
                />
              </g>
            );
          });
        })}
      </g>
    </g>
  );
}
function Cord({ d }: { d: string }) {
  return (
    <>
      <path d={d} fill="none" strokeWidth="13" />
      <path d={d} fill="none" stroke={pink} strokeWidth="6" />
    </>
  );
}
export function Computer({ look }: { look: Theme["character"] }) {
  const [reverse, move] = useState(false);
  return (
    <div className="computer">
      <svg
        viewBox="0 0 720 607"
        fill="none"
        stroke={ink}
        strokeWidth="4.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        className="workstation"
        aria-hidden
      >
        <defs>
          <pattern
            id="pcDots"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
          >
            <circle r="1.35" cx="3" cy="3" fill={ink} stroke="none" />
          </pattern>
          <clipPath id="pcScreen">
            <rect x="31" y="25" width="286" height="192" rx="24" />
          </clipPath>
        </defs>
        <path
          stroke="none"
          fill="#dba548"
          opacity=".5"
          d="M39 512 273 344 662 411 386 593Z"
        />
        <path
          stroke="none"
          fill="url(#pcDots)"
          opacity=".65"
          d="M39 512 273 344 662 411 386 593Z"
        />
        <Cord d="M521 241C692 221 724 344 609 384C543 407 527 365 569 355C641 338 651 424 588 462" />
        <Cord d="M164 324C14 304 11 411 88 407S106 344 71 370Q15 417 128 459" />
        <path
          d="M116 302 238 246 569 306V354L448 423 116 359Z"
          fill="#9281d9"
        />
        <path
          d="M447 369 448 422 570 355V312Z"
          fill="url(#pcDots)"
          strokeWidth="3"
        />
        <path
          d="M123 311 447 370V423L123 364Q116 362 116 356V310Z"
          fill="#c9baff"
        />
        <path
          d="M115 74 231 19Q240 15 252 17L565 74Q579 77 579 93L583 296Q585 312 568 323L447 388Z"
          fill="#a289eb"
        />
        <path
          d="M115 74 231 19Q240 15 252 17L565 74Q572 76 575 79L438 148 357 167Z"
          fill="#eee6ff"
        />
        <path d="M451 151 573 82" strokeWidth="3" />
        <path
          d="M453 351 582 230V301Q581 315 568 323L451 385Z"
          stroke="none"
          fill="url(#pcDots)"
        />
        <path
          d="M459 152 570 95M252 29 531 79"
          stroke={white}
          strokeWidth="5"
        />
        <path d="M519 119 522 347" strokeWidth="2.8" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <path
            key={i}
            d={"M" + (468 + i * 5.3) + " " + (174 - i * 2.7) + "v63"}
            strokeWidth="3.4"
          />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <path
            key={i}
            d={"M" + (547 + i * 6) + " " + (226 - i * 3) + "v39"}
            strokeWidth="3"
          />
        ))}
        <g transform="matrix(1 .18 0 1 103 76)">
          <rect x="0" y="0" width="350" height="259" rx="20" fill="#c6adff" />
          <path d="M9 152V22Q9 9 22 9H325" stroke="#f8eaff" strokeWidth="5" />
          <rect
            x="20"
            y="15"
            width="309"
            height="215"
            fill="#8978bf"
            rx="29"
            strokeWidth="3.6"
          />
          <path
            d="M30 211Q37 224 56 224H298Q324 223 324 202V48"
            stroke="#e8dafa"
            strokeWidth="5"
          />
          <g clipPath="url(#pcScreen)">
            <rect
              x="31"
              y="25"
              width="286"
              height="192"
              fill="#7adfe9"
              stroke="none"
            />
            <g stroke="#2584a0" strokeWidth="1.2" opacity=".42">
              {Array.from({ length: 14 }, (_, i) => (
                <path
                  key={i}
                  d={
                    "M" +
                    (32 + i * 22) +
                    " 24v200 M30 " +
                    (25 + i * 22) +
                    "h290"
                  }
                />
              ))}
            </g>
            <path
              d="M31 218V26H319V38H58Q45 38 44 56V216Z"
              fill="#1c2733"
              stroke="none"
              opacity=".25"
            />
            {look === "Off" ? (
              <g transform="translate(111 56) scale(1.45)">
                <Pointer x={14} y={0} angle={-8} />
              </g>
            ) : look === "Skate" ? null : (
              <g transform="translate(31 24) scale(.894)">
                <Peeker look={look} reverse={reverse} />
              </g>
            )}
            <path
              d="M51 68V56Q51 45 63 45H101"
              stroke={white}
              strokeWidth="6"
            />
            <path d="M116 45H121" stroke={white} strokeWidth="6" />
          </g>
          <rect
            x="31"
            y="25"
            width="286"
            height="192"
            rx="24"
            strokeWidth="4.5"
          />
          <g transform="translate(29 236)" strokeWidth="2.3">
            <rect width="42" height="11" rx="5.5" fill={white} />
            <circle cx="7" cy="5.5" r="3.9" fill="#aef46d" />
            <path d="M20 6h13" />
          </g>
          <path d="M286 242H316" strokeWidth="8" />
          <path d="M284 242H303" stroke={pink} strokeWidth="3.5" />
          <rect x="-1" y="260" width="352" height="60" rx="10" fill="#d6c3ff" />
          <rect
            x="15"
            y="276"
            width="51"
            height="27"
            rx="4"
            fill={white}
            strokeWidth="3"
          />
          <path
            d="M29 285V292Q29 298 35 297Q41 296 41 291V285 M48 294h1"
            strokeWidth="4.7"
          />
          {[0, 1, 2, 3].map((i) => (
            <path
              key={i}
              d={"M82 " + (282 + 5 * i) + "h43"}
              strokeWidth="2.7"
            />
          ))}
          <rect
            x="191"
            y="280"
            width="137"
            height="14"
            rx="5"
            fill="#7962b0"
            strokeWidth="3"
          />
          <path d="M195 285H324" strokeWidth="3" />
          <rect
            x="290"
            y="299"
            width="29"
            height="9"
            rx="3"
            fill={pink}
            strokeWidth="2.8"
          />
        </g>
        <path
          d="M448 395 448 451 572 382Q583 376 583 363V323L570 319Z"
          fill="#9276dd"
        />
        <path d="M450 393L578 323 570 319 452 380" fill="#ecddff" />
        <path d="M475 407 475 424M483 402v17M491 398v17M499 394v17M507 390v17" />
        <Keyboard />
        <g transform="translate(572 454) rotate(19)">
          <ellipse
            cx="7"
            cy="51"
            rx="52"
            ry="42"
            fill="url(#pcDots)"
            stroke="none"
          />
          <path
            d="M-42 51V35Q-28-24 19-17Q58-10 46 44Q40 85 1 91Q-45 96-42 51Z"
            fill="#da518f"
          />
          <path
            d="M-42 46Q-37-10 10-20Q46-23 47 22Q40 77-8 80Q-45 80-42 46Z"
            fill={pink}
          />
          <path
            d="M-31 12 40 23M13-18 5 17M-31 40Q-28 26-24 24"
            strokeWidth="3.6"
          />
          <path d="M-27 55Q-23 65-10 67" stroke={white} strokeWidth="5" />
        </g>
        <g transform="translate(571 62) rotate(12)">
          <path
            d="M0 13H13V0H39V13H52V0H78V13H91V39H78V52H65V65H52V78H39V65H26V52H13V39H0Z"
            fill={ink}
            transform="translate(4 6)"
          />
          <path
            d="M0 13H13V0H39V13H52V0H78V13H91V39H78V52H65V65H52V78H39V65H26V52H13V39H0Z"
            fill={pink}
          />
          <path d="M11 26H23V13" stroke={white} strokeWidth="6" />
        </g>
        <Star x={57} y={207} s={1.24} />
        <Star x={76} y={166} s={0.48} c={ink} />
        <Star x={637} y={213} s={0.83} c={white} />
        <Star x={671} y={182} s={0.38} c={ink} />
        <Star x={476} y={557} s={0.66} c={ink} />
        <path d="M109 51 85 27M94 71 58 63M137 38 130 13" strokeWidth="6" />
        <path d="M619 505l35 13M618 524l14 19" strokeWidth="5" />
      </svg>
      {look === "Skate" && (
        <div className="monitorSkate">
          <Rider look={look} />
        </div>
      )}
      {look !== "Off" && look !== "Skate" && (
        <button
          type="button"
          className="wake"
          aria-label="Move the mascot to the other side"
          onClick={() => move((v) => !v)}
        />
      )}
    </div>
  );
}
