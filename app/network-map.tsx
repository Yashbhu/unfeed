import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  SlidersHorizontal,
  Search,
  Bookmark,
  LocateFixed,
  Minus,
  Plus,
  Focus,
  Shuffle,
  ChevronRight,
} from "lucide-react";
import cytoscape, { type Core, type LayoutOptions } from "cytoscape";
import fcose from "cytoscape-fcose";
import { z } from "zod";
import { constellation, type Dot } from "../lib/constellation";
import { signals } from "../lib/model";
import { nextHop } from "../lib/trails";

import type { MapPageProps } from "./vector-map";
import { Score } from "./score";

import { loadView, storeView } from "./memory";
import { Room, Eyes } from "./room";
cytoscape.use(fcose);
const colors = {
  post: "#393933",
  topic: "#e29d00",
  feedback: "#c45035",
  creator: "#7065b5",
};
const trailSchema = z.array(z.string().max(300)).max(60);
type Model = ReturnType<typeof constellation>;
function fitGraph(cy: Core) {
  const visible = cy.elements(":visible");
  cy.fit(visible, Math.min(60, cy.width() * 0.085));
  if (cy.zoom() > 1.6) {
    cy.zoom(1.6);
    cy.center(visible);
  }
}
function Network({
  model,
  selected,
  choose,
  isolate,
  reset,
}: {
  model: Model;
  selected?: Dot;
  choose: (d?: Dot) => void;
  isolate: boolean;
  reset: () => void;
}) {
  const root = useRef<HTMLDivElement>(null),
    core = useRef<Core | null>(null),
    pick = useRef(choose),
    [failed, setFailed] = useState(false);
  pick.current = choose;
  useEffect(() => {
    const container = root.current;
    if (!container || !model.dots.length) return;
    const cy = cytoscape({
      container,
      boxSelectionEnabled: false,
      autounselectify: true,
      minZoom: 0.05,
      maxZoom: 5,
      elements: [
        ...model.dots.map((d) => ({
          data: {
            id: d.id,
            group: d.kind,
            fill: colors[d.kind],
            label: d.label.length > 24 ? d.label.slice(0, 22) + "…" : d.label,
            size:
              d.kind === "post"
                ? 11
                : d.kind === "creator"
                  ? 8 + Math.min(12, d.indexes.length * 2)
                  : 21 + Math.min(17, d.indexes.length * 1.6),
          },
          classes:
            d.kind +
            ((d.kind === "topic" || d.kind === "feedback") &&
            d.indexes.length > 0
              ? " hub"
              : ""),
        })),
        ...model.edges.map(({ source, target, link }) => ({
          data: { source, target },
          classes: link ? "similar" : "",
        })),
      ],
      style: [
        {
          selector: "node",
          style: {
            "background-color": "data(fill)",
            width: "data(size)",
            height: "data(size)",
            "font-family": "system-ui",
            "font-size": 14,
            "text-valign": "bottom",
            "text-margin-y": 5,
            color: "#262421",
            "text-background-color": "#fbfaf5",
            "text-background-opacity": 0.92,
            "text-background-padding": "2px",
            "text-background-shape": "roundrectangle",
          },
        },
        {
          selector: "node.hub",
          style: { label: "data(label)", "font-size": 17, "font-weight": 600 },
        },
        {
          selector: "edge",
          style: {
            width: 1.4,
            "curve-style": "straight",
            "line-color": "#b7b5aa",
            opacity: 0.68,
          },
        },
        {
          selector: ".similar",
          style: { width: 1.55, "line-color": "#898981" },
        },
        { selector: ".dim", style: { opacity: 0.16, "text-opacity": 0 } },
        {
          selector: "edge.lit",
          style: { width: 1.65, "line-color": "#46433a", opacity: 1 },
        },
        {
          selector: "node.lit",
          style: { "border-color": "#323128", "border-width": 1.6 },
        },
        {
          selector: "node.hot, node.peek",
          style: {
            label: "data(label)",
            "font-weight": 700,
            "font-size": 18,
            "border-width": 4,
            "border-color": "#252319",
            "background-color": "#ffe549",
            "z-index": 20,
            "overlay-color": "#ffcd29",
            "overlay-opacity": 0.23,
            "overlay-padding": 8,
          },
        },
        { selector: ".hide", style: { display: "none" } },
      ],
      layout: { name: "grid" },
    });
    core.current = cy;
    function fit() {
      cy.resize();
      fitGraph(cy);
    }
    try {
      if (model.dots.length > 1)
        cy.layout({
          name: "fcose",
          quality: "default",
          randomize: true,
          animate: false,
          fit: false,
          packComponents: true,
          nodeRepulsion: () => 5500,
          idealEdgeLength: () => 70,
          gravity: 0.27,
          numIter: 1200,
        } as LayoutOptions).run();
      fit();
    } catch {
      cy.layout({
        name: "cose",
        animate: false,
        padding: 46,
        randomize: true,
      }).run();
      setFailed(true);
    }
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    cy.on("tap", "node", (e) =>
      pick.current(model.dots.find((n) => n.id === e.target.id())),
    );
    cy.on("tap", (e) => {
      if (e.target === cy) pick.current();
    });
    cy.on("mouseover", "node", (e) => {
      e.target.addClass("peek");
      container.style.cursor = "pointer";
    });
    cy.on("mouseout", "node", (e) => {
      e.target.removeClass("peek");
      container.style.cursor = "grab";
    });
    let raf = 0;
    const labels = () => {
      const occupied: { x: number; y: number; w: number }[] = [];
      const z = cy.zoom();
      cy.batch(() => {
        // Keep small targets legible when many posts fit on a phone.
        cy.nodes().forEach((n) => {
          const size = Math.max(
            n.data("size"),
            (n.hasClass("hub") ? 12 : 5) / z,
          );
          n.style({ width: size, height: size });
        });
        cy.edges().style("width", Math.min(1.7, 1.1 / z));

        cy.nodes(".hub")
          .sort(
            (a, b) =>
              Number(b.hasClass("hot")) - Number(a.hasClass("hot")) ||
              b.data("size") - a.data("size"),
          )
          .forEach((n) => {
            const { x, y } = n.renderedPosition(),
              w = n.data("label").length * 7.6;
            const skip =
              n.hasClass("dim") ||
              n.hasClass("hide") ||
              occupied.some(
                (r) =>
                  Math.abs(r.y - y) < 27 &&
                  Math.abs(r.x - x) < (w + r.w) / 2 + 14,
              );
            if (!skip) occupied.push({ x, y, w });
            n.style({
              "font-size": Math.min(42, 13 / z),
              "text-opacity": skip && !n.hasClass("hot") ? 0 : 1,
            });
          });
      });
    };
    function schedule() {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(labels);
    }
    cy.on("zoom drag free", schedule);
    schedule();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
      cy.destroy();
      core.current = null;
    };
  }, [model]);
  useEffect(() => {
    const cy = core.current;
    if (!cy) return;
    const wasHidden = cy.elements(".hide").length > 0;
    cy.batch(() => {
      cy.elements().removeClass("dim lit hot hide");
      if (selected) {
        const here = cy.$id(selected.id);
        here.addClass("hot");
        here.neighborhood().addClass("lit");
        cy.elements()
          .difference(here.closedNeighborhood())
          .addClass(isolate ? "hide" : "dim");
      }
    });
    if (isolate || wasHidden) fitGraph(cy);
    else if (selected) {
      const el = cy.$id(selected.id),
        pos = el.renderedPosition();
      if (
        pos.x < 45 ||
        pos.x > cy.width() - 45 ||
        pos.y < 45 ||
        pos.y > cy.height() - 45
      )
        cy.center(el);
    }
    cy.emit("zoom");
  }, [model, selected, isolate]);
  function zoom(factor: number) {
    const cy = core.current;
    if (cy)
      cy.zoom({
        level: cy.zoom() * factor,
        renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
      });
  }
  return (
    <div className="ufCanvas">
      <div className="ufSurface" aria-hidden ref={root} />
      <div className="ufZoom">
        <button aria-label="Zoom in" onClick={() => zoom(1.3)}>
          <Plus />
        </button>
        <button aria-label="Zoom out" onClick={() => zoom(1 / 1.3)}>
          <Minus />
        </button>
        <button
          aria-label="Fit graph"
          onClick={() => {
            reset();
            if (core.current) fitGraph(core.current);
          }}
        >
          <LocateFixed />
        </button>
      </div>
      <div className="ufLegend">
        {(["topic", "post", "creator", "feedback"] as const).map(
          (k) =>
            model.dots.some((d) => d.kind === k) && (
              <span key={k}>
                <i style={{ background: colors[k] }} />
                {k}
              </span>
            ),
        )}
      </div>
      {failed && <small>Compact layout</small>}
    </div>
  );
}
export default function NetworkPage({
  changeView,
  pager,
  items,
  links,
  focus,
  feedName,
  personal,
  loading,
  read,
  close,
  advanced,
  memoryKey,
  save,
  busy,
  saved = [],
  error,
  samples,
}: MapPageProps) {
  const branchKey = JSON.stringify(personal?.nodes ?? []);
  const model = useMemo(
    () => constellation(items, links, JSON.parse(branchKey)),
    [items, links, branchKey],
  );
  const { dots, hubs, groups, creators } = model;
  const [trail, visit] = useState<string[]>(() =>
    focus ? [focus] : memoryKey ? (loadView(memoryKey, trailSchema) ?? []) : [],
  );
  const [chosen, select] = useState<string | undefined>(
      personal?.initial || focus || undefined,
    ),
    [solo, isolate] = useState(false),
    [q, search] = useState("");
  const [tab, view] = useState("Topics");
  const stableKey = (n: Dot) =>
    n.kind === "post"
      ? items[n.indexes[0]].post.id
      : (n.branch ?? JSON.stringify([n.kind, n.label, n.detail]));
  const active = dots.find((n) => stableKey(n) === chosen);
  const index = active?.kind === "post" ? active.indexes[0] : undefined;
  const current = index !== undefined ? items[index] : undefined;
  const post = current?.post;
  const related = post ? (groups.get(post.id) ?? []) : [];
  const next = post ? nextHop(post.id, groups, trail) : undefined;
  const rail = useRef<HTMLDivElement>(null);
  function remember(t: string[]) {
    visit(t);
    if (memoryKey) storeView(memoryKey, t.length ? t : undefined);
  }
  function choose(n?: Dot) {
    if (n?.kind === "post") {
      const id = items[n.indexes[0]].post.id;
      select(id);
      if (trail.at(-1) !== id) remember([...trail, id].slice(-60));
    } else select(n ? stableKey(n) : undefined);
    search("");
    if (!n) isolate(false);
    rail.current?.scrollTo(0, 0);
  }
  const go = (id: string) =>
    choose(
      dots.find((d) => d.kind === "post" && items[d.indexes[0]].post.id === id),
    );
  const list = q.trim()
    ? dots.filter((n) =>
        (n.label + " " + n.detail)
          .toLowerCase()
          .includes(q.toLowerCase().trim()),
      )
    : tab === "Topics"
      ? hubs
      : tab === "Creators"
        ? creators
        : dots.filter((d) => d.kind === "post");
  const connect = (n: Dot, tag?: string) => (
    <button className="ufNode" key={n.id} onClick={() => choose(n)}>
      <i style={{ background: colors[n.kind] }} />
      <span>
        <b dir="auto">{n.label}</b>
        {(tag || n.kind !== "topic" || n.branch) && (
          <small>{tag ?? n.detail}</small>
        )}
      </span>
      {n.kind !== "post" && <strong>{n.indexes.length}</strong>}
      <ChevronRight />
    </button>
  );
  const top = items.slice(0, 10).filter((r) => r.parts);
  const means = signals.map((label, i) => ({
    label,
    value:
      top.reduce((sum, r) => sum + r.parts[i], 0) / Math.max(1, top.length),
  }));
  const semantic = links.filter((l) => l.semantic).length;
  const previous = trail
    .slice(0, -1)
    .filter((id) => groups.has(id))
    .at(-1);
  return (
    <Room name="Your graph" close={close}>
      <div className="ufBar">
        <button onClick={close} aria-label="Close graph">
          <ArrowLeft />
        </button>
        <Eyes />
        <h1>Your graph</h1>
        <span className="ufBreadcrumb">{feedName}</span>
        <div className="ufActions">
          <button
            className="ufSoft"
            aria-label="Switch to 3D planets"
            onClick={() => changeView(post?.id, active?.branch)}
          >
            3D<span> planets</span>
          </button>
          {advanced ? (
            <button className="ufBlack" onClick={() => advanced()}>
              <SlidersHorizontal />
              Tune<span> ranking</span>
            </button>
          ) : (
            personal && (
              <button className="ufBlack" onClick={personal.tune}>
                <SlidersHorizontal />
                Preferences
              </button>
            )
          )}
        </div>
      </div>
      <div className="ufGraph">
        {loading && !items.length ? (
          <div className="ufBlank">Loading connections…</div>
        ) : dots.length ? (
          <Network
            model={model}
            selected={active}
            choose={choose}
            isolate={solo}
            reset={() => choose()}
          />
        ) : (
          <div className="ufBlank">
            <Eyes />
            <h2>No posts to map yet</h2>
            <p>Try another feed or adjust your interests.</p>
            {personal && (
              <button className="ufBlack" onClick={personal.tune}>
                Feed preferences
              </button>
            )}
          </div>
        )}
        <div className="ufRail" ref={rail}>
          {pager}
          <label className="ufFind">
            <Search />
            <input
              type="search"
              aria-label="Search graph"
              placeholder="Search posts, topics, creators"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {samples && <p>Sample posts only</p>}
          {error && <p role="alert">{error}</p>}
          {q.trim() ? (
            <>
              <h3>{list.length} matches</h3>
              {list.map((n) => connect(n))}
            </>
          ) : active ? (
            <div className="ufInspect">
              <div className="ufLine">
                <button onClick={() => choose()}>
                  <ArrowLeft />
                  Overview
                </button>
                <button aria-pressed={solo} onClick={() => isolate(!solo)}>
                  <Focus />
                  {solo ? "Show all" : "Isolate"}
                </button>
              </div>
              <span className="ufKicker">{active.detail}</span>
              {post && current && index !== undefined ? (
                <>
                  <h2 dir="auto">
                    {post.title || post.body.slice(0, 260) || post.author}
                  </h2>
                  {post.title && post.body && post.title !== post.body && (
                    <p dir="auto">{post.body.slice(0, 260)}</p>
                  )}
                  <div className="ufRow">
                    <button className="ufBlack" onClick={() => read(index)}>
                      Show in feed
                    </button>
                    <a
                      href={post.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Original <ArrowUpRight />
                    </a>
                    {save && (
                      <button
                        aria-label="Save post"
                        aria-pressed={saved.includes(post.id)}
                        disabled={busy}
                        onClick={() => save(post.id, !saved.includes(post.id))}
                      >
                        <Bookmark />
                      </button>
                    )}
                  </div>
                  <div className="ufRow">
                    {previous && (
                      <button
                        onClick={() => {
                          remember(
                            trail.slice(0, trail.lastIndexOf(previous) + 1),
                          );
                          select(previous);
                          rail.current?.scrollTo(0, 0);
                        }}
                      >
                        <ArrowLeft />
                        Back
                      </button>
                    )}
                    {next && (
                      <button onClick={() => go(next)}>
                        <Shuffle />
                        Next post
                      </button>
                    )}
                    {trail.length > 1 && (
                      <button onClick={() => remember([])}>Clear trail</button>
                    )}
                  </div>
                  <Score r={current} />
                  {!!related.length && (
                    <>
                      <h3>Similar posts</h3>
                      {related.map(({ id, edge }) =>
                        connect(
                          dots[items.findIndex((r) => r.post.id === id)],
                          Math.round(100 * edge.similarity) +
                            "% · " +
                            (edge.semantic ? "Meaning" : "Shared terms") +
                            (edge.terms.length
                              ? " · " + edge.terms.slice(0, 2).join(", ")
                              : ""),
                        ),
                      )}
                    </>
                  )}
                  <h3>Connected to</h3>
                  {[...hubs, ...creators]
                    .filter((n) => n.indexes.includes(index))
                    .map((n) => connect(n))}
                </>
              ) : (
                <>
                  <h2 dir="auto">{active.label}</h2>
                  {active.kind === "topic" && advanced && !personal?.paused && (
                    <button
                      className="ufSoft"
                      onClick={() => advanced(active.label)}
                    >
                      Adjust this topic <ArrowRight />
                    </button>
                  )}
                  {active.indexes.length ? (
                    <h3>Connected posts · {active.indexes.length}</h3>
                  ) : (
                    <p>No matching posts in this view.</p>
                  )}
                  {active.indexes.map((i) => connect(dots[i]))}
                </>
              )}
            </div>
          ) : (
            <>
              <span className="ufKicker">{feedName}</span>
              <h2>
                {items.length} posts, {creators.length} creators
              </h2>
              <p>
                {personal?.paused
                  ? "Personalization paused. "
                  : personal && !personal.ranked
                    ? "Switch to Ranked to include feedback. "
                    : ""}
                Select a node to see why it’s here. Drag to rearrange or pinch
                to zoom.
              </p>
              {!!top.length && (
                <details className="ufScore">
                  <summary>What shaped the top {top.length}?</summary>
                  <p>Average points per signal before adjustments.</p>
                  <div className="ufBand">
                    {means.map(({ label, value }) => (
                      <i key={label} style={{ flex: value }} />
                    ))}
                  </div>
                  {means.map(({ label, value }) => (
                    <div key={label} className="ufLine">
                      <span>{label}</span>
                      <b>{value.toFixed(1)}</b>
                    </div>
                  ))}
                  <p>
                    {top.filter((r) => r.taste || r.evidence?.length).length} of{" "}
                    {top.length} have feedback matches.{" "}
                    {new Set(top.map((r) => r.post.source)).size} sources made
                    this group.
                  </p>
                </details>
              )}
              {links.length > 0 && (
                <details>
                  <summary>
                    {[
                      semantic ? semantic + " semantic" : null,
                      links.length - semantic
                        ? links.length - semantic + " text"
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}{" "}
                    links
                  </summary>
                  <p>
                    Semantic links use cosine similarity between local MiniLM
                    embeddings in pgvector. Text links use weighted word
                    overlap. Colored nodes connect topics, creators and your
                    feedback. Positions only arrange the graph.
                  </p>
                </details>
              )}
              {trail.length > 0 && groups.has(trail.at(-1)!) && (
                <button className="ufSoft" onClick={() => go(trail.at(-1)!)}>
                  Resume trail <ArrowRight />
                </button>
              )}
              <div className="ufSegment">
                {["Topics", "Posts", "Creators"].map((t) => (
                  <button
                    key={t}
                    aria-pressed={tab === t}
                    onClick={() => view(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {list.length ? (
                list.map((n) => connect(n))
              ) : (
                <>
                  <p>No {tab.toLowerCase()} to show in this view.</p>
                  {personal && (
                    <button onClick={personal.tune}>Choose interests</button>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </Room>
  );
}
