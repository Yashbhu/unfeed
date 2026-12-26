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
            <img alt="" src="/listener.svg" width="340" height="254" />
          </div>
        </section>
        <FeedbackForm handle={handle} />
      </div>
    </main>
  );
}
