import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { sharedPicks } from "../../../lib/shared-picks";
import { pickTitle } from "../../../lib/pick-link";
export async function GET(req: Request) {
  const picks = await sharedPicks(new URL(req.url).searchParams.getAll("p"));
  if (!picks.length) return new Response(null, { status: 404 });
  const [font, icon] = await Promise.all([
    readFile(
      path.join(
        process.cwd(),
        "node_modules/geist/dist/fonts/geist-sans/Geist-Black.ttf",
      ),
    ),
    readFile(path.join(process.cwd(), "app/icon.svg")),
  ]);
  const headline = Array.from(picks[0].headline);
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        background: "#ffef90",
        color: "#18151a",
        fontFamily: "Geist",
        padding: "60px 72px",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 48,
        }}
      >
        <span
          style={{
            fontSize: 70,
            letterSpacing: -4,
            transform: "rotate(-3deg)",
          }}
        >
          unfeed.
        </span>
        <span style={{ fontSize: 40, letterSpacing: -1.5 }}>
          {pickTitle(picks.length)}
        </span>
      </div>
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: 90,
          top: 190,
          width: 1040,
          height: 370,
          background: "#ff84b0",
          border: "4px solid #18151a",
          borderRadius: 34,
          transform: "rotate(2deg)",
        }}
      />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "36px 52px",
          width: 1040,
          height: 370,
          background: "#fffdf5",
          border: "4px solid #18151a",
          borderRadius: 34,
        }}
      >
        <span style={{ fontSize: 33, marginBottom: 14 }}>
          01 / {picks[0].source}
        </span>
        <div
          style={{
            fontSize: headline.length > 48 ? 49 : 59,
            letterSpacing: -2,
            lineHeight: 1.06,
            width: 710,
            height: 204,
            overflow: "hidden",
            wordBreak: "break-word",
          }}
        >
          {headline.slice(0, 91).join("") + (headline.length > 91 ? "…" : "")}
        </div>
        <img
          alt=""
          width={205}
          height={205}
          style={{
            position: "absolute",
            right: 34,
            top: 84,
            transform: "rotate(8deg)",
          }}
          src={"data:image/svg+xml;base64," + icon.toString("base64")}
        />
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      fonts: [{ name: "Geist", data: font, weight: 900, style: "normal" }],
      headers: {
        "X-Robots-Tag": "noindex",
        "Cache-Control": "private, no-store",
      },
    },
  );
}
