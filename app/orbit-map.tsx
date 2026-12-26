import {
  MyGraph,
  MatchingPosts,
  SourceStack,
  reason,
  evidence,
  percentage,
} from "./my-graph";
import { Sky } from "./sky";
import { Planet } from "./planets";
import {
  universe,
  throughLens,
  pageSize,
  postName,
  type Lens,
} from "../lib/orbit";
import { useMemo, useState, useRef, useLayoutEffect } from "react";
import {
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  ChevronRight,
  Search,
  Shuffle,
  X,
  Waypoints,
  Sparkle,
  Info,
} from "lucide-react";
import { Brand } from "./source-picker";
import { nextHop } from "../lib/trails";
import { loadView, storeView } from "./memory";
import { z } from "zod";
import type { MapPageProps } from "./vector-map";
import { Score } from "./score";

const trailSchema = z.array(z.string().max(300)).max(60);
export function OrbitMap({
  advanced,
  pager,
  pending,
  changeView,
  samples,
  personal,
  items,
  feedName,
  loading,
  links,
  focus,
  close,
  read,
  memoryKey,
  saved,
  save,
  busy,
  error,
}: MapPageProps) {
  const personalNodes =
    personal?.ranked && !personal.paused ? personal.nodes : undefined;
  const all = useMemo(
    () => universe(items, links, personalNodes ?? []),
    [items, links, personalNodes],
  );
  const [filter, setFilter] = useState<Lens>("all");
  const lens =
    filter === "all" ||
    (filter === "cross" ? all.bridges.length : all.sources.includes(filter))
      ? filter
      : "all";
  const snapshot = useMemo(() => throughLens(all, lens), [all, lens]);
  const { worlds, graph, rows } = snapshot;
  const [trail, setTrail] = useState<string[]>(() =>
    focus ? [focus] : personal?.initial ? [personal.initial] : [],
  );
  const [resume, remember] = useState(() =>
    memoryKey ? (loadView(memoryKey, trailSchema) ?? []) : [],
  );
  const available = (id: string) =>
    graph.has(id) || worlds.some((w) => w.id === id);
  const path = trail.filter(available);
  const active = path.at(-1);
  const current = active ? all.byId.get(active) : undefined;
  const world = worlds.find((w) => w.id === active);
  const previous = path.at(-2);
  const neighbors = active ? (graph.get(active) ?? []) : [];
  const connected = neighbors.find((n) => n.id === previous)?.edge;
  const near = neighbors.map((n) => all.byId.get(n.id)!);
  const lastPost =
    connected && previous ? all.byId.get(previous)?.post : undefined;
  const next = current ? nextHop(current.post.id, graph, path) : undefined;
  const matches = current
    ? worlds.filter((w) => w.members.includes(current.post.id))
    : [];
  const [section, turn] = useState(() => {
    const i = worlds.findIndex(
      (w) => w.id === personal?.initial || w.members.includes(focus),
    );
    return Math.max(0, Math.floor(i / pageSize));
  });
  const pages = Math.ceil(worlds.length / pageSize);
  const page = world
    ? Math.floor(worlds.indexOf(world) / pageSize)
    : Math.min(section, Math.max(0, pages - 1));
  const shown = useMemo(
    () => worlds.slice(page * pageSize, page * pageSize + pageSize),
    [page, worlds],
  );
  const [searching, search] = useState(false);
  const [query, ask] = useState("");
  const [help, explain] = useState(false);
  const [hover, preview] = useState<string>();
  const [list, listAll] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const term = query.trim().toLowerCase();
  const filtered = rows.filter(
    ({ post: p }) =>
      !term ||
      [p.source, p.author, p.community, p.title, p.body]
        .join(" ")
        .toLowerCase()
        .includes(term),
  );
  const topicHits = term
    ? worlds.filter((w) => w.label.toLowerCase().includes(term))
    : [];
  const marked = current && saved?.includes(current.post.id);
  const stored = resume.filter(available);
  const main = !active && !searching && !list;
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useLayoutEffect(() => {
    panel.current?.scrollTo({ top: 0 });
    preview(undefined);
    if (searching) input.current?.focus();
  }, [active, page, searching, list, lens]);
  function persist(ids: string[]) {
    const value = ids.slice(-60);
    setTrail(value);
    if (memoryKey) {
      const posts = value.filter((id) => all.byId.has(id));
      if (posts.length) {
        storeView(memoryKey, posts);
        remember(posts);
      }
    }
  }
  function select(id: string) {
    search(false);
    listAll(false);
    explain(false);
    selectPage(id);
    if (id !== active) persist([...path, id]);
  }
  function selectPage(id: string) {
    const topic = worlds.find((w) => w.id === id);
    const match =
      topic ??
      (shown.some((w) => w.members.includes(id))
        ? undefined
        : worlds.find((w) => w.members.includes(id)));
    if (match) turn(Math.floor(worlds.indexOf(match) / pageSize));
  }
  function overview() {
    setTrail([]);
    search(false);
    listAll(false);
    explain(false);
    preview(undefined);
  }
  function back() {
    if (searching) {
      search(false);
      return;
    }
    if (list) {
      listAll(false);
      return;
    }
    if (previous) selectPage(previous);
    persist(path.slice(0, -1));
  }
  function toggleLens(value: Lens) {
    setFilter(value);
    preview(undefined);
    explain(false);
    if (
      current &&
      value !== "all" &&
      (value === "cross"
        ? !all.cross.has(current.post.id)
        : value !== current.post.source)
    )
      setTrail([]);
  }
  const browse = { select, preview };
  const heading = (
    <div className="mapSection">
      <h3>All posts</h3>
      <span>{rows.length}</span>
    </div>
  );
  return (
    <dialog
      ref={dialog}
      aria-labelledby="graphHeading"
      className="atlas"
      onCancel={(e) => {
        if (searching || help) {
          e.preventDefault();
          search(false);
          explain(false);
        } else close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            close();
        }
      }}
    >
      <div className="atlasHead">
        <h2 id="graphHeading">
          Your graph
          <Sparkle fill="currentColor" aria-hidden />
        </h2>
        <span className="atlasSource">{feedName}</span>
        <button
          className="map2d"
          aria-label="Switch to 2D network"
          title="2D network with creators"
          disabled={pending}
          onClick={() =>
            changeView(
              current?.post.id,
              world?.kind === "topic" ? undefined : world?.id,
            )
          }
        >
          {pending ? "…" : "2D"}
          <span> Network</span>
        </button>
        <button
          aria-label="How the graph works"
          title="How the graph works"
          aria-expanded={help}
          onClick={() => explain(!help)}
        >
          <Info />
        </button>
        <button
          aria-pressed={searching}
          aria-label="Search graph"
          title="Search graph"
          onClick={() => {
            search(!searching);
            explain(false);
            ask("");
          }}
        >
          <Search />
        </button>
        <button className="atlasClose" aria-label="Close graph" onClick={close}>
          <X />
        </button>
      </div>
      {help && (
        <div className="mapHelp">
          <p>
            Planets are interests or topics. Smaller dots are posts. Colored
            lines connect topics to posts. White lines join similar posts.
            Percentages measure similarity between two posts.
          </p>
          <p>
            Drag to rotate. Pinch or scroll to zoom, then drag to pan. Tap the
            mascot to return to the overview. Use arrows, +, − and 0 with a
            keyboard.
          </p>
          <button onClick={() => explain(false)}>Got it</button>
        </div>
      )}
      <div className="atlasBody">
        <div className="spacePanel">
          {all.sources.length > 0 && (
            <div className="mapLenses" role="group" aria-label="Filter graph">
              <button
                aria-pressed={lens === "all"}
                onClick={() => toggleLens("all")}
              >
                All
              </button>
              {all.bridges.length > 0 && (
                <button
                  aria-pressed={lens === "cross"}
                  onClick={() => toggleLens("cross")}
                >
                  <Waypoints />
                  Across platforms
                </button>
              )}
              {all.sources.map((s) => (
                <button
                  key={s}
                  className="sourceLens"
                  aria-label={s}
                  title={s}
                  onClick={() => toggleLens(s)}
                  aria-pressed={lens === s}
                >
                  <Brand s={s} />
                  <span>{s}</span>
                </button>
              ))}
            </div>
          )}
          <button className="skipSpace" onClick={() => panel.current?.focus()}>
            Skip to graph details
          </button>
          <Sky
            lens={lens}
            snapshot={snapshot}
            worlds={shown}
            active={active}
            previous={connected ? previous : undefined}
            select={select}
            overview={overview}
            preview={hover}
          />
        </div>
        <div
          className="mapPanel"
          ref={panel}
          tabIndex={-1}
          role="region"
          aria-label="Graph details"
        >
          {samples && <strong className="mapSamples">Sample posts only</strong>}
          {pager}
          {!main && (
            <div className="mapBack">
              <button onClick={back}>
                <ArrowLeft />
                {previous || searching || list ? "Back" : "Overview"}
              </button>
              {(previous || (searching && active) || (list && active)) && (
                <button onClick={overview}>Overview</button>
              )}
            </div>
          )}
          {searching ? (
            <div className="mapSearch">
              <input
                type="search"
                ref={input}
                value={query}
                onChange={(e) => ask(e.target.value)}
                placeholder="Find a topic, post or creator"
                aria-label="Search topics and posts"
                maxLength={200}
              />
              {topicHits.map((w) => (
                <button
                  className="mapTag"
                  key={w.id}
                  onClick={() => select(w.id)}
                >
                  <Planet color={w.color} />
                  {w.label}
                </button>
              ))}
              {!topicHits.length && !filtered.length && (
                <p>No matches in this view.</p>
              )}
              <MatchingPosts rows={filtered} {...browse} />
            </div>
          ) : list ? (
            <>
              {heading}
              <MatchingPosts rows={rows} {...browse} />
            </>
          ) : world ? (
            <>
              <div className="worldTitle">
                <Planet color={world.color} />
                <div>
                  <small>{reason[world.kind]}</small>
                  <h3 dir="auto">{world.label}</h3>
                </div>
              </div>
              {advanced &&
                !personal?.paused &&
                (world.kind === "topic" || world.kind === "interest") && (
                  <button
                    className="mapAdjust"
                    onClick={() => advanced(world.label)}
                  >
                    Adjust this topic <ArrowRight />
                  </button>
                )}
              {!world.members.length ? (
                <p>
                  No matching posts{" "}
                  {lens === "all" ? "in this feed yet." : "with this filter."}
                </p>
              ) : (
                <>
                  <div className="mapSection">
                    <b>
                      {world.members.length} matching{" "}
                      {world.members.length === 1 ? "post" : "posts"}
                    </b>
                    <SourceStack
                      sources={world.members.map(
                        (id) => all.byId.get(id)!.post.source,
                      )}
                    />
                  </div>
                  <MatchingPosts
                    rows={world.members.map((id) => all.byId.get(id)!)}
                    {...browse}
                  />
                </>
              )}
            </>
          ) : current ? (
            <>
              <div className="mapStory" aria-live="polite">
                <div>
                  <Brand s={current.post.source} />
                  <b dir="auto">
                    {current.post.community || current.post.author}
                  </b>
                </div>
                <p dir="auto">{postName(current.post)}</p>
                {connected && lastPost && (
                  <button className="trailLink" onClick={back}>
                    <span>
                      <Brand s={lastPost.source} />
                      <strong dir="auto">
                        {lastPost.community || lastPost.author}
                      </strong>
                      <small>{percentage(connected)}</small>
                    </span>
                    <span dir="auto">{postName(lastPost)}</span>
                    <small>{evidence(connected)}</small>
                  </button>
                )}
                {matches.map((w) => (
                  <button
                    className="mapTag"
                    key={w.id}
                    onClick={() => select(w.id)}
                  >
                    <Planet color={w.color} />
                    <span dir="auto">{w.label}</span>
                  </button>
                ))}
              </div>
              <div className="mapActions">
                <button className="mapCTA" onClick={() => read(current.index)}>
                  Show in feed <ArrowRight />
                </button>
                {save && (
                  <button
                    disabled={busy || loading}
                    aria-label={marked ? "Remove bookmark" : "Bookmark post"}
                    aria-pressed={!!marked}
                    onClick={() => save(current.post.id, !marked)}
                  >
                    <Bookmark fill={marked ? "currentColor" : "none"} />
                  </button>
                )}
                <a
                  href={current.post.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={"Open on " + current.post.source}
                  title={"Open on " + current.post.source}
                >
                  <ArrowUpRight />
                </a>
              </div>
              {error && <p role="alert">{error}</p>}
              {items[current.index].parts && (
                <details className="orbitScore">
                  <summary>Ranking breakdown</summary>
                  <Score r={items[current.index]} />
                </details>
              )}
              <div className="mapSection">
                <h3>Connections</h3>
                <span>{neighbors.length}</span>
              </div>
              {!neighbors.length && <p>No similar posts in this view.</p>}
              <MatchingPosts
                rows={near}
                edges={new Map(neighbors.map((n) => [n.id, n.edge]))}
                {...browse}
              />
              {next && (
                <button className="mapMore" onClick={() => select(next)}>
                  <Shuffle />
                  {neighbors.some((n) => n.id === next)
                    ? "Follow a link"
                    : "Explore another post"}
                </button>
              )}
            </>
          ) : (
            <>
              {!rows.length && (
                <p>
                  {loading
                    ? "Loading connections…"
                    : "No posts here yet. Try another feed or broaden your filters."}
                </p>
              )}
              {advanced && (
                <button className="mapAdjust" onClick={() => advanced()}>
                  Tune ranking <ArrowRight />
                </button>
              )}
              <MyGraph
                all={all}
                personal={personal}
                worlds={shown}
                page={page}
                pages={pages}
                turn={turn}
                {...browse}
              />
              {lens === "all" || lens === "cross"
                ? all.bridges.length > 0 && (
                    <>
                      <div className="mapSection bridgeTitle">
                        <h3>Across platforms</h3>
                        <span>{all.bridges.length}</span>
                      </div>
                      {all.bridges
                        .slice(0, lens === "cross" ? all.bridges.length : 3)
                        .map((edge) => {
                          const a = all.byId.get(edge.from)!.post,
                            b = all.byId.get(edge.to)!.post;
                          return (
                            <button
                              className="mapPair"
                              key={JSON.stringify([a.id, b.id])}
                              onClick={() => {
                                selectPage(b.id);
                                persist([a.id, b.id]);
                                preview(undefined);
                              }}
                              onMouseEnter={() => preview(a.id)}
                              onMouseLeave={() => preview(undefined)}
                            >
                              <SourceStack sources={[a.source, b.source]} />
                              <span>
                                <strong dir="auto">
                                  {(a.community || a.author) +
                                    " ↔ " +
                                    (b.community || b.author)}
                                </strong>
                                <small>
                                  {edge.terms.slice(0, 2).join(" · ") ||
                                    "Similar meaning"}{" "}
                                  · {percentage(edge)}
                                </small>
                              </span>
                              <ChevronRight />
                            </button>
                          );
                        })}
                    </>
                  )
                : null}
              {rows.length > 0 && (
                <button className="mapMore" onClick={() => listAll(true)}>
                  All {rows.length} {rows.length === 1 ? "post" : "posts"}
                  <ArrowRight />
                </button>
              )}
              {stored.length > 0 && (
                <button
                  className="mapMore"
                  onClick={() => {
                    selectPage(stored.at(-1)!);
                    persist(stored);
                  }}
                >
                  Resume trail <ArrowRight />
                </button>
              )}
            </>
          )}
          {stored.length > 0 && memoryKey && !searching && !list && (
            <button
              className="mapClear"
              onClick={() => {
                storeView(memoryKey, undefined);
                remember([]);
                setTrail(active ? [active] : []);
              }}
            >
              Clear this trail
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
