import type { PostLookup } from "./use-post-lookup";
import { useIndex } from "./use-index";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  Search,
  Plus,
  X,
  Shuffle,
} from "lucide-react";
import { FeedArt } from "./feed-art";
import { Brand } from "./source-picker";
import { type Algo } from "../lib/model";
import {
  discover,
  sections,
  type Group,
  type Entry,
  type Section,
} from "../lib/discovery";
import { curatorName } from "../lib/market";
import { dailyOrder, spreadPosts } from "../lib/tour";

export function FeedMap({
  day = 0,
  feeds,
  entries: recent,
  samples,
  create,
  findPosts,
}: {
  findPosts?: PostLookup;
  day?: number;
  feeds: Algo[];
  entries: Entry[];
  samples: boolean;
  create: (text: string) => void;
}) {
  const [query, setQuery] = useState("");
  const { entries, status, pending, check } = useIndex(
    recent,
    query,
    samples,
    findPosts,
  );
  const [tab, setTab] = useState<Section | "All">("All");
  const [group, select] = useState<string>();
  const [limit, show] = useState(8);
  const [offset, turn] = useState(0);
  const directory = useMemo(() => {
    const result = discover(feeds, entries, query);
    if (tab !== "All" || !entries.length || query.trim())
      return { ...result, Posts: spreadPosts(result.Posts) };
    return {
      Feeds: dailyOrder(result.Feeds, day, 4),
      Creators: dailyOrder(result.Creators, day, 5),
      Communities: dailyOrder(result.Communities, day, 6),
      Posts: spreadPosts(dailyOrder(result.Posts, day, 7)),
    };
  }, [feeds, entries, query, day, tab]);
  const available = sections.filter(
    (key) =>
      key === "Feeds" ||
      (key === "Posts" && (entries.length || !!query.trim())) ||
      (key === "Communities" && entries.some((p) => p.community)) ||
      (key === "Creators" && entries.some((p) => p.creator)),
  );
  const active =
    tab !== "All" && available.includes(tab)
      ? tab
      : available.length === 1
        ? "Feeds"
        : "All";
  const selection =
    active === "Communities" || active === "Creators"
      ? directory[active].find((g) => g.id === group)
      : undefined;
  const term = query.trim();
  const thin =
    !pending &&
    directory.Posts.length > 0 &&
    directory.Posts.length < 8 &&
    check.review;
  const lookup = !pending && !directory.Posts.length && check.label;
  const checkSources = () => check.run(() => change("Posts"));
  const total = available.reduce((n, key) => n + directory[key].length, 0);
  const count =
    selection?.posts.length ??
    (active === "All" ? total : directory[active].length);
  const choices = available.filter((k) => k !== active && directory[k].length);
  useEffect(() => {
    const restore = () => {
      const value = new URLSearchParams(location.search).get("browse");
      setTab(sections.find((s) => s === value) ?? "All");
      select(undefined);
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  function change(next: Section | "All") {
    const url = new URL(location.href);
    if (next === "All") url.searchParams.delete("browse");
    else url.searchParams.set("browse", next);
    url.hash = "directory";
    window.history.replaceState(window.history.state, "", url);
    setTab(next);
    select(undefined);
    show(8);
    turn(0);
  }
  function row(key: Section, n: number) {
    if (key === "Feeds") {
      const a = directory.Feeds[n];
      return (
        <a
          className="station"
          key={"feed:" + a.id}
          href={"/?feed=" + encodeURIComponent(a.id)}
        >
          <span className="recordArt">
            <FeedArt feed={a} />
          </span>
          <span className="stationText">
            <strong dir="auto">{a.config.name}</strong>
            <small>
              {a.collection ? "Public feed" : "Feed by " + curatorName(a)}
            </small>
          </span>
          <ArrowUpRight aria-hidden />
        </a>
      );
    }
    if (key === "Posts") return postRow(directory.Posts[n]);
    return groupRow(directory[key][n], key);
  }
  function groupRow(g: Group, key: "Communities" | "Creators") {
    return (
      <button
        className="station"
        key={key + g.id}
        onClick={() => {
          change(key);
          select(g.id);
          document
            .getElementById("directory")
            ?.scrollIntoView({ block: "start" });
        }}
      >
        <Brand s={g.source} />
        <span className="stationText">
          <strong dir="auto">{g.label}</strong>
          <small>
            {key === "Creators" ? "Creator" : "Community"} · {g.posts.length}{" "}
            {g.posts.length === 1 ? "post" : "posts"}
          </small>
        </span>
        <ArrowRight aria-hidden />
      </button>
    );
  }
  function postRow(p: Entry) {
    return (
      <a
        key={"post:" + p.id}
        className="station snippet"
        target="_blank"
        rel="noreferrer"
        href={p.url}
      >
        <Brand s={p.source} />
        <span className="stationText">
          <strong dir="auto">{p.excerpt || "Open original post"}</strong>
          <small>Post by {p.author}</small>
        </span>
        <ArrowUpRight aria-hidden />
      </a>
    );
  }
  function renderResults() {
    if (selection) return selection.posts.slice(0, limit).map(postRow);
    if (active !== "All")
      return directory[active]
        .slice(0, active === "Feeds" ? undefined : limit)
        .map((_, i) => row(active, i));
    const list = [];
    for (let round = 0; list.length < Math.min(limit, total); round++) {
      for (const key of [
        "Creators",
        "Posts",
        "Communities",
        "Feeds",
      ] as const) {
        const length = directory[key].length;
        if (round >= length || list.length >= limit) continue;
        list.push(row(key, (round + offset) % length));
      }
    }
    return list;
  }
  return (
    <section
      id="directory"
      className="frontWidth directory"
      aria-labelledby="directoryTitle"
    >
      <div className="directoryHead">
        <h2 id="directoryTitle">Explore Unfeed.</h2>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (!directory.Posts.length && check.enter) void checkSources();
            else if (directory.Posts.length) change("Posts");
            else if (!count && choices.length) change(choices[0]);
            else if (
              !selection &&
              active === "All" &&
              count === 1 &&
              choices.length
            )
              change(choices[0]);
          }}
        >
          <Search aria-hidden />
          <input
            type="search"
            value={query}
            maxLength={50}
            onChange={(e) => {
              setQuery(e.target.value);
              select(undefined);
              turn(0);
              show(8);
            }}
            name="directory"
            autoComplete="off"
            placeholder="Search the library…"
            aria-label="Search the library"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                change(tab);
              }}
            >
              <X />
            </button>
          )}
        </form>
      </div>
      {status && <small role="status">{status}</small>}
      {!directory.Posts.length && (check.enter || !pending) && check.hint && (
        <small>{check.hint}</small>
      )}
      <div className="browseTabs" role="group" aria-label="Browse by">
        {available.length > 1 && (
          <button aria-pressed={active === "All"} onClick={() => change("All")}>
            All
          </button>
        )}
        {available.map((key) => (
          <button
            key={key}
            aria-pressed={active === key}
            onClick={() => change(key)}
          >
            {key} <span>{directory[key].length}</span>
          </button>
        ))}
        {active === "All" && total > 8 && (
          <button
            className="newSet"
            aria-label="Shuffle results"
            onClick={() => {
              turn((n) => n + 2);
              show(8);
            }}
          >
            <Shuffle /> <span>Shuffle</span>
          </button>
        )}
      </div>
      {samples && <p>Sample library. No verified posts yet.</p>}
      {term && (
        <div className="topicAction">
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
          <button onClick={() => create(term)}>
            <Plus />
            Make a feed about “{term}”
          </button>
        </div>
      )}
      {selection && (
        <button className="selectionBack" onClick={() => change(active)}>
          <ArrowLeft />
          All {active.toLowerCase()} <strong>{selection.label}</strong>
        </button>
      )}
      <div aria-live="polite" className="indexLive">
        {count} results
      </div>
      {!count && pending ? null : !count ? (
        <div className="noMatch">
          <h3>{term ? "No matches here" : "Nothing here yet"}</h3>
          {choices.length ? (
            <button onClick={() => change(choices[0])}>
              See {directory[choices[0]].length} {choices[0].toLowerCase()}{" "}
              <ArrowRight />
            </button>
          ) : !term ? (
            <button onClick={() => create("")}>Make a feed</button>
          ) : (
            <p>Try different words or make a feed for future matches.</p>
          )}
        </div>
      ) : (
        <div className="stationGrid">{renderResults()}</div>
      )}
      <div className="directoryActions">
        {active !== "Feeds" && count > limit && (
          <button onClick={() => show((n) => n + 8)}>
            <Plus /> Show more
          </button>
        )}
        <a href="/?view=Explore">
          Feed marketplace <ArrowUpRight />
        </a>
      </div>
    </section>
  );
}
