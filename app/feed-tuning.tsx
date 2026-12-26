import { useMemo } from "react";
import { CalendarDays, Check, ChevronDown, Plus } from "lucide-react";
import type { State } from "./home";
import type { PostAge, Pref } from "../lib/model";
import { suggestions } from "../lib/suggestions";
import { orbitTopics, starterTopics } from "../lib/tour";
import { Terms } from "./terms";

export const ages: Record<PostAge, string> = {
  24: "Last 24 hours",
  168: "Last 7 days",
  720: "Last 30 days",
  0: "All time",
};

export function AgePicker({
  value,
  choose,
  disabled,
  compact = false,
}: {
  value: PostAge;
  choose: (age: PostAge) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <label className={compact ? "languagePicker agePicker" : "ageField"}>
      {compact ? (
        <>
          <CalendarDays aria-hidden />
          <span aria-hidden>{ages[value]}</span>
          <ChevronDown aria-hidden />
        </>
      ) : (
        "Post age"
      )}
      <select
        value={value}
        aria-label="Post age"
        disabled={disabled}
        onChange={(e) => choose(Number(e.target.value) as PostAge)}
      >
        {([24, 168, 720, 0] as const).map((age) => (
          <option key={age} value={age}>
            {ages[age]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function TuneTopics({
  data,
  prefs,
  change,
}: {
  data: State;
  prefs: Pref;
  change: (next: Pref) => void;
}) {
  const ideas = useMemo(() => {
    // Only suggest words with an example in the current reader. Keep the
    // suggestions stable while the user adds, types or removes topics.
    const entries = data.items.slice(0, 60).map(({ post }) => ({
      ...post,
      excerpt: [post.title, post.body].join(" ").slice(0, 600),
    }));
    const terms = [
      ...suggestions(data),
      ...orbitTopics(data.algos, entries, data.day),
    ];
    const muted = new Set(data.prefs.muted.map((t) => t.toLowerCase()));
    // Keep saved custom topics removable even if today's feed has no matches.
    const saved = data.prefs.paused ? [] : data.prefs.interests;
    const known = new Set(saved.map((t) => t.toLowerCase()));
    const fresh = starterTopics(terms.slice(0, 64), entries).filter(
      (t) => !muted.has(t.toLowerCase()) && !known.has(t.toLowerCase()),
    );
    return [...saved, ...fresh.slice(0, Math.max(0, 6 - saved.length))];
  }, [data]);
  const topics = prefs.interests;
  const pick = (interests: string[]) => change({ ...prefs, interests });
  return (
    <>
      <p>
        {prefs.paused
          ? "Personalization is paused. Resume in your profile to use topics."
          : topics.length
            ? "Tap a checked topic to remove it."
            : "Pick topics or type your own below."}
      </p>
      {!!ideas.length && (
        <div
          className="topicIdeas"
          role="group"
          aria-label="Your topics and suggestions"
        >
          {ideas.map((term) => {
            const matches = (t: string) =>
              t.toLowerCase() === term.toLowerCase();
            const selected = topics.some(matches);
            const Icon = selected ? Check : Plus;
            return (
              <button
                key={term}
                type="button"
                aria-pressed={selected}
                disabled={!selected && topics.length >= 8}
                onClick={() =>
                  pick(
                    selected
                      ? topics.filter((t) => !matches(t))
                      : [...topics, term],
                  )
                }
              >
                <Icon aria-hidden />
                {term}
              </button>
            );
          })}
        </div>
      )}
      <Terms name="Topics" values={topics} change={pick} />
      <small>{topics.length} of 8 topics</small>
      <details className="tuneMutes">
        <summary>
          Hide words or authors{" "}
          {prefs.muted.length ? "(" + prefs.muted.length + ")" : ""}
          <ChevronDown aria-hidden />
        </summary>
        <Terms
          name="Mute words or authors"
          values={prefs.muted}
          change={(muted) => change({ ...prefs, muted })}
        />
        <small>Separate up to 12 words or names with commas.</small>
      </details>
    </>
  );
}
