import { useState } from "react";
import { Check, Plus, ChevronDown, Search } from "lucide-react";
import { branding as platforms, sources, type Source } from "../lib/platforms";

export function Brand({ s }: { s: Source }) {
  return (
    <span
      className={"brand " + s.replaceAll(" ", "")}
      title={s}
      aria-label={s}
      style={{ backgroundColor: platforms[s].color }}
    >
      {s !== "Reddit" ? (
        platforms[s].label
      ) : (
        <svg viewBox="0 0 24 24" fill="white">
          <path d="M12 7l2-5 5 1" stroke="white" fill="none" />
          <circle cx="19" cy="3" r="2" />
          <circle cx="4" cy="12" r="3" />
          <circle cx="20" cy="12" r="3" />
          <ellipse cx="12" cy="14" rx="10" ry="7" />
          <g fill="orangered">
            <circle cx="8" cy="13" r="1.7" />
            <circle cx="16" cy="13" r="1.7" />
          </g>
          <path d="M8 17q4 3 8 0" stroke="orangered" fill="none" />
        </svg>
      )}
    </span>
  );
}

export function selectionValid(
  value: Source[],
  imported: Source[],
  canRequest = false,
) {
  return (
    value.length > 0 &&
    (canRequest ||
      imported.length === 0 ||
      value.some((s) => imported.includes(s)))
  );
}

export function TopicSearch({
  providers = [],
  selected,
  enabled,
  onChange,
}: {
  providers?: Source[];
  selected: Source[];
  enabled: boolean;
  onChange: (next: boolean) => void;
}) {
  const active = providers.filter((s) => selected.includes(s));
  const channels =
    selected.includes("YouTube") && !providers.includes("YouTube");
  return (
    <div className="topicSearch">
      <label>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onChange(e.currentTarget.checked)}
        />
        <span>Find new posts for my topics</span>
      </label>
      <small>
        {!enabled
          ? "Direct topic search is off. Your library still updates."
          : active.length
            ? "When needed, send saved topics to " +
              active
                .map((s) =>
                  s === "News"
                    ? "News (Global Voices, Mongabay, NASA)"
                    : s === "Mastodon"
                      ? "Mastodon (mastodon.social)"
                      : s === "PeerTube"
                        ? "PeerTube (Sepia Search)"
                        : s,
                )
                .join(", ") +
              ". Public results are shared and more can load as you scroll."
            : channels
              ? ""
              : "These sources use the shared library and scheduled imports."}
        {enabled &&
          channels &&
          " YouTube checks matching channels only. Your topics stay off YouTube."}
      </small>
    </div>
  );
}
export function SourcePicker({
  value,
  imported,
  change,
  canRequest,
  providers = [],
  showIssue = true,
  compact = false,
}: {
  canRequest?: boolean;
  providers?: Source[];
  showIssue?: boolean;
  compact?: boolean;
  value: Source[];
  imported: Source[];
  change: (s: Source[]) => void;
}) {
  const [expanded, open] = useState(false);
  const [query, find] = useState("");
  const needle = query.trim().toLowerCase();
  const matches = (s: Source) => s.toLowerCase().includes(needle);
  const all = value.length === sources.length;
  function chip(s: Source) {
    const on = value.includes(s);
    return (
      <button
        key={s}
        aria-label={s}
        aria-description={
          canRequest && s === "YouTube" && !providers.includes(s)
            ? "Checks matching channel uploads"
            : canRequest && providers.includes(s)
              ? "Supports topic search"
              : imported.includes(s)
                ? "Stored posts"
                : "No posts yet"
        }
        type="button"
        aria-pressed={on}
        onClick={() =>
          change(on ? value.filter((v) => v !== s) : [...value, s])
        }
      >
        <Brand s={s} />
        {s}
        {canRequest && providers.includes(s) && (
          <span
            aria-hidden="true"
            title="Direct topic search"
            className="topicBeacon"
          />
        )}
        {on ? <Check /> : <Plus />}
      </button>
    );
  }
  const group = canRequest ? "No posts yet" : "For future imports";
  const future = sources.filter((s) => !imported.includes(s));
  const showSearch = expanded || imported.length > 6;
  const current = imported.filter(matches);
  const later =
    needle || expanded
      ? future.filter(matches)
      : future.slice(0, future.length === 4 ? 4 : 3);
  return (
    <div className="sourcePicker">
      <div className="sourceSummary">
        <span aria-live="polite">
          {value.length} of {sources.length} selected
        </span>
        {(!all ||
          (imported.length > 0 && imported.length < sources.length)) && (
          <button
            type="button"
            onClick={() => change(all ? [...imported] : [...sources])}
          >
            {all ? "Library only" : "Select all"}
          </button>
        )}
      </div>
      {canRequest && providers.length > 0 && (
        <p className="sourceKey">
          <span className="topicBeacon" /> Keyword search
          {!providers.includes("YouTube") && " · YouTube uses channel feeds"}
        </p>
      )}
      {showSearch && (
        <label className="sourceFind">
          <Search aria-hidden="true" />
          <input
            type="search"
            aria-label="Find a source"
            placeholder="Find a source"
            value={query}
            onChange={(e) => find(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
          />
        </label>
      )}
      {current.length > 0 && (
        <div role="group" aria-label="In the library">
          <strong>In the library</strong>
          <div>{current.map(chip)}</div>
        </div>
      )}
      {later.length > 0 &&
        (!compact || expanded || !imported.length || needle) && (
          <div role="group" aria-label={group}>
            <strong>{group}</strong>
            <p>
              {canRequest
                ? "A dot marks sources with keyword search."
                : canRequest === false
                  ? "Imports are paused in this view."
                  : "Sign in to request missing posts."}
            </p>
            <div>{later.map(chip)}</div>
          </div>
        )}
      {needle && !current.length && !later.length && (
        <p role="status">No sources found.</p>
      )}
      {(future.length > 4 || (compact && future.length > 0)) && (
        <button
          type="button"
          className="sourceExpand"
          aria-expanded={expanded}
          onClick={() => {
            open(!expanded);
            find("");
          }}
        >
          {expanded
            ? "Show fewer sources"
            : compact && imported.length
              ? group + " (" + future.length + ")"
              : "Browse all " + sources.length + " sources"}{" "}
          <ChevronDown aria-hidden="true" />
        </button>
      )}
      {showIssue && !selectionValid(value, imported, canRequest) && (
        <small role="status">
          {imported.length && !canRequest
            ? "Keep at least one source from the library."
            : "Select a source."}
        </small>
      )}
    </div>
  );
}
