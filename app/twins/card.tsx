import { encode } from "uqr";
import { useId, useMemo } from "react";
import { cardIdentity, match, mixProfile, type Taste } from "../../lib/twins";
import { ink, Mascot, Star } from "./art";

const edge =
  "M26 2H394Q418 2 418 26V428a14 14 0 0 0 0 28V503Q418 528 394 528H26Q2 528 2 503V456a14 14 0 0 0 0-28V26Q2 2 26 2Z";
const paper = "#fffdf4";

function Lines({ color }: { color: string }) {
  return (
    <g fill="none" stroke={color} strokeWidth="2" opacity=".54">
      {Array.from({ length: 13 }, (_, i) => (
        <ellipse
          key={i}
          cx="210"
          cy="199"
          rx={154 + i * 21}
          ry={56 + i * 14}
          transform="rotate(-27 210 199)"
        />
      ))}
    </g>
  );
}

function Barcode() {
  return (
    <g transform="translate(271 468)">
      {[
        5, 8, 17, 23, 28, 34, 45, 50, 56, 63, 68, 78, 87, 93, 99, 105, 112, 119,
      ].map((x, i) => (
        <rect key={x} x={x} width={[2, 5, 3, 2, 2, 7, 2][i % 7]} height="34" />
      ))}
    </g>
  );
}

function Scan({ url }: { url: string }) {
  const { size, path } = useMemo(() => {
    const { size, data } = encode(url, { border: 4, ecc: "M" });
    const path = data
      .map((row, y) =>
        row
          .map((dark, x) => (dark ? "M" + x + " " + y + "h1v1h-1z" : ""))
          .join(""),
      )
      .join("");
    return { size, path };
  }, [url]);
  return (
    <g
      transform={`translate(317 446) scale(${78 / size})`}
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} fill="white" />
      <path d={path} fill="#100f11" />
    </g>
  );
}

function Fit({
  text,
  x,
  y,
  max,
  anchor = "middle",
  size = 18,
}: {
  text: string;
  x: number;
  y: number;
  max: number;
  size?: number;
  anchor?: "middle" | "start";
}) {
  const width = [...text].reduce(
    (s, c) =>
      s + (/[^\x00-\xff]|[WM@]/.test(c) ? 1 : /[li. ]/.test(c) ? 0.3 : 0.66),
    0,
  );
  const fit =
    width * size > max
      ? { textLength: max, lengthAdjust: "spacingAndGlyphs" as const }
      : {};
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fontSize={size}
      fontWeight="760"
      {...fit}
    >
      {text}
    </text>
  );
}

