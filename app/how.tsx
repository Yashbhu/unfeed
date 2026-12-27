import { Inbox, Sorter, Printout } from "./illustrations";

const steps = [
  {
    Art: Inbox,
    title: "Pick a topic",
    copy: "Choose one interest or mix up to eight.",
    href: "#start",
  },
  {
    Art: Sorter,
    title: "Tune your feed",
    copy: "Pick your sources and decide what comes first.",
    href: "#tune",
  },
  {
    Art: Printout,
    title: "Save or share",
    copy: "Keep your feed private or share it with friends.",
    href: "/guides/build-a-custom-feed",
  },
];
export function HowItWorks({ useTopics }: { useTopics: () => boolean }) {
  return (
    <section className="folioSection steps" id="how" aria-labelledby="howTitle">
      <h2 id="howTitle">How it works</h2>
      <ol>
        {steps.map(({ Art, title, copy, href }) => (
          <li key={title}>
            <a
              href={href}
              onClick={(e) => {
                if (href === "#tune" && !useTopics()) e.preventDefault();
                if (href === "#start")
                  document
                    .querySelector<HTMLInputElement>("#start input")
                    ?.focus({ preventScroll: true });
              }}
            >
              <svg
                className="howDrawing"
                viewBox="0 0 320 210"
                aria-hidden="true"
                stroke="#110f13"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              >
                <Art />
              </svg>
              <div>
                <h3>{title}</h3>
                <p>{copy}</p>
              </div>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
