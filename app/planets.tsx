import { memo, useId } from "react";

// The rear and front halves of the ring bracket the globe. The eyes and
// inclination respond to the same camera as the surrounding post network.
export const PeekingPlanet = memo(function PeekingPlanet({
  yaw = 0,
  pitch = 0,
}: {
  yaw?: number;
  pitch?: number;
}) {
  const id = useId();
  const fill = (s: string) => "url(#" + id + s + ")";
  return (
    <svg
      className="peekingPlanet"
      aria-hidden="true"
      viewBox="-100 -100 200 200"
      overflow="visible"
    >
      <defs>
        <radialGradient id={id + "body"} cx=".34" cy=".22" r=".82">
          <stop stopColor="#484255" />
          <stop offset=".42" stopColor="#18151f" />
          <stop offset=".79" stopColor="#08070e" />
          <stop offset=".95" stopColor="#352342" />
          <stop offset="1" stopColor="#fa8ac0" />
        </radialGradient>
        <linearGradient id={id + "edge"} x2=".78" y2=".94">
          <stop stopColor="white" />
          <stop offset=".23" stopColor="#d1c1ff" />
          <stop offset=".56" stopColor="#493455" />
          <stop offset="1" stopColor="#ff91bb" />
        </linearGradient>
        <linearGradient id={id + "band"}>
          <stop stopColor="#eb4f92" />
          <stop offset=".12" stopColor="#ffafd7" />
          <stop offset=".23" stopColor="#fff3e6" />
          <stop offset=".4" stopColor="#ff89c2" />
          <stop offset=".73" stopColor="#fa458c" />
          <stop offset="1" stopColor="#ffaad5" />
        </linearGradient>
      </defs>
      <g transform={"rotate(" + (-15 + Math.sin(yaw) * 7) + ")"}>
        <g transform={"scale(1 " + (1 + Math.sin(pitch) * 0.25) + ")"}>
          <ellipse
            rx="143"
            ry="43"
            cy="10"
            stroke="#b32970"
            strokeWidth="21"
            fill="none"
          />
          <ellipse
            rx="143"
            ry="43"
            cy="7"
            stroke={fill("band")}
            strokeWidth="18"
            fill="none"
          />
          <ellipse
            rx="163"
            ry="52"
            cy="7"
            stroke="#ffcee7"
            strokeWidth="2"
            fill="none"
          />
        </g>
        <circle
          r="98"
          fill={fill("body")}
          stroke={fill("edge")}
          strokeWidth="3"
        />
        <path
          d="M-81 -41Q-68 -73 -34 -84M-23 -87L-18 -88"
          stroke="white"
          opacity=".65"
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <g
          fill="var(--mascot-detail)"
          transform={
            "translate(" +
            Math.sin(yaw) * 10 +
            " " +
            Math.sin(pitch) * 9 +
            ") rotate(5)"
          }
        >
          {[-40, 40].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="-23" rx="28" ry="15" />
              <circle
                className="planetPupil"
                cx={x + 5 + Math.sin(yaw) * 7}
                cy={-25 + Math.sin(pitch) * 3}
                r="8"
                fill="#0b0812"
              />
            </g>
          ))}
          <path d="M-37 6Q-4 27 39 5C29 25-16 34-37 6" />
        </g>
        <g
          fill="none"
          transform={"scale(1 " + (1 + Math.sin(pitch) * 0.25) + ")"}
        >
          <path
            d="M-143 10A143 43 0 0 0 143 10"
            stroke="#ae2058"
            strokeWidth="21"
          />
          <path
            d="M-143 7A143 43 0 0 0 143 7"
            stroke={fill("band")}
            strokeWidth="18"
          />
          <path
            d="M-143 7A143 43 0 0 0 143 7"
            stroke="#fff2e7"
            strokeWidth="2.3"
          />
          <path
            d="M-163 7A163 52 0 0 0 163 7"
            stroke="#ffd4ed"
            strokeWidth="2"
          />
        </g>
      </g>
      <path
        d="M106 -113Q107 -88 128 -87Q107 -85 106 -61Q105 -85 84 -87Q105 -88 106 -113ZM-103 70Q-102 86-88 87Q-102 88-103 103Q-105 88-118 87Q-105 86-103 70"
        fill="#fff9be"
      />
    </svg>
  );
});

export const Planet = memo(function Planet({ color }: { color: number }) {
  return (
    <span aria-hidden className={"gasPlanet hue" + color}>
      <svg viewBox="0 0 64 64">
        {color === 0 ? (
          <path d="M-4 11Q11 24 27 16T69 18V26Q41 17 31 25T-4 21ZM-4 32Q10 44 28 34T70 36V41Q48 32 30 41T-4 39ZM-3 41Q28 53 42 44T70 44V48Q52 43 41 50T-3 48" />
        ) : color === 1 ? (
          <g>
            <circle cx="47" cy="16" r="7" />
            <circle cx="18" cy="40" r="9" />
            <circle cx="11" cy="23" r="4" />
            <circle cx="40" cy="55" r="5" />
            <circle cx="52" cy="38" r="3" />
          </g>
        ) : color === 2 ? (
          <path d="M-3 6C24 13 9 33 48 20L70 15V24Q24 47-3 13ZM-6 25Q25 50 70 32V48Q13 57-6 33ZM0 49Q36 63 70 51V60L0 65Z" />
        ) : (
          <g>
            <path d="M-2 23Q20 16 66 24V29Q26 22-2 28ZM-3 35Q33 30 66 37V46Q25 40-3 44ZM-2 48H65V52H-2Z" />
            <ellipse cx="39" cy="36" rx="12" ry="6" />
          </g>
        )}
      </svg>
    </span>
  );
});
