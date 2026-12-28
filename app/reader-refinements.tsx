import { X, ChevronDown } from "lucide-react";
import { defaultHomeHours, type PostAge, type Pref } from "../lib/model";
import { ages } from "./feed-tuning";
import { languageName } from "./language-picker";

type Actions = {
  source: string;
  age: PostAge;
  prefs: Pref;
  disabled: boolean;
  allSources: () => void;
  update: (
    change: Pick<Partial<Pref>, "language" | "homeHours" | "qualityOnly">,
  ) => void;
};

// Only the non-default constraints need their own way out. Clearing one
// never resets the reader's other choices or the definition of a feed.
export function ActiveFilters({
  source,
  age,
  prefs,
  disabled,
  allSources,
  update,
  sort,
  ranked,
  empty,
  samples,
}: Actions & {
  sort: string;
  ranked: () => void;
  empty: boolean;
  samples: boolean;
}) {
  const defaults = samples ? 0 : defaultHomeHours;
  const choices: [string, string, () => void][] = [];
  if (source !== "All")
    choices.push([source, "Clear source filter", allSources]);
  if (prefs.language && prefs.language !== "all")
    choices.push([
      languageName(prefs.language),
      "Clear language filter",
      () => update({ language: "all" }),
    ]);
  if (age !== defaults)
    choices.push([
      ages[age],
      "Reset date filter",
      () => update({ homeHours: defaults }),
    ]);
  if (sort !== "personal")
    choices.push([
      sort === "latest" ? "Latest" : "On topic",
      "Return to ranked order",
      ranked,
    ]);
  if (prefs.qualityOnly)
    choices.push([
      "Quality filter",
      "Turn off quality filter",
      () => update({ qualityOnly: false }),
    ]);
  // The empty state already provides this exact action.
  if (
    !choices.length ||
    (empty && choices.length === 1 && (source !== "All" || prefs.qualityOnly))
  )
    return null;
  return (
    <div className="readerFilters" role="group" aria-label="Active filters">
      {choices.map(([text, label, action]) => (
        <button
          key={label}
          disabled={disabled}
          aria-label={label + " · " + text}
          onClick={action}
        >
          <span>{text}</span>
          <X aria-hidden />
        </button>
      ))}
    </div>
  );
}

export function FeedBoundary({
  source,
  age,
  prefs,
  disabled,
  allSources,
  update,
  count,
  edit,
  review,
  beyond,
  more,
  checking,
  limitedVideo,
}: Actions & {
  count: number;
  edit: () => void;
  review?: { action: () => void; label: string };
  beyond?: () => void;
  more?: { action: () => void; label: string };
  checking?: boolean;
  limitedVideo: boolean;
}) {
  const topics = prefs.paused ? [] : prefs.interests;
  const sourceOnly = source !== "All";
  const when =
    age === 0
      ? ""
      : age === 24
        ? " in the last 24 hours"
        : " in the last " + age / 24 + " days";
  const where = sourceOnly ? " on " + source : "";
  const title = checking
    ? "Looking for posts…"
    : count
      ? count + (count === 1 ? " match" : " matches") + when
      : "No matches" + where;
  const detail = topics.length ? topics.join(", ") : "";
  const actions: [string, () => void][] = [];
  if (sourceOnly) actions.push(["Show all sources", allSources]);
  if (prefs.qualityOnly)
    actions.push([
      "Turn off quality filter",
      () => update({ qualityOnly: false }),
    ]);
  if (more) actions.push([more.label, more.action]);
  if (!count && !checking) actions.push(["Edit topics", edit]);
  if (age) actions.push(["Show older posts", () => update({ homeHours: 0 })]);
  if (review && !checking) actions.push([review.label, review.action]);
  if (beyond) actions.push(["Browse other posts", beyond]);
  if (count && !actions.length && !checking)
    actions.push(["Edit topics", edit]);
  const render = ([label, action]: [string, () => void], i: number) => (
    <button
      key={label}
      className={
        action === beyond
          ? "browseBeyond"
          : i === 0 && !count
            ? "mainAction"
            : undefined
      }
      disabled={disabled}
      onClick={action}
    >
      {label}
    </button>
  );
  const showAll = actions.length <= 2;
  return (
    <section
      className="feedBoundary"
      data-empty={!count}
      aria-label={count ? "End of matches" : "Feed results"}
    >
      <div role="status">
        <h2>{title}</h2>
        {!count && (
          <p dir="auto">
            {detail || "All topics"} · {ages[age]}
          </p>
        )}
        {limitedVideo && !checking && (
          <p>Only videos from known channels are available.</p>
        )}
      </div>
      <div className="boundaryActions">
        {showAll ? (
          actions.map(render)
        ) : (
          <>
            {render(actions[0], 0)}
            <details>
              <summary>
                More options <ChevronDown aria-hidden />
              </summary>
              {actions.slice(1).map((a, i) => render(a, i + 1))}
            </details>
          </>
        )}
      </div>
    </section>
  );
}
