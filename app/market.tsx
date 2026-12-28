import type { PostLookup } from "./use-post-lookup";
import { useIndex } from "./use-index";
import { useEffect, useState, useRef, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  SlidersHorizontal,
  Shuffle,
  Plus,
  Search,
  ExternalLink,
  Users,
  X,
} from "lucide-react";
import type { Algo, Theme } from "../lib/model";
import { Mascot } from "./decals";
import { discover, sections, type Entry } from "../lib/discovery";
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
type Sample = {
  samples: boolean;
  total: number;
  picks: Picked[] | null;
  revision: number;
};
type Props = {
  findPosts?: PostLookup;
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
const scopes = ["All", ...sections] as const;
type Scope = (typeof scopes)[number];
const prefs = z.object({
  scope: z.enum(scopes).default("All"),
  order: z.enum(marketOrders),
});

function subtitle(a: Algo) {
  if (a.matchingSources?.length === 0) return "No recent posts";
  if (a.mine) return "Your feed";
  const title = a.config.name
    .trim()
    .toLowerCase()
    .split(/\s*\+\s*/);
  const topics = a.config.topics.filter(
    (topic) => !title.includes(topic.toLowerCase()),
  );
  return (
    (!a.collection && a.config.description.trim()) ||
    topics.slice(0, 3).join(" · ") ||
    (a.curator && !a.collection
      ? "By @" + a.curator
      : (a.matchingSources ?? a.config.sources).slice(0, 2).join(" · "))
  );
}

function Sleeve({ a }: { a: Algo }) {
  return (
    <span className="sleeve" aria-hidden="true">
      {!a.collection && <i />}
      <FeedArt feed={a} />
    </span>
  );
}
function Preview({
  a,
  go,
  follow,
  remix,
  edit,
  close,
}: {
  a: Algo;
  close: () => void;
} & Pick<Props, "go" | "follow" | "remix" | "edit">) {
  const [result, set] = useState<Sample>();
  const [failure, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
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
  }, [a.id, a.revision, attempt]);
  const stale = result && (!result.picks || result.revision !== a.revision);
  return (
    <div className="marketPreview">
      <div className="peekBody">
        <div className="previewHeading">
          <Sleeve a={a} />
          <div>
            <h2>{a.config.name}</h2>
            <div className="peekCredit">{curatorName(a)}</div>
          </div>
          <button
            className="closePeek"
            onClick={close}
            aria-label="Close preview"
          >
            <X />
          </button>
        </div>
        {a.config.description && !a.collection && <p>{a.config.description}</p>}
        <div className="peekActions">
          <button className="readMix" onClick={() => go("Feed", a.id)}>
            Open feed <ArrowRight />
          </button>
          {a.mine ? <button onClick={() => edit(a)}>Edit</button> : follow(a)}
        </div>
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
              {result.samples && <small>Sample posts · Offline library</small>}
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
              {!result.total && <p>No posts in this feed yet.</p>}
            </>
          )}
        </div>
        <div className="previewOptions">
          <button onClick={() => remix(a)}>Make a copy</button>
          <details>
            <summary>How this feed works</summary>
            <Recipe c={a.config} />
          </details>
        </div>
      </div>
    </div>
  );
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
  const [scope, setScope] = useState<Scope>("All");
  const [limit, expand] = useState(24);
  const [order, orderBy] = useState<MarketOrder>("Suggested");
  const [selection, select] = useState<string>();
  const [ready, init] = useState(false);
  const [filters, setFilters] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const filterToggle = useRef<HTMLButtonElement>(null);
  function closeFilters() {
    setFilters(false);
    filterToggle.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    const saved = loadView(memoryKey, prefs);
    if (saved) {
      setScope(saved.scope);
      orderBy(saved.order);
    }
    init(true);
  }, [memoryKey]);
  useEffect(() => {
    if (ready) storeView(memoryKey, { order, scope });
  }, [ready, memoryKey, order, scope]);

  const source = imported.find((s) => s === filter);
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
    false, // External lookups require their own explicit action.
  );
  const term = search.trim();
  const browsing = props.samples ? "Feeds" : scope;
  const showFeeds = browsing === "Feeds" || browsing === "All";
  // A platform can have posts even if nobody has published a matching feed.
  const showPosts =
    browsing === "Posts" || (browsing === "All" && (!!term || !matches.length));
  const group =
    browsing === "Creators" || browsing === "Communities"
      ? browsing
      : undefined;
  // Skip indexing the whole post library when only the feed list is visible.
  const directory = discover(
    [],
    !showPosts && !group
      ? []
      : source
        ? entries.filter((p) => p.source === source)
        : entries,
    search,
  );
  const results = group ? directory[group] : directory.Posts;
  const feedHits = showFeeds && matches.length > 0;
  const postHits = (showPosts || !!group) && results.length > 0;
  const mixed = feedHits && postHits;
  const visibleFeeds = mixed ? matches.slice(0, 3) : matches;
  const chosen = selection
    ? matches.find((a) => a.id === selection)
    : undefined;
  useEffect(() => {
    const d = dialog.current;
    if (!d || !chosen) return;
    d.showModal();
    return () => d.close();
  }, [chosen?.id]);
  function closePreview() {
    // Let the native dialog return focus before React unmounts the opener's target.
    dialog.current?.close();
    select(undefined);
  }
  function reset() {
    setScope("All");
    filterBy("All");
    orderBy("Suggested");
    expand(24);
    closeFilters();
  }
  function browse(next: Scope) {
    setScope(next);
    expand(24);
    closeFilters();
  }
  const active = [
    browsing !== "All" && !props.samples && browsing,
    source,
    showFeeds && order !== "Suggested" && order,
  ].filter(Boolean);
  const thin =
    !!term &&
    showPosts &&
    !pending &&
    results.length > 0 &&
    results.length < 8 &&
    check.review;
  const lookup =
    !!term && showPosts && !pending && !results.length && check.label;
  const title = term
    ? "Discover"
    : browsing === "All"
      ? feedHits
        ? "Discover feeds"
        : "Discover"
      : "Discover " + browsing.toLowerCase();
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
  return (
    <section className="market" aria-label="Discover">
      <div className="marketList">
        <div className="marketTitle">
          <Mascot look={props.character} mini />
          <h1>{title}</h1>
        </div>
        <div className="findBar">
          <label className="findMix">
            <Search />
            <input
              type="search"
              aria-label="Search Discover"
              maxLength={80}
              name="market"
              autoComplete="off"
              placeholder={
                browsing === "All"
                  ? "Search feeds and posts"
                  : "Search " + browsing.toLowerCase()
              }
              value={search}
              enterKeyHint="done"
              onChange={(e) => {
                expand(24);
                searchFor(e.target.value);
              }}
            />
          </label>
          <button
            ref={filterToggle}
            className="filterToggle"
            aria-expanded={filters}
            aria-controls="discoverFilters"
            onClick={() => setFilters(!filters)}
          >
            <SlidersHorizontal />
            Filters
          </button>
        </div>
        <div className="discoverFilters" id="discoverFilters" hidden={!filters}>
          {!props.samples && (
            <label>
              Show
              <select
                aria-label="Show"
                value={scope}
                onChange={(e) => {
                  setScope(e.target.value as Scope);
                  expand(24);
                }}
              >
                {scopes.map((k) => (
                  <option value={k} key={k}>
                    {k === "All" ? "Feeds and posts" : k}
                  </option>
                ))}
              </select>
            </label>
          )}
          {imported.length > 0 && (
            <label>
              Platform
              <select
                aria-label="Platform"
                value={source ?? "All"}
                onChange={(e) => {
                  filterBy(e.target.value);
                  expand(24);
                }}
              >
                <option value="All">All platforms</option>
                {imported.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          )}
          {showFeeds && (
            <label>
              Sort feeds
              <select
                aria-label="Sort feeds"
                value={order}
                onChange={(e) => orderBy(e.target.value as MarketOrder)}
              >
                {marketOrders.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
          )}
          <div className="filterActions">
            {showFeeds && matches.length > 1 && (
              <button
                onClick={() =>
                  select(matches[Math.floor(Math.random() * matches.length)].id)
                }
              >
                <Shuffle />
                Surprise me
              </button>
            )}
            <button onClick={reset}>Reset</button>
            <button className="filterDone" onClick={closeFilters}>
              Done
            </button>
          </div>
        </div>
        {!filters && !!active.length && (
          <div className="currentFilters">
            <span>{active.join(" · ")}</span>
            <button onClick={reset}>Clear filters</button>
          </div>
        )}
        {props.samples && <p>Sample library · No live data</p>}
        {status && (
          <small className="searchNotice" role="status">
            {status}
          </small>
        )}
        {mixed && (
          <div className="resultHeading">
            <h2>Feeds</h2>
            {matches.length > visibleFeeds.length && (
              <button onClick={() => browse("Feeds")}>
                See all feeds <ArrowRight />
              </button>
            )}
          </div>
        )}
        {feedHits &&
          visibleFeeds.map((a) => (
            <div className="mixRow" key={a.id}>
              <a
                className="playMix"
                href={"/?feed=" + a.id}
                aria-label={"Preview " + a.config.name}
                aria-haspopup="dialog"
                onClick={(e) => {
                  if (
                    e.button ||
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey
                  )
                    return;
                  e.preventDefault();
                  select(a.id);
                }}
              >
                <Sleeve a={a} />
                <span className="rowInfo">
                  <strong>{a.config.name}</strong>
                  <span>{subtitle(a)}</span>
                </span>
              </a>
              {a.mine ? (
                <button onClick={() => props.edit(a)}>Edit</button>
              ) : (
                props.follow(a)
              )}
            </div>
          ))}
        {postHits && (
          <div className="matchedPosts" key={browsing + source + search}>
            {browsing === "All" && (
              <div className="resultHeading">
                <h2>Posts</h2>
              </div>
            )}
            {group
              ? directory[group].slice(0, limit).map((group) => (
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
                ))
              : directory.Posts.slice(0, limit).map(post)}
            {results.length > limit && (
              <button
                className="moreResults"
                onClick={() => expand((n) => n + 24)}
              >
                Show more
              </button>
            )}
          </div>
        )}
        {!feedHits && !postHits && !pending && (
          <div className="marketNone" role="status">
            <h2>
              {props.loading
                ? "Loading…"
                : term || active.length
                  ? "No matches yet"
                  : algos.some((a) => a.public)
                    ? "No recent posts"
                    : "No public feeds yet"}
            </h2>
            {!props.loading &&
              !active.length &&
              (term ? (
                <button onClick={() => searchFor("")}>Browse all feeds</button>
              ) : (
                <button onClick={() => create("")}>Create a feed</button>
              ))}
          </div>
        )}
        {lookup && (
          <div className="searchMore">
            {props.findPosts?.signed && check.hint && (
              <small>{check.hint}</small>
            )}
            <button onClick={() => check.run(() => browse("Posts"))}>
              {lookup}
              <ArrowRight />
            </button>
          </div>
        )}
        {thin && (
          <div className="searchMore">
            <button onClick={thin.open}>
              {thin.label}
              <ArrowRight />
            </button>
          </div>
        )}
        {term && !pending && (showFeeds || showPosts) && (
          <button
            className="makeQuery"
            onClick={() => create(term.slice(0, 50), source)}
          >
            <Plus />
            Create a feed for “{term.slice(0, 50)}”
          </button>
        )}
        {group === "Creators" && (
          <button className="findCurators" onClick={() => go("People")}>
            <Users />
            Find people on Unfeed <ArrowRight />
          </button>
        )}
      </div>
      {chosen && (
        <dialog
          className="marketSheet"
          ref={dialog}
          aria-label={"Preview " + chosen.config.name}
          onCancel={closePreview}
          onClick={(e) => {
            if (e.target === e.currentTarget) closePreview();
          }}
        >
          <Preview
            key={chosen.id + ":" + chosen.revision}
            a={chosen}
            go={go}
            follow={props.follow}
            edit={props.edit}
            remix={props.remix}
            close={closePreview}
          />
        </dialog>
      )}
    </section>
  );
}
