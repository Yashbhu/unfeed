import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { shareArt, type ArtKey } from "../../../lib/indexing";
export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(shareArt).map((card) => ({ card }));
}
export async function GET(
  _: Request,
  { params }: { params: Promise<{ card: string }> },
) {
  const { card } = await params;
  if (!Object.hasOwn(shareArt, card))
    return new Response(null, { status: 404 });
  const [font, icon] = await Promise.all([
    readFile(
      path.join(
        process.cwd(),
        "node_modules/geist/dist/fonts/geist-sans/Geist-Black.ttf",
      ),
    ),
    readFile(path.join(process.cwd(), "app/icon.svg")),
  ]);
  const title = shareArt[card as ArtKey];
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        background: "#ffef90",
        color: "#161419",
        fontFamily: "Geist",
        padding: "54px 74px",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: 66,
          letterSpacing: "-4px",
          transform: "rotate(-3deg)",
          alignSelf: "flex-start",
        }}
      >
        unfeed.
      </div>
      <div
        style={{
          display: "flex",
          width: 710,
          fontSize: title.length > 27 ? 91 : 103,
          lineHeight: 1.01,
          letterSpacing: "-5px",
          paddingBottom: 20,
        }}
      >
        {title}
      </div>
      <div style={{ display: "flex", fontSize: 31, letterSpacing: "-1px" }}>
        unfeed.yaxh.tech
      </div>
      <img
        alt=""
        width={460}
        height={460}
        src={"data:image/svg+xml;base64," + icon.toString("base64")}
        style={{
          position: "absolute",
          right: -2,
          top: 79,
          transform: "scaleX(-1)",
        }}
      />
      <svg
        width="250"
        height="59"
        viewBox="0 0 250 59"
        style={{ position: "absolute", left: 71, top: 119 }}
      >
        <path
          fill="#ff78af"
          stroke="#161419"
          strokeWidth="4"
          d="M8 31 Q83 4 233 10 Q251 15 227 22 Q100 21 8 38 Z"
        />
      </svg>
    </div>,
    {
      width: 1200,
      height: 630,
      fonts: [{ name: "Geist", data: font, weight: 900, style: "normal" }],
      headers: { "X-Robots-Tag": "noindex" },
    },
  );
}