export function TasteCard({
  profile,
  friend,
  hidden = false,
  url,
}: {
  profile: Taste;
  friend?: Taste;
  hidden?: boolean;
  url?: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const { kind, title, color } = cardIdentity(profile);
  const duo = friend && match(profile.picks, friend.picks, profile.v === 2);
  const label = duo ? duo.score + "% match" : hidden ? "Mystery card" : title;
  const actor = (profile: Taste, x: number, y: number, scale: number) => (
    <g
      transform={`translate(${x} ${y}) scale(${scale} ${Math.abs(scale)}) rotate(-6)`}
    >
      <Mascot kind={cardIdentity(profile).kind} />
    </g>
  );
  const bg = hidden ? "#c5aeff" : color;
  return (
    <svg
      viewBox="0 0 420 530"
      width="420"
      height="530"
      className="tasteCard"
      role="img"
      aria-label={label}
      fill={ink}
      fontFamily="Arial, Helvetica, sans-serif"
    >
      <defs>
        <clipPath id={id + "edge"}>
          <path d={edge} />
        </clipPath>
        <clipPath id={id + "art"}>
          <rect width="420" height="318" />
        </clipPath>
        <pattern
          id={id + "dots"}
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="2" r=".8" fill={ink} opacity=".20" />
        </pattern>
      </defs>
      <g clipPath={`url(#${id}edge)`}>
        <path d={edge} fill={paper} />
        <g clipPath={`url(#${id}art)`}>
          <rect width="420" height="320" fill={bg} />
          {friend && (
            <path d="M254 0L168 320H420V0Z" fill={cardIdentity(friend).color} />
          )}
          <Lines color={paper} />
          <rect width="420" height="320" fill={`url(#${id}dots)`} />
          <g fontSize="30" fontWeight="850" letterSpacing="-1">
            <text x="24" y="44" stroke={ink} strokeWidth=".75">
              unfeed.
            </text>
          </g>
          <rect x="223" y="20" width="137" height="32" rx="16" fill={ink} />
          <text
            x="292"
            y="41.5"
            fill={paper}
            fontFamily="monospace"
            fontSize="14.5"
            fontWeight="700"
            letterSpacing="1.05"
            textAnchor="middle"
          >
            {friend ? "TWIN CHECK" : "INTERNET ID"}
          </text>
          <Star x={52} y={101} size={40} angle={-9} />
          <Star x={83} y={80} size={18} color={paper} />
          <Star x={391} y={218} size={32} color={paper} angle={14} />
          {friend ? (
            <>
              {actor(profile, 97, 237, -0.67)}
              {actor(friend, 316, 237, 0.67)}
              <path
                fill="#ff637f"
                stroke={ink}
                strokeWidth="4"
                d="M209 112C176 76 151 127 208 155C270 120 231 81 209 112Z"
              />
            </>
          ) : hidden ? (
            <g transform="translate(212 205) rotate(9)">
              <path fill={ink} d="M-143 137Q-156-116 0-116Q152-116 144 139Z" />
              <text
                textAnchor="middle"
                y="71"
                fontWeight="900"
                fontSize="192"
                fill={paper}
              >
                ?
              </text>
            </g>
          ) : (
            <>
              {actor(profile, 208, 207, 1.03)}
              {kind === "sound" ? (
                <g
                  fill={ink}
                  transform="translate(345 116) rotate(14)"
                  stroke={ink}
                  strokeWidth="5"
                  strokeLinejoin="round"
                >
                  <path d="M-10 10v-36L16-38V-4M-9-19l25-11" fill="none" />
                  <ellipse
                    rx="8"
                    ry="5.5"
                    cx="-17"
                    cy="12"
                    transform="rotate(-25 -17 12)"
                  />
                  <ellipse
                    rx="8"
                    ry="5.5"
                    cx="9"
                    cy="-3"
                    transform="rotate(-25 9 -3)"
                  />
                </g>
              ) : (
                <Star x={346} y={104} size={45} color={paper} angle={9} />
              )}
              <path
                d="M23 183l14 3m-4-23 11 8m332 83 17-9m-17 23 22 2"
                stroke={ink}
                strokeLinecap="round"
                strokeWidth="4"
              />
            </>
          )}
        </g>
        <path d="M0 319H420" stroke={ink} strokeWidth="3.5" />
        {profile.v === 2 && !hidden && !duo && (
          <g>
            {mixProfile(profile.picks).groups.map((g, i, a) => {
              const w = 420 / profile.picks.length;
              return (
                <rect
                  key={g.label}
                  x={w * a.slice(0, i).reduce((t, b) => t + b.terms.length, 0)}
                  y="321"
                  width={w * g.terms.length}
                  height="11"
                  fill={g.color}
                />
              );
            })}
          </g>
        )}
        {!hidden &&
        !duo &&
        (title.length > 16 || /[^\x00-\xff]/.test(title)) ? (
          <Fit
            text={title.length > 30 ? title.slice(0, 29) + "…" : title}
            size={34}
            x={210}
            y={376}
            max={360}
          />
        ) : (
          <text
            x="210"
            y="376"
            textAnchor="middle"
            fontWeight="850"
            stroke={ink}
            strokeWidth=".75"
            fontSize={duo ? 52 : title.length > 15 ? 39 : 42}
            letterSpacing="-1.1"
          >
            {label}
          </text>
        )}
        <Fit
          x={210}
          y={412}
          max={358}
          size={18}
          text={
            friend
              ? (profile.name || title) +
                "  ×  " +
                (friend.name || cardIdentity(friend).title)
              : hidden
                ? "Pick three to reveal their taste"
                : profile.picks.join("  •  ").length > 40
                  ? profile.picks.length + " interests · Internet Twins"
                  : profile.picks.join("  •  ")
          }
        />
        <path
          d="M16 442H404"
          stroke={ink}
          strokeWidth="2.3"
          strokeDasharray="8 7"
        />
        <text
          x="27"
          y="475"
          fontFamily="monospace"
          fontWeight="700"
          fontSize="12"
          letterSpacing="1.8"
        >
          {url
            ? friend
              ? "SCAN FOR THE RESULT"
              : "SCAN TO COMPARE"
            : "CARDHOLDER"}
        </text>
        <Fit
          x={27}
          y={501}
          anchor="start"
          max={229}
          size={21}
          text={friend ? "Internet Twins" : profile.name || "Anonymous"}
        />
        {url ? <Scan url={url} /> : <Barcode />}
      </g>
      <path fill="none" d={edge} stroke={ink} strokeWidth="3.5" />
    </svg>
  );
}

// The same vector artwork powers the in-app view and high-resolution PNG.
// Rasterize locally so nicknames and the second person's picks stay off the server.
export async function cardPNG(svg: SVGSVGElement) {
  const img = new Image();
  const xml = new XMLSerializer().serializeToString(svg);
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1680;
  canvas.height = 2120;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas unavailable");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}
