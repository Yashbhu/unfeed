import { useRef, useState } from "react";
import { ArrowUpRight, Film, ForkKnife, Send } from "lucide-react";
import type { Theme } from "../lib/model";
import { useEyes } from "./use-eyes";
import { Rider } from "./mix-art";

// An editorial sampler, deliberately separate from ingested posts and ranking.
// The covers are illustrations. Every example opens the original publication.
const examples = [
  {
    topic: "Travel",
    Icon: Send,
    video: ["By train through the Swiss Alps", "H5yK_9nNL8s"],
    article: [
      "A weekend on the Amalfi Coast",
      "Medium",
      "https://medium.com/@madison.oakley/amalfi-coast-c657c7d8bf6d",
    ],
  },
  {
    topic: "Cinema",
    Icon: Film,
    video: ["How to light a scene with neon", "f0OjOMkeca8"],
    article: [
      "Why filmmakers still shoot on film",
      "American Cinematographer",
      "https://theasc.com/article/state-of-shooting-on-film-part-1/",
    ],
  },
  {
    topic: "Food",
    Icon: ForkKnife,
    video: ["Margherita pizza, Naples style", "xKDnD8sJsuY"],
    article: [
      "Shoyu ramen from Tokyo",
      "Just One Cookbook",
      "https://www.justonecookbook.com/shoyu-ramen/",
    ],
  },
] as const;

function FolderFace({ look }: { look: Theme["character"] }) {
  const ref = useRef<SVGSVGElement>(null);
  useEyes(ref);
  const cat = look === "Cat";
  const phones = look === "Phones";
  return (
    <svg
      className="folderFace"
      aria-hidden="true"
      ref={ref}
      viewBox="0 0 156 104"
      stroke="#100e13"
      strokeWidth="3.5"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill="#100e13"
    >
      {cat && (
        <path d="M24 64L31 9Q32 6 36 9L68 36H87L115 10Q119 6 120 11L128 65Z" />
      )}
      {phones && (
        <>
          <path d="M19 66C20-16 135-16 137 66" strokeWidth="15" fill="none" />
          <path
            d="M19 66C20-16 135-16 137 66"
            strokeWidth="9"
            stroke="#e4a5f8"
            fill="none"
          />
          <circle cx="22" cy="57" r="19" fill="#d98deb" />
        </>
      )}
      <path d="M21 88C13 46 37 19 74 19S134 47 129 88Z" />
      <g transform="rotate(-2 75 55)" stroke="none">
        {[55, 94].map((x) => (
          <g key={x} transform={"translate(" + x + " 48)"}>
            <ellipse rx="13.5" ry="9.8" fill="var(--mascot-detail)" />
            <circle r="5.6" className="followEye" />
          </g>
        ))}
        <path
          d={
            cat
              ? "M56 67Q65 75 74 65Q83 76 93 66M71 63h6l-3 2Z"
              : "M56 66Q73 78 94 65"
          }
          stroke="var(--mascot-detail)"
          strokeWidth="3.6"
          fill="none"
        />
      </g>
      {cat && (
        <path
          d="M32 60L8 52M31 66L7 67M118 59L143 50M118 65H145"
          stroke="var(--folder-ink)"
        />
      )}
      {phones && (
        <g>
          <circle cx="132" cy="65" r="19" fill="#db92ed" />
          <path d="M127 64H137M132 59V69" stroke="white" strokeWidth="3" />
        </g>
      )}
      {[24, 112].map((x) => (
        <g
          key={x}
          transform={"translate(" + x + " 86)"}
          fill="var(--mascot-detail)"
        >
          <path d="M-18 6Q-21-16 0-17Q19-16 19 3C19 11 12 13 9 9Q6 17 0 12Q-6 18-10 11Q-17 13-18 6Z" />
          <path d="M-10 11V2M0 12V3M9 9V2" strokeWidth="2.55" />
        </g>
      ))}
    </svg>
  );
}

export function TopicFolder({ look }: { look: Theme["character"] }) {
  const [current, select] = useState(0);
  const { topic, video, article } = examples[current];
  return (
    <section
      className="topicFolder"
      aria-label="Example feeds"
      data-example={topic}
    >
      <div className="folderTop">
        <div
          role="tablist"
          aria-label="Switch example feeds"
          className="folderTabs"
        >
          {examples.map(({ topic: name, Icon }, i) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-controls="folderContent"
              id={"tab-" + name}
              tabIndex={current === i ? 0 : -1}
              aria-selected={current === i}
              onClick={() => select(i)}
              onKeyDown={(e) => {
                const last = examples.length - 1;
                const next =
                  e.key === "ArrowLeft"
                    ? (i + last) % examples.length
                    : e.key === "ArrowRight"
                      ? (i + 1) % examples.length
                      : e.key === "Home"
                        ? 0
                        : e.key === "End"
                          ? last
                          : -1;
                if (next < 0) return;
                e.preventDefault();
                select(next);
                document.getElementById("tab-" + examples[next].topic)?.focus();
              }}
            >
              <svg
                aria-hidden="true"
                className="tabPaper"
                preserveAspectRatio="none"
                viewBox="0 0 230 64"
              >
                <path
                  d="M0 63C18 63 13 2 47 2H183C216 2 212 63 230 63"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              <Icon aria-hidden />
              {name}
            </button>
          ))}
        </div>
        <span className="folderHint">
          <svg viewBox="0 0 65 35" aria-hidden="true">
            <path d="M62 7 Q39 7 5 26M17 11L4 27L21 29" />
          </svg>
          Switch examples
        </span>
        {look === "Skate" ? (
          <div className="folderSkate">
            <Rider look={look} />
          </div>
        ) : (
          look !== "Off" && <FolderFace look={look} />
        )}
      </div>
      <div
        role="tabpanel"
        id="folderContent"
        aria-labelledby={"tab-" + topic}
        className="folderContent"
      >
        <a
          href={"https://www.youtube.com/watch?v=" + video[1]}
          target="_blank"
          rel="noreferrer"
        >
          <span className="folderPhoto" aria-hidden="true" />
          <span className="folderSource">
            <svg viewBox="0 0 34 24" aria-hidden="true">
              <rect width="34" height="24" rx="7" fill="#ff001d" />
              <path d="M14 6.8L23 12 14 17.2Z" fill="white" />
            </svg>
            YouTube <ArrowUpRight aria-hidden />
          </span>
          <strong>{video[0]}</strong>
        </a>
        <a href={article[2]} target="_blank" rel="noreferrer">
          <span className="folderPhoto" aria-hidden="true" />
          <span className="folderSource">
            <b aria-hidden="true">{article[1][0]}</b>
            {article[1]} <ArrowUpRight aria-hidden />
          </span>
          <strong>{article[0]}</strong>
        </a>
      </div>
    </section>
  );
}
