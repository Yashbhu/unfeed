import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Inbox, Sorter, Printout } from "./illustrations";
function Arrow() {
  return (
    <svg aria-hidden="true" viewBox="0 0 124 62" className="flowArrow">
      <path d="M5 48Q56 2 114 35" strokeDasharray="7 9" />
      <path d="M100 12L116 36 87 43" />
    </svg>
  );
}
const steps = [
  {
    Art: Inbox,
    title: "Pick a topic",
    copy: "Choose a topic and tap Show my feed to start reading. You can browse without an account.",
    link: "Pick topics",
    href: "#topics",
  },
  {
    Art: Sorter,
    title: "Tune the order",
    copy: "Use Tune feed to change topics or sources. Switch to Latest for new posts or On topic for closer matches.",
    link: "Try the mixer",
    href: "#tune",
  },
  {
    Art: Printout,
    title: "Keep it or share it",
    copy: "Open Create and choose Use my topics. Save a private feed or publish a link friends can follow and remix.",
    link: "Explore public feeds",
    href: "/?view=Explore",
  },
];

export function HowItWorks({ useTopics }: { useTopics: () => boolean }) {
  return (
    <section id="how" className="frontWidth how" aria-labelledby="howTitle">
      <h2 id="howTitle">How it works.</h2>
      <ol>
        {steps.map(({ Art, title, copy, link, href }, i) => (
          <li key={title}>
            <div className="howLink">
              <svg
                className="howDrawing"
                viewBox="0 0 320 210"
                aria-hidden="true"
              >
                <Art />
              </svg>
              <h3>{title}</h3>
              <p>{copy}</p>
              <a
                href={href}
                onClick={(e) => {
                  if (href.startsWith("#") && !useTopics()) e.preventDefault();
                }}
              >
                {link}{" "}
                {href.startsWith("#") ? <ArrowDownRight /> : <ArrowUpRight />}
              </a>
            </div>
            {i < 2 && <Arrow />}
          </li>
        ))}
      </ol>
    </section>
  );
}
