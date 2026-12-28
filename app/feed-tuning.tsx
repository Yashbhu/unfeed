import { useMemo, useRef, useState } from "react";
import { CalendarDays, Plus, X, ChevronDown } from "lucide-react";
import type { State } from "./home";
import type { PostAge, Pref } from "../lib/model";
import { tagIndex } from "../lib/tag-ideas";
import { addTopics } from "../lib/tour";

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
  starters = [],
  data,
  prefs,
  change,
  raw,
  write,
}: {
  starters?: string[];
  data: State;
  prefs: Pref;
  change: (next: Pref) => void;
  raw: string;
  write: (s: string) => void;
}) {
  const suggest = useMemo(
    () =>
      tagIndex(
        data.items.map((r) => r.post),
        data.algos.map((a) => a.config.topics),
      ),
    [data.items, data.algos],
  );
  const input = useRef<HTMLInputElement>(null);
  const topics = prefs.interests;
  const [cleared, remember] = useState<{ topics: string[]; raw: string }>();
  const undoable = cleared && topics.length === 0 && !raw;
  const seed = raw.trim() || topics.at(-1) || "";
  const ideas = useMemo(
    () =>
      !seed && starters.length
        ? starters
            .filter(
              (t) =>
                !prefs.muted.some((m) => m.toLowerCase() === t.toLowerCase()),
            )
            .slice(0, 4)
        : suggest(seed, topics, prefs.muted),
    [suggest, seed, topics, prefs.muted, starters],
  );
  function commit(text: string, remaining = "") {
    const result = addTopics(topics, text);
    if (!result.topics) return false;
    remember(undefined);
    change({ ...prefs, interests: result.topics });
    write(remaining);
    return true;
  }
  function type(s: string) {
    remember(undefined);
    const i = Math.max(s.lastIndexOf(","), s.lastIndexOf("，"));
    if (i >= 0 && commit(s.slice(0, i), s.slice(i + 1).trimStart())) return;
    write(s);
  }
  const draft = addTopics(topics, raw);
  return (
    <section className="pickTopics">
      <div className="fieldTitle">
        <label htmlFor="topicWord">Topics</label>
        {topics.length > 1 && (
          <button
            type="button"
            className="editList"
            onClick={() => {
              remember({ topics, raw });
              change({ ...prefs, interests: [] });
              write("");
            }}
          >
            Clear topics
          </button>
        )}
        {undoable && (
          <button
            className="editList"
            type="button"
            onClick={() => {
              change({ ...prefs, interests: cleared.topics });
              write(cleared.raw);
              remember(undefined);
            }}
          >
            Undo clear
          </button>
        )}
        <span>{draft.topics?.length ?? topics.length}/8</span>
      </div>
      {!!topics.length && (
        <div className="pickedTags">
          {topics.map((term, i) => (
            <button
              type="button"
              key={term + i}
              aria-label={"Remove " + term}
              onClick={() =>
                change({
                  ...prefs,
                  interests: topics.filter((_, j) => j !== i),
                })
              }
            >
              {term}
              <X />
            </button>
          ))}
        </div>
      )}
      <div className="topicWord">
        <input
          id="topicWord"
          name="topic"
          aria-invalid={!!draft.error}
          aria-describedby={draft.error ? "preferenceIssue" : undefined}
          ref={input}
          value={raw}
          placeholder={
            topics.length >= 8
              ? "Remove a topic to add another"
              : "Add a topic…"
          }
          autoComplete="off"
          enterKeyHint="done"
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter") {
              e.preventDefault();
              commit(raw);
            }
            if (e.key === "Backspace" && !raw && topics.length) {
              e.preventDefault();
              write(topics.at(-1)!);
              change({ ...prefs, interests: topics.slice(0, -1) });
            }
          }}
        />
        <button
          type="button"
          aria-label="Add topic"
          disabled={!raw.trim() || !!draft.error}
          onClick={() => {
            commit(raw);
            input.current?.focus();
          }}
        >
          <Plus />
        </button>
      </div>
      {topics.length < 8 && !!ideas.length && (
        <div
          className="tagIdeas"
          role="group"
          aria-label={seed ? "Related topics" : "Suggested topics"}
        >
          {ideas.map((t) => {
            const completion =
              raw.trim() &&
              t.toLowerCase().startsWith(raw.trim().toLowerCase());
            const value = completion ? t : [raw, t].filter(Boolean).join(",");
            return (
              <button
                type="button"
                key={t}
                aria-label={"Add " + t}
                disabled={!!addTopics(topics, value).error}
                onClick={() => commit(value)}
              >
                <Plus />
                {t}
              </button>
            );
          })}
        </div>
      )}
      {prefs.paused && (
        <p>Personalization is paused. Resume in your profile to use topics.</p>
      )}
    </section>
  );
}
