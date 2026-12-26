import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from "lucide-react";
import { Brand } from "./source-picker";
import { Planet } from "./planets";
import { postName, type World, type Universe } from "../lib/orbit";
import type { VectorLink } from "../lib/vectors";
import type { Branch } from "../lib/personal";
import type { Source } from "../lib/platforms";

export type Personal = {
  nodes: Branch[];
  paused: boolean;
  ranked: boolean;
  tune: () => void;
  initial?: string;
};
export const reason = {
  topic: "Repeated in this feed",
  interest: "Matches your interests",
  liked: "Based on posts you liked",
  saved: "Based on your bookmarks",
  less: "You asked for fewer posts like these",
  boost: "Moved up because of your feedback",
  reduce: "Moved down because of your feedback",
};
type Browse = { select: (id: string) => void; preview: (id?: string) => void };

function point(id: string, { select, preview }: Browse) {
  return {
    onClick: () => select(id),
    onMouseEnter: () => preview(id),
    onMouseLeave: () => preview(),
    onFocus: () => preview(id),
    onBlur: () => preview(),
  };
}
export function percentage(edge: VectorLink) {
  return Math.round(edge.similarity * 100) + "% similar";
}
export function evidence(edge: VectorLink) {
  return edge.terms.length
    ? "Shared words · " + edge.terms.join(", ")
    : edge.semantic
      ? "Similar meaning"
      : "Similar wording";
}
export function SourceStack({ sources }: { sources: Source[] }) {
  const unique = [...new Set(sources)];
  return (
    <span className="sourceStack">
      {unique.slice(0, 4).map((s) => (
        <Brand s={s} key={s} />
      ))}
      {unique.length > 4 && <span>+{unique.length - 4}</span>}
    </span>
  );
}

export function MyGraph({
  personal,
  worlds,
  all,
  page,
  pages,
  turn,
  ...browse
}: Browse & {
  personal?: Personal;
  worlds: World[];
  all: Universe;
  page: number;
  pages: number;
  turn: (n: number) => void;
}) {
  const canEdit = personal?.ranked && !personal.paused;
  const own = worlds.some((w) => w.kind !== "topic");
  return (
    <>
      <div className="mapSection">
        <h3>
          {own
            ? "Your interests"
            : worlds.length
              ? "Feed topics"
              : "Your graph"}
        </h3>
        {canEdit && own && (
          <button
            className="mapEdit"
            onClick={personal.tune}
            aria-label="Edit interests"
          >
            <SlidersHorizontal />
            Edit
          </button>
        )}
      </div>
      {personal?.paused ? (
        <p>Personalization is paused.</p>
      ) : personal && !personal.ranked ? (
        <p>Switch to Ranked in the feed to see your interests.</p>
      ) : null}
      <div className="topicList">
        {worlds.map((w) => (
          <button className="topicStar" key={w.id} {...point(w.id, browse)}>
            <Planet color={w.color} />
            <span>
              <strong dir="auto">{w.label}</strong>
              <small>
                {w.members.length} {w.members.length === 1 ? "post" : "posts"}
                {w.kind === "reduce" || w.kind === "less"
                  ? " · Less"
                  : w.kind === "boost"
                    ? " · Boosted"
                    : ""}
              </small>
            </span>
            <SourceStack
              sources={w.members.map((id) => all.byId.get(id)!.post.source)}
            />
            <ChevronRight />
          </button>
        ))}
      </div>
      {pages > 1 && (
        <div className="worldPages">
          <button
            onClick={() => turn((page + pages - 1) % pages)}
            aria-label="Previous interests"
          >
            <ChevronLeft />
          </button>
          <span>
            {page + 1} / {pages}
          </span>
          <button
            aria-label="More interests"
            onClick={() => turn((page + 1) % pages)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
      {canEdit && !own && (
        <button className="mapCTA" onClick={personal.tune}>
          Choose interests <ArrowRight />
        </button>
      )}
    </>
  );
}

export function MatchingPosts({
  rows,
  edges,
  ...browse
}: Browse & { rows: Universe["rows"]; edges?: Map<string, VectorLink> }) {
  return (
    <div className="mapPosts">
      {rows.map(({ post }) => {
        const edge = edges?.get(post.id);
        return (
          <div className="mapRow" key={post.id}>
            <button className="matchText" {...point(post.id, browse)}>
              <span>
                <Brand s={post.source} />
                <b dir="auto">{post.community || post.author}</b>
                {edge && <small>{percentage(edge)}</small>}
              </span>
              <strong dir="auto">{postName(post)}</strong>
              {edge && <small>{evidence(edge)}</small>}
            </button>
            <a
              href={post.url}
              target="_blank"
              rel="noreferrer"
              aria-label={"Open on " + post.source}
              title={"Open on " + post.source}
            >
              <ArrowUpRight />
            </a>
          </div>
        );
      })}
    </div>
  );
}
