import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BookmarkPlus, X } from "lucide-react";
import { api } from "../client-api";
import { TopicSearch } from "../source-picker";
import { base } from "../../lib/model";
import { feedPath } from "../../lib/public-pages";
import { type Source } from "../../lib/platforms";
import type { PickPost } from "../../lib/twin-library";
import {
  mixVariety,
  keyOf,
  mixLimit,
  mixProfile,
  type Taste,
} from "../../lib/twins";
import type { FeedRun } from "../../lib/feed-run";
import { feedTopics } from "../../lib/twin-deal";
import { Thumb } from "./duel";
import { TopicIcon } from "./topics";

export function MixSummary({ picks }: { picks: string[] }) {
  const { groups } = mixProfile(picks);
  return (
    <div className="tdSummary">
      <div className="tdStrip" aria-hidden="true">
        {groups.map((g) => (
          <i
            key={g.label}
            style={{ background: g.color, flex: g.terms.length }}
          />
        ))}
      </div>
      <div className="tdChips">
        {groups.flatMap((g) =>
          g.terms.map((t) => (
            <span key={t} title={g.label}>
              <TopicIcon tag={t} />
              {t}
            </span>
          )),
        )}
      </div>
    </div>
  );
}
function Keep({
  picks,
  friend,
  platforms,
  topicProviders,
  diversity,
  saved,
  setSaved,
}: {
  diversity: number;
  saved?: string;
  setSaved: (id: string) => void;
  picks: string[];
  friend?: string[];
  platforms: Source[];
  topicProviders: Source[] | null;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  const [lookup, enableLookup] = useState(false);
  const [busy, working] = useState(false);
  const [error, fail] = useState(false);
  const [name, rename] = useState(
    friend ? "Our Scrollmates mix" : mixProfile(picks).title.slice(0, 50),
  );
  const [chosen, select] = useState(() => feedTopics(picks, friend));
  const available = [
    ...new Map(
      [...picks, ...(friend ?? [])].map((t) => [keyOf(t), t]),
    ).values(),
  ];
  async function save() {
    if (busy || !name.trim() || !chosen.length) return;
    working(true);
    fail(false);
    try {
      const result = await api({
        op: "save",
        publish: false,
        config: {
          ...base,
          topicSearch: !!topicProviders && lookup,
          topics: chosen,
          sources: platforms,
          diversity,
          name: name.trim(),
          description: friend
            ? "A shared mix from Scrollmates."
            : "My Scrollmates picks.",
        },
      });
      setSaved(result.id);
      dialog.current?.close();
    } catch {
      fail(true);
    } finally {
      working(false);
    }
  }
  return saved ? (
    <a className="tdSave" href={feedPath(saved)}>
      Open saved feed <ArrowUpRight />
    </a>
  ) : (
    <>
      <button className="tdSave" onClick={() => dialog.current?.showModal()}>
        <BookmarkPlus /> Save feed
      </button>
      <dialog
        className="ttDialog tdConfirm"
        ref={dialog}
        aria-labelledby="tdKeepTitle"
      >
        <article>
          <button
            className="ttQuiet"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
          <h2 id="tdKeepTitle">Keep this feed</h2>
          <p>Private in your library. Guests can return in this browser.</p>
          <label>
            Feed name
            <input
              maxLength={55}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          <p>Include up to {mixLimit} interests</p>
          <nav className="ttSwitch" aria-label="Interests to save">
            {available.map((t) => (
              <button
                key={t}
                aria-pressed={chosen.includes(t)}
                disabled={chosen.length === mixLimit && !chosen.includes(t)}
                onClick={() =>
                  select(
                    chosen.includes(t)
                      ? chosen.filter((k) => k !== t)
                      : [...chosen, t],
                  )
                }
              >
                {t}
              </button>
            ))}
          </nav>
          {topicProviders && (
            <>
              <TopicSearch
                providers={topicProviders}
                selected={platforms}
                enabled={lookup}
                onChange={enableLookup}
              />
              {lookup && (
                <small>
                  Unfeed checks the shared library first. Mindcase can fill
                  eligible gaps within the import budget.
                </small>
              )}
            </>
          )}
          {error && (
            <p role="alert">Couldn’t save your feed. Please try again.</p>
          )}
          <button
            className="ttMain"
            disabled={busy || !name.trim() || !chosen.length}
            onClick={save}
          >
            {busy ? "Saving…" : "Save privately"}
          </button>
        </article>
      </dialog>
    </>
  );
}

type Props = { mine: Taste; other?: Taste; run?: FeedRun };
export function ResultFeed({ mine, other, run }: Props) {
  const [view, switchView] = useState(0);
  const picks = view === 2 && other ? other.picks : mine.picks;
  const friend = view === 0 ? other?.picks : undefined;
  type Result = {
    posts: PickPost[];
    platforms: Source[];
    topicProviders: Source[] | null;
  };
  const diversity = mixVariety(
    view === 2 ? other?.habits : mine.habits,
    view === 0 ? other?.habits : undefined,
  );
  const [pages, store] = useState<Record<number, Result>>({});
  const [saved, remember] = useState<Record<number, string>>({});
  const data = pages[view];
  const [failed, fail] = useState(false);
  const [revision, retry] = useState(0);
  const [take, extend] = useState(6);
  useEffect(() => {
    if (data) return;
    const controller = new AbortController();
    api({ op: "twinMix", picks, friend, diversity }, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        store((prev) => ({ ...prev, [view]: res }));
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [view, picks, friend, revision, data, diversity]);

  // The main action is delivering a personalized feed. All rows have verified
  // imports. Attribute individual posts separately from measuring completion.
  useEffect(() => {
    if (view === 0 && data?.posts.length)
      run?.result(false, Math.min(take, data.posts.length));
  }, [view, data, run, take]);
  const common = new Set(friend?.map(keyOf));
  return (
    <section className="tdFeed" aria-label="Ranked posts" id="twins-feed">
      <div className="tdFeedTop">
        <h2>{other ? "Swap feeds" : "Your feed"}</h2>
        {!!data?.platforms.length && (
          <Keep
            key={view}
            picks={picks}
            friend={friend}
            saved={saved[view]}
            setSaved={(id) => remember((prev) => ({ ...prev, [view]: id }))}
            platforms={data.platforms}
            topicProviders={data.topicProviders}
            diversity={diversity}
          />
        )}
      </div>
      {other && (
        <nav className="ttSwitch" aria-label="Choose a feed">
          {[
            "Our mix",
            mine.name || "My picks",
            other.name || "Their picks",
          ].map((label, i) => (
            <button
              key={i}
              aria-pressed={i === view}
              onClick={() => {
                if (i !== view) {
                  fail(false);
                  extend(6);
                  switchView(i);
                }
              }}
            >
              {label}
            </button>
          ))}
        </nav>
      )}
      <div role="status">
        {failed ? (
          <p>
            Couldn’t reach the library.{" "}
            <button
              className="ttQuiet"
              onClick={() => {
                fail(false);
                retry((n) => n + 1);
              }}
            >
              Try again
            </button>
          </p>
        ) : !data ? (
          "Finding matches in the library…"
        ) : !data.posts.length ? (
          "No library posts match these interests yet. Your card is ready to share."
        ) : null}
      </div>
      {data && (
        <div className="tdStream">
          {data.posts.slice(0, take).map((p) => (
            <a key={p.url} href={p.url} target="_blank" rel="noreferrer">
              <Thumb post={p} link />
              <span className="tdByline">
                {p.source} · {p.author} <ArrowUpRight />
              </span>
              <strong dir="auto">{p.title}</strong>
              <small>
                {common.has(keyOf(p.topic)) &&
                picks.some((t) => keyOf(t) === keyOf(p.topic))
                  ? "Both picked "
                  : "From "}
                {p.topic}
                {p.mindcase ? " · via Mindcase" : ""}
              </small>
            </a>
          ))}
        </div>
      )}
      {data && data.posts.length > take && (
        <button className="ttQuiet" onClick={() => extend(take + 6)}>
          Show more posts
        </button>
      )}
    </section>
  );
}
