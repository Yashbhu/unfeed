import { Suspense } from "react";
import { Measurement } from "./measurement";
import { GeistSans } from "geist/font/sans";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/fraunces";
import "./style.css";
import "./reader.css";
import "./type.css";
import "./editing.css";
import "./controls.css";
import "./market.css";
import "./personal.css";
import "./reading.css";
import "./feed-map.css";
import "./mix.css";

import "./polish.css";
import "./badge.css";
import "./finish.css";
import "./navigation.css";
import "./language.css";
import "./post-media.css";
import "./friends.css";
import "./answers.css";
import "./profile.css";
import "./onboarding.css";
import "./room.css";
import "./atlas.css";
import "./tune.css";
import "./site.css";
import "./dark.css";
import "./landing.css";
import "./blend.css";
import "./focus.css";
import { paintBeforeHydration } from "../lib/appearance";
import { origin } from "../lib/indexing";
import { homeTitle, about } from "../lib/public-pages";
// Paint the browser canvas before the first page or session check resolves.
const butter = "#ffef90";
export const metadata = {
  metadataBase: new URL(origin),
  applicationName: "Unfeed",
  referrer: "strict-origin-when-cross-origin" as const,
  title: homeTitle,
  description: about,
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      style={
        {
          "--butter-yellow": butter,
          backgroundColor: "var(--page-canvas, var(--butter-yellow))",
        } as React.CSSProperties
      }
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: paintBeforeHydration }} />
        <script
          id="mindcase-badge"
          src="https://api.mindcase.co/badge.js"
          data-key="eab06980319a4851a2a9dcb6cec369ee"
          defer
        />
      </head>
      <body
        className={GeistSans.className}
        style={{ backgroundColor: "inherit" }}
      >
        <dialog id="viewerCheck" aria-labelledby="viewerStatus">
          <strong>unfeed.</strong>
          <div role="status" id="viewerStatus">
            <span className="verifying">Restoring your feed…</span>
            <span className="retrying">
              Connection interrupted. Retrying automatically…
            </span>
          </div>
          <button type="button" className="retrying">
            Retry now
          </button>
        </dialog>
        {children}
        {process.env.VERCEL_ENV === "production" && (
          <Suspense fallback={null}>
            <Measurement />
          </Suspense>
        )}
        <footer className="mobilePrivacy">
          <a href="/privacy">Privacy</a>
        </footer>
      </body>
    </html>
  );
}
