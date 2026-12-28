import { useRef, useState } from "react";
import { ArrowUpRight, ArrowRight, Shuffle } from "lucide-react";
import type { Entry } from "../lib/discovery";
import { postImage } from "../lib/platforms";
import { allowedImage } from "../lib/media";
import { Brand } from "./source-picker";
import type { TopicPreview } from "../lib/topic-preview";
import type { Theme } from "../lib/model";
import { useEyes } from "./use-eyes";
import { Rider } from "./mix-art";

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

function PreviewLink({ post }: { post: Entry }) {
  const image =
    postImage(post) ??
    (allowedImage(post.source, post.thumbnail) ? post.thumbnail : undefined);
  return (
    <a href={post.url} target="_blank" rel="noreferrer">
      <span className="folderSource">
        <Brand s={post.source} />
        <span>{post.source}</span>
        {post.author && post.author !== post.source && (
          <small dir="auto">{post.author}</small>
        )}
        <ArrowUpRight aria-hidden />
      </span>
      <strong dir="auto">{post.excerpt}</strong>
      {image && (
        <img
          key={image}
          alt=""
          src={image}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={(e) => {
            e.currentTarget.hidden = true;
          }}
        />
      )}
    </a>
  );
}

export function TopicFolder({
  look,
  groups,
  saving,
  open,
  instant,
}: {
  look: Theme["character"];
  groups: TopicPreview[];
  saving: boolean;
  open: (term: string) => void;
  instant: boolean;
}) {
  const [pick, select] = useState(0);
  const [offset, rotate] = useState(0);
  const tabs = groups.slice(offset).concat(groups.slice(0, offset)).slice(0, 3);
  if (!tabs.length) return null;
  const current = pick < tabs.length ? pick : 0;
  const { topic, posts } = tabs[current];
  return (
    <section
      id="topics"
      className="topicFolder"
      aria-label="Topic previews"
      data-tab={current}
    >
      <div className="folderTop">
        <div role="tablist" aria-label="Preview a topic" className="folderTabs">
          {tabs.map(({ topic: name }, i) => (
            <button
              key={i}
              title={name}
              type="button"
              role="tab"
              aria-controls="folderContent"
              id={"preview-tab-" + i}
              tabIndex={current === i ? 0 : -1}
              aria-selected={current === i}
              onClick={() => select(i)}
              onKeyDown={(e) => {
                const last = tabs.length - 1;
                const next =
                  e.key === "ArrowLeft"
                    ? (i + last) % tabs.length
                    : e.key === "ArrowRight"
                      ? (i + 1) % tabs.length
                      : e.key === "Home"
                        ? 0
                        : e.key === "End"
                          ? last
                          : -1;
                if (next < 0) return;
                e.preventDefault();
                select(next);
                document.getElementById("preview-tab-" + next)?.focus();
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
              <span dir="auto">{name}</span>
            </button>
          ))}
        </div>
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
        aria-labelledby={"preview-tab-" + current}
        className="folderContent"
      >
        <div className="folderPosts" aria-live="polite" aria-atomic="true">
          {posts.map((post) => (
            <PreviewLink post={post} key={post.id} />
          ))}
        </div>
        <div className="folderActions">
          <button
            className="openTopic"
            type="button"
            disabled={saving}
            onClick={() => open(topic)}
          >
            {instant ? "Open " + topic + " feed" : "Use " + topic}{" "}
            <ArrowRight aria-hidden />
          </button>
          {groups.length > 3 && (
            <button
              className="otherTopics"
              type="button"
              disabled={saving}
              onClick={() => {
                select(0);
                rotate((offset + 3) % groups.length);
              }}
            >
              <Shuffle aria-hidden /> More topics
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
