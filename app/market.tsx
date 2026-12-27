import type { PostLookup } from "./use-post-lookup";
import { useIndex } from "./use-index";
import {
  Suspense,
  use,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Shuffle,
  GitFork,
  Plus,
  Search,
  ExternalLink,
  Users,
  X,
} from "lucide-react";
import type { Algo, Theme } from "../lib/model";
import { Mascot } from "./decals";
import { discover, sections, type Section, type Entry } from "../lib/discovery";
import { FeedArt } from "./feed-art";
import {
  marketOrders,
  marketFeeds,
  suggestedFeeds,
  curatorName,
  type MarketOrder,
} from "../lib/market";
import { type Source } from "../lib/content";
import { Brand } from "./source-picker";
import { api } from "./client-api";
import { Recipe } from "./recipe";
import { storeView, loadView } from "./memory";
import { z } from "zod";
import { dailyOrder } from "../lib/tour";

type Picked = {
  id: string;
  source: Source;
  author: string;
  text: string;
  url: string;
};
export type Sample = {
  samples: boolean;
  total: number;
  picks: Picked[] | null;
  revision: number;
};
export type PreviewSeed = {
  id: string;
  revision: number;
  result: Promise<Sample | null>;
};
type Props = {
  findPosts?: PostLookup;
  seed?: PreviewSeed;
  interests?: string[];
  day?: number;
  character: Theme["character"];
  entries: Entry[];
  algos: Algo[];
  imported: Source[];
  search: string;
  filter: string;
  searchFor: (text: string) => void;
  filterBy: (source: string) => void;
  go: (page: string, id?: string) => void;
  create: (term: string, source?: Source) => void;
  follow: (a: Algo) => ReactNode;
  remix: (a: Algo) => void;
  edit: (a: Algo) => void;
  memoryKey: string;
  samples: boolean;
  loading: boolean;
};
const prefs = z.object({
  tab: z.enum(sections).default("Feeds"),
  order: z.enum(marketOrders),
  selection: z.string(),
});
function Sleeve({ a }: { a: Algo }) {
  return (
    <span className="sleeve" aria-hidden="true">
      {!a.collection && <i />}
      <FeedArt feed={a} />
    </span>
  );
}
function Preview({
  initial,
  pending,
  a,
  go,
  follow,
  remix,
  edit,
  close,
  rules,
  show,
}: {
  initial?: Sample;
  pending?: boolean;
  a: Algo;
  rules: boolean;
  show: (v: boolean) => void;
  close?: () => void;
} & Pick<Props, "go" | "follow" | "remix" | "edit">) {
  const [result, set] = useState<Sample | undefined>(initial);
  const [failure, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (pending || initial) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api({ op: "read", showcase: true, id: a.id }, controller.signal)
        .then((r: Sample) => {
          if (!controller.signal.aborted) set(r);
        })
        .catch(() => {
          if (!controller.signal.aborted) fail(true);
        });
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [a.id, a.revision, attempt, initial, pending]);
  const stale = result && (!result.picks || result.revision !== a.revision);
  return (
    <div className="marketPreview">
      <div className="sleeveArt" data-tile={a.config.art % 4}>
        <FeedArt feed={a} />
        {close && (
          <button
            className="closePeek"
            onClick={close}
            aria-label="Close preview"
          >
            <X />
          </button>
        )}
      </div>
      <div className="peekBody">
        <div className="peekCredit">
          {curatorName(a)}
          {a.parent ? " · Remix" : ""}
          {a.followers > 0
            ? " · " +
              a.followers +
              (a.followers === 1 ? " follower" : " followers")
            : ""}
        </div>
        <h2>{a.config.name}</h2>
        {a.config.description && !a.collection && <p>{a.config.description}</p>}
        <div className="peekActions">
          <button className="readMix" onClick={() => go("Feed", a.id)}>
            Open feed <ArrowRight />
          </button>
          {a.mine ? <button onClick={() => edit(a)}>Edit</button> : follow(a)}
          <button onClick={() => remix(a)}>
            <GitFork />
            Remix
          </button>
        </div>
        <div className="peekTabs" role="group" aria-label="Feed preview">
          <button aria-pressed={!rules} onClick={() => show(false)}>
            Posts
            {result?.picks && !stale
              ? " (" + result.total + (result.total === 60 ? "+" : "") + ")"
              : ""}
          </button>
          <button aria-pressed={rules} onClick={() => show(true)}>
            Algorithm
          </button>
        </div>
        {rules ? (
          <Recipe c={a.config} />
        ) : (
          <div className="picksList" aria-live="polite">
            {failure ? (
              <p>
                Preview unavailable.{" "}
                <button
                  onClick={() => {
                    fail(false);
                    retry((n) => n + 1);
                  }}
                >
                  Retry
                </button>
              </p>
            ) : stale ? (
              <p>
                This feed changed.{" "}
                <button onClick={() => go("Feed", a.id)}>
                  View current feed
                </button>
              </p>
            ) : !result ? (
              <p>Loading posts…</p>
            ) : (
              <>
                {result.samples && (
                  <small>Sample posts · Offline library</small>
                )}
                {result.picks?.map((p) => (
                  <a
                    className="postPick"
                    key={p.id}
                    href={p.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Brand s={p.source} />
                    <span>
                      <b>{p.author}</b>
                      <span>{p.text}</span>
                    </span>
                    <ArrowUpRight />
                  </a>
                ))}
                {!result.total ? (
                  <p>
                    No matching posts yet. Remix this feed to broaden its rules.
                  </p>
                ) : (
                  <small>
                    Preview uses the creator’s rules. Your preferences apply
                    when you open the feed.
                  </small>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
function StreamedPreview({
  result,
  ...props
}: React.ComponentProps<typeof Preview> & { result: PreviewSeed["result"] }) {
  const initial = use(result);
  return <Preview {...props} initial={initial ?? undefined} />;
}

export function Market(props: Props) {
  const {
    algos,
    imported,
    search,
    filter,
    filterBy,
    searchFor,
    create,
    go,
    memoryKey,
  } = props;
  const [tab, switchTo] = useState<Section>("Feeds");
  const [stayOnFeeds, keepFeeds] = useState(false);
  const [limit, expand] = useState(24);
  const [order, orderBy] = useState<MarketOrder>("Suggested");
  const [rules, show] = useState(false);
  const [selection, select] = useState("");
  const [ready, init] = useState(false);
  const [sheet, openSheet] = useState(false);
  const [narrow, resize] = useState<boolean>();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLDivElement>(null);
  function replayPeek() {
    // Reuse the mounted face so tracking and the hands stay put. Reduced
    // motion removes the animation entirely, leaving nothing to replay.
    for (const animation of title.current?.getAnimations?.({ subtree: true }) ??
      []) {
      if (
        "animationName" in animation &&
        animation.animationName === "discoverPeek"
      ) {
        animation.currentTime = 0;
        animation.play();
      }
    }
  }
  useEffect(() => {
    const saved = loadView(memoryKey, prefs);
    if (saved) {
      switchTo(saved.tab);
      orderBy(saved.order);
      select(saved.selection);
    }
    init(true);
    const query = matchMedia("(max-width: 820px)");
    function sync() {
      resize(query.matches);
      if (!query.matches) openSheet(false);
    }
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, [memoryKey]);
  useEffect(() => {
    if (ready) storeView(memoryKey, { order, selection, tab });
  }, [ready, memoryKey, order, selection, tab]);
  const platforms = imported;
  const source = platforms.find((s) => s === filter);
  const list = marketFeeds(algos, search, source ?? "All", order);
  const matches =
    order === "Suggested"
      ? suggestedFeeds(list, props.interests ?? [], imported, props.day ?? 0)
      : order === "Community first" && !search.trim()
        ? [
            ...list.filter((a) => !a.collection),
            ...dailyOrder(
              list.filter((a) => a.collection),
              props.day ?? 0,
              14,
            ),
          ]
        : list;
  const { entries, status, pending, check } = useIndex(
    props.entries,
    search,
    !!props.samples,
    props.findPosts,
    source,
  );
  const directory = discover(
    [],
    source ? entries.filter((p) => p.source === source) : entries,
    search,
  );
  const counts = {
    Feeds: matches.length,
    Creators: directory.Creators.length,
    Communities: directory.Communities.length,
    Posts: directory.Posts.length,
  };
  const term = search.trim();
  const thin = !pending && counts.Posts > 0 && counts.Posts < 8 && check.review;
  const lookup = !pending && !counts.Posts && check.label;
  const checkSources = () =>
    check.run(() => {
      switchTo("Posts");
      expand(24);
      openSheet(false);
    });
  const hasIndex =
    !props.samples && (!!entries.length || props.loading || !!term);
  // Don't strand a search on an empty Feeds tab when the posts exist.
  // A deliberate tab choice still wins, and clearing restores the saved tab.
  const section = !hasIndex
    ? "Feeds"
    : tab === "Feeds" && !stayOnFeeds && term && !matches.length && counts.Posts
      ? "Posts"
      : tab;
  const filtered = section !== "Feeds";
  const other =
    section !== "Posts" && counts.Posts
      ? "Posts"
      : sections.find((k) => k !== section && counts[k]);
  const post = (entry: Entry) => (
    <a
      className="resultPost"
      key={entry.id}
      href={entry.url}
      target="_blank"
      rel="noreferrer"
    >
      <Brand s={entry.source} />
      <span>
        <b>{entry.community || entry.author}</b>
        {entry.excerpt || "Read original"}
      </span>
      <ExternalLink />
    </a>
  );
  const chosen = matches.find((a) => a.id === selection) ?? matches[0];
  useEffect(() => {
    const d = dialog.current;
    if (!sheet || !d || !chosen) return;
    if (!d.open) d.showModal();
    return () => d.close();
  }, [sheet, chosen?.id]);
  function closePreview() {
    openSheet(false);
    replayPeek();
  }
  // Discard the server seed permanently when the reader switches feeds.
  const [seed, clearSeed] = useState(props.seed);
  const seeded =
    chosen &&
    seed &&
    props.seed === seed &&
    seed.id === chosen.id &&
    seed.revision === chosen.revision;
  useEffect(() => {
    if (seed && (!seeded || narrow || filtered)) clearSeed(undefined);
  }, [seed, seeded, narrow, filtered]);
  const previewProps = chosen && {
    a: chosen,
    rules,
    show,
    go,
    follow: props.follow,
    remix: props.remix,
    edit: props.edit,
    close: narrow ? closePreview : undefined,
  };
  const detail = previewProps && (
    <Suspense
      key={chosen.id + ":" + chosen.revision}
      fallback={<Preview {...previewProps} pending />}
    >
      {seeded ? (
        <StreamedPreview {...previewProps} result={seed.result} />
      ) : (
        <Preview {...previewProps} pending={!ready} />
      )}
    </Suspense>
  );
  return (
    <section className="market" data-results={filtered} aria-label="Discover">
      <div className="marketList">
        <div className="marketTitle" ref={title}>
          <Mascot look={props.character} mini />
          <h1>
            Discover<span> {section.toLowerCase()}</span>
          </h1>
          {section === "Feeds" && matches.length > 1 && (
            <button
              className="rollFeed"
              onClick={() => {
                const other = matches.filter((a) => a.id !== chosen?.id);
                const feed = other[Math.floor(Math.random() * other.length)];
                select(feed.id);
                show(false);
                if (narrow) openSheet(true);
                else replayPeek();
              }}
            >
              <Shuffle />
              Shuffle
            </button>
          )}
        </div>
        <label className="findMix">
          <Search />
          <input
            type="search"
            aria-label="Search Discover"
            maxLength={80}
            name="market"
            autoComplete="off"
            placeholder="Search Discover"
            value={search}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing || e.repeat)
                return;
              if (!counts.Posts && check.enter) void checkSources();
              else if (counts.Posts) switchTo("Posts");
            }}
            onChange={(e) => {
              keepFeeds(false);
              expand(24);
              searchFor(e.target.value);
            }}
          />
        </label>
        {status && <small role="status">{status}</small>}
        {!counts.Posts && (check.enter || !pending) && check.hint && (
          <small>{check.hint}</small>
        )}
        {hasIndex && (
          <div className="discoveryTabs" role="group" aria-label="Browse by">
            {sections.map((key) => (
              <button
                key={key}
                aria-pressed={section === key}
                onClick={() => {
                  keepFeeds(key === "Feeds");
                  switchTo(key);
                  expand(24);
                  openSheet(false);
                }}
              >
                {key}
              </button>
            ))}
          </div>
        )}
        <div className="marketFilters">
          <div role="group" aria-label="Source">
            {["All", ...platforms].map((s) => (
              <button
                key={s}
                aria-pressed={(source ?? "All") === s}
                onClick={() => {
                  keepFeeds(false);
                  expand(24);
                  filterBy(s);
                }}
              >
                {s}
              </button>
            ))}
          </div>
          {!filtered && (
            <select
              aria-label="Sort feeds"
              value={order}
              onChange={(e) => orderBy(e.target.value as MarketOrder)}
            >
              {marketOrders.map((label) => (
                <option key={label}>{label}</option>
              ))}
            </select>
          )}
        </div>
        {!!term && !props.samples && !pending && (
          <div className="topicShortfall">
            {section !== "Posts" && counts.Posts > 0 ? (
              <button
                onClick={() => {
                  switchTo("Posts");
                  expand(24);
                  openSheet(false);
                }}
              >
                See {counts.Posts} matching{" "}
                {counts.Posts === 1 ? "post" : "posts"}
              </button>
            ) : (
              <span>
                {counts.Posts} {counts.Posts === 1 ? "post" : "posts"} in the
                shared library
              </span>
            )}
            {thin && (
              <button onClick={thin.open}>
                {thin.label}
                <ArrowRight />
              </button>
            )}
            {lookup && (
              <button onClick={checkSources}>
                {lookup}
                <ArrowRight />
              </button>
            )}
            {section === "Posts" && source && !counts.Posts && (
              <button onClick={() => create(term.slice(0, 50), source)}>
                Make a {source} feed
              </button>
            )}
          </div>
        )}
        {filtered ? (
          <div className="matchedPosts" key={section + source + search}>
            {section === "Creators" && (
              <button className="findCurators" onClick={() => go("People")}>
                <Users />
                View Unfeed curators <ArrowRight />
              </button>
            )}
            {section === "Posts"
              ? directory.Posts.slice(0, limit).map(post)
              : directory[section].slice(0, limit).map((group) => (
                  <details key={group.id}>
                    <summary>
                      <Brand s={group.source} />
                      <span>{group.label}</span>
                      <small>
                        {group.posts.length}{" "}
                        {group.posts.length === 1 ? "post" : "posts"}
                      </small>
                      <ChevronRight />
                    </summary>
                    {group.posts.map(post)}
                  </details>
                ))}
            {counts[section] > limit && (
              <button
                className="moreResults"
                onClick={() => expand((n) => n + 24)}
              >
                Show more
              </button>
            )}
            {!pending && !counts[section] && (
              <div className="marketNone">
                <h2>
                  {props.loading
                    ? "Loading…"
                    : "No matching " + section.toLowerCase()}
                </h2>
                {(!!search || !!source) && (
                  <button
                    onClick={() => {
                      searchFor("");
                      filterBy("All");
                    }}
                  >
                    Clear filters
                  </button>
                )}
                {other && other !== "Posts" && (
                  <button onClick={() => switchTo(other)}>
                    See {counts[other]} {other.toLowerCase()}
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            {order === "Suggested" && !search.trim() && matches.length > 0 && (
              <div className="matchReason">
                <b>
                  {matches.length} {matches.length === 1 ? "feed" : "feeds"}
                </b>
                <span>
                  {props.interests?.length
                    ? "Your interests and available sources"
                    : "Topics found in recent posts"}
                </span>
              </div>
            )}
            {props.samples && <p>Sample library · No live data</p>}
            {search.trim() && (
              <button
                className="makeQuery"
                onClick={() => create(search.trim().slice(0, 50), source)}
              >
                <Plus />
                Create a feed for “{search.trim().slice(0, 50)}”
              </button>
            )}
            {!pending && !matches.length && (
              <div className="marketNone">
                {other && other !== "Posts" && (
                  <button onClick={() => switchTo(other)}>
                    See {counts[other]} {other.toLowerCase()} instead{" "}
                    <ArrowRight />
                  </button>
                )}
                <h2>
                  {props.loading
                    ? "Loading feeds…"
                    : search || source
                      ? term && !counts.Posts
                        ? "No matching posts or feeds"
                        : "No feeds match these filters"
                      : "No public feeds here yet"}
                </h2>
                {!props.loading &&
                  (search || source ? (
                    <button
                      onClick={() => {
                        searchFor("");
                        filterBy("All");
                      }}
                    >
                      Clear filters
                    </button>
                  ) : (
                    <button onClick={() => create("")}>Create a feed</button>
                  ))}
              </div>
            )}
            {matches.map((a, i) => (
              <div key={a.id}>
                {order === "Community first" &&
                  a.collection !== matches[i - 1]?.collection && (
                    <h2 className="groupName">
                      {a.collection ? "From Unfeed" : "Community feeds"}
                    </h2>
                  )}
                <div className="mixRow" data-selected={a.id === chosen.id}>
                  <a
                    href={"/?feed=" + a.id}
                    className="playMix"
                    aria-label={"Open " + a.config.name}
                  >
                    <Sleeve a={a} />
                    <span className="rowInfo">
                      <strong>{a.config.name}</strong>
                      <span>
                        {a.collection ? (
                          <span
                            className="miniSources"
                            title={a.config.sources.join(", ")}
                          >
                            {a.config.sources.slice(0, 4).map((s) => (
                              <Brand s={s} key={s} />
                            ))}
                            {a.config.sources.length > 4 &&
                              "+" + (a.config.sources.length - 4)}
                          </span>
                        ) : (
                          curatorName(a) +
                          (a.mine ? " · Yours" : "") +
                          (a.parent ? " · Remix" : "")
                        )}
                      </span>
                      {a.matchingSources?.length === 0 && (
                        <small>No recent topic match</small>
                      )}
                      {!a.collection && a.config.topics.length > 0 && (
                        <small className="topicExcerpt">
                          {a.config.topics.slice(0, 3).join(" / ")}
                        </small>
                      )}
                      {order === "Recently updated" && (
                        <small>
                          Updated{" "}
                          {new Date(a.updatedAt).toISOString().slice(0, 10)}
                        </small>
                      )}
                    </span>
                  </a>
                  <button
                    className="peekFeed"
                    aria-haspopup={narrow ? "dialog" : undefined}
                    aria-pressed={narrow ? undefined : a.id === chosen.id}
                    aria-label={"Preview " + a.config.name}
                    onClick={() => {
                      select(a.id);
                      if (window.matchMedia("(max-width: 820px)").matches)
                        openSheet(true);
                    }}
                  >
                    Preview
                  </button>
                </div>
              </div>
            ))}
            <a className="remixGuide" href="/guides/follow-or-remix">
              Should I follow or remix a feed?
            </a>
          </>
        )}
      </div>
      {!filtered && chosen && narrow !== true && (
        <aside key={chosen.id} aria-label="Selected feed">
          {detail}
        </aside>
      )}
      {!filtered && narrow && sheet && chosen && (
        <dialog
          className="marketSheet"
          ref={dialog}
          aria-label={"Preview " + chosen.config.name}
          onCancel={closePreview}
        >
          {detail}
        </dialog>
      )}
    </section>
  );
}
