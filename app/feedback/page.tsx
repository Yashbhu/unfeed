import { cookies } from "next/headers";
import { sessionCookie } from "../../lib/session-cookie";
import { feedbackHandle } from "../../lib/feedback";
import { FeedbackForm } from "./form";
import "./feedback.css";

export const metadata = {
  title: "Send feedback · Unfeed",
  description: "Suggest a change or show us what went wrong on Unfeed.",
  robots: { index: false, follow: false },
};
export default async function FeedbackPage() {
  const handle = await feedbackHandle(
    (await cookies()).get(sessionCookie)?.value,
  );
  return (
    <main className="fbPage">
      <header className="fbTop">
        <a className="fbBrand" href="/">
          unfeed.
        </a>
        <div>
          <a href="/?view=Home">Back to feed</a>
        </div>
      </header>
      <div className="fbBody">
        <section className="fbIntro">
          <h1>
            We’re
            <br />
            listening.
          </h1>
          <p>
            Tell us what you’d change about Unfeed. If something broke, show us
            where it went wrong.
          </p>
          <div className="fbListener">
            <Listener />
          </div>
        </section>
        <FeedbackForm handle={handle} />
      </div>
    </main>
  );
}

// Inline artwork inherits the active page palette.
function Listener() {
  return (
    <svg aria-hidden="true" width="340" height="254" viewBox="0 0 340 254">
      <defs>
        <linearGradient id="listenerBand" x2=".25" y2="1">
          <stop stopColor="#ffe6ff" />
          <stop offset=".35" stopColor="#cb92ff" />
          <stop offset="1" stopColor="#7536a9" />
        </linearGradient>
        <radialGradient id="listenerCup" cx=".32" cy=".18" r=".85">
          <stop stopColor="#fff0ff" />
          <stop offset=".4" stopColor="#e4acff" />
          <stop offset=".85" stopColor="#a04bd9" />
          <stop offset="1" stopColor="#733199" />
        </radialGradient>
      </defs>
      <g transform="rotate(-12 154 150)">
        <path
          fill="#141316"
          d="M19 277Q-7 139 48 83C96 30 228 22 273 95Q322 165 269 283Z"
        />
        <g fill="var(--mascot-detail)">
          <ellipse cx="116" cy="122" rx="31" ry="15" />
          <ellipse cx="221" cy="117" rx="30" ry="15" />
        </g>
        <g fill="#171519">
          <circle cx="129" cy="119" r="9" />
          <circle cx="233" cy="114" r="9" />
        </g>
        <path
          d="M135 161Q178 185 219 149"
          stroke="var(--mascot-detail)"
          strokeWidth="6"
          strokeLinecap="round"
          fill="none"
        />
        <g fill="none" strokeLinecap="round">
          <path
            d="M19 155C-8 -25 291 -28 289 143"
            stroke="#542572"
            strokeWidth="20"
          />
          <path
            d="M19 155C-8 -25 291 -28 289 143"
            stroke="url(#listenerBand)"
            strokeWidth="16"
          />
          <path
            d="M22 101Q42 26 146 20"
            stroke="white"
            opacity=".8"
            strokeWidth="3"
          />
        </g>
        <g stroke="#56296d" strokeWidth="3" fill="url(#listenerCup)">
          <rect x="1" y="114" width="52" height="91" rx="25" />
          <rect x="255" y="106" width="64" height="92" rx="30" />
        </g>
        <path
          d="M286 128l7 15 16 2-12 12 3 16-15-8-14 7 3-16-11-12 16-2Z"
          fill="#ffedff"
          stroke="#9b50bc"
          strokeWidth="2"
        />
        <path
          d="M285 199q-5 28 24 30t8 53"
          fill="none"
          stroke="#b55bec"
          strokeWidth="6"
        />
      </g>
    </svg>
  );
}
