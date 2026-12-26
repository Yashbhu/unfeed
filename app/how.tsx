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
    copy: "Into film photography? Add it to your feed. Unfeed finds matching posts across the sources you choose.",
    link: "Pick topics",
    href: "#topics",
  },
  {
    Art: Sorter,
    title: "Tune the order",
    copy: "Turn up Freshness for newer posts, or Variety to hear from more creators. Preview the order as you go.",
    link: "Try the mixer",
    href: "#tune",
  },
  {
    Art: Printout,
    title: "Keep it or share it",
    copy: "Keep your feed private or publish a link. Friends can follow your rules or remix a copy without changing yours.",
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
