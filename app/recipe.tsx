import { type Config, signals } from "../lib/model";
import { sources } from "../lib/platforms";
import { timeLabel } from "../lib/market";
export function Recipe({ c }: { c: Config }) {
  return (
    <div className="recipe">
      <dl>
        <dt>Topics</dt>
        <dd>
          {c.topics.join(", ") || "All topics"}
          {c.strict && " (exact phrases)"}
        </dd>
        {c.format && (
          <>
            <dt>Format</dt>
            <dd>{c.format}</dd>
          </>
        )}
        <dt>Sources</dt>
        <dd>
          {c.sources.length === sources.length
            ? "All " + sources.length + " sources"
            : c.sources.join(", ")}
        </dd>
        {c.required.length > 0 && (
          <>
            <dt>Must include</dt>
            <dd>{c.required.join(", ")}</dd>
          </>
        )}
        <dt>Exclude</dt>
        <dd>{c.exclude.join(", ") || "None"}</dd>
        <dt>Published</dt>
        <dd>{timeLabel(c.windowHours)}</dd>
      </dl>
      <strong>Ranking weights</strong>
      {[...signals, "Diversity"].map((name, i) => {
        const weight = c.weights[i] ?? c.diversity;
        return (
          <div className="recipeMeter" key={name}>
            <span>{name}</span>
            <span aria-hidden="true">
              <i style={{ width: weight + "%" }} />
            </span>
            <b>{weight}</b>
          </div>
        );
      })}
      <small>
        Diversity spreads creators and platforms across the feed after ranking.
      </small>
    </div>
  );
}
