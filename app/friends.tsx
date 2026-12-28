"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowUpRight,
  Check,
  ArrowDown,
  ArrowLeft,
  ChevronDown,
  Inbox,
  Search,
  Blend,
  MessageCircle,
  Settings2,
  RefreshCw,
  UserPlus,
  UsersRound,
  X,
} from "lucide-react";
import type { FriendRow, Roster, Action, MatchPage } from "../lib/friends";
import { FriendChat } from "./friend-chat";
import { Portrait } from "./portrait";
import { api } from "./client-api";

type Props = {
  handle: string | null;
  incoming: number;
  unread?: number;
  requested?: { peer?: string; blend?: boolean };
  consumed?: () => void;
  topics?: string[];
  onBlend?: () => void;
  currentBlend?: { handle: string; focus: () => void };
  go: (page: string, id?: string) => void;
  updated: (count: number, blocked: boolean, unread: number) => void;
};

type Confirm =
  { action: "remove" | "block"; handle: string } | { action: "off" };
const notices = {
  request: "Request sent",
  accept: "You’re now friends",
  cancel: "Request cancelled",
  decline: "Request declined",
  block: "Account blocked",
  remove: "Friend removed",
  discover: "Matching updated",
};

function Pair() {
  return (
    <svg className="friendsArt" viewBox="0 0 160 86" aria-hidden>
      <g fill="#19161c" stroke="#19161c" strokeLinecap="round">
        <path
          d="M12 68Q20 27 52 29Q83 28 86 73L85 78H15Z"
          transform="rotate(-6 50 52)"
        />
        <path
          fill="var(--mascot-detail)"
          strokeWidth="3"
          d="M73 76C70 9 131 12 145 54L152 74Q110 83 73 76Z"
        />
        <g
          stroke="none"
          fill="var(--mascot-detail)"
          transform="rotate(-10 54 52)"
        >
          <ellipse cx="40" cy="47" rx="9" ry="5" />
          <ellipse cx="65" cy="47" rx="9" ry="5" />
          <g fill="#19161c">
            <circle cx="44" cy="47" r="3" />
            <circle cx="69" cy="47" r="3" />
          </g>
          <path
            d="M46 60q8 7 16 0"
            stroke="var(--mascot-detail)"
            strokeWidth="2.5"
            fill="none"
          />
        </g>
        <g transform="rotate(10 106 52)">
          <ellipse cx="93" cy="47" rx="8" ry="5" />
          <ellipse cx="118" cy="47" rx="8" ry="5" />
          <g fill="#fff" stroke="none">
            <circle cx="90" cy="47" r="2.5" />
            <circle cx="115" cy="47" r="2.5" />
          </g>
          <path fill="none" strokeWidth="2.5" d="M96 60q8 7 16 0" />
        </g>
        <path
          fill="#ff85b4"
          strokeWidth="2.4"
          d="M78 31L65 19C57 9 70 2 77 11C85 0 98 9 90 19Z"
        />
        <path
          d="M15 38l-8 -4M24 29l-5 -9M139 27l6 -10M146 36l9 -3"
          strokeWidth="3"
        />
      </g>
    </svg>
  );
}

type Filter = MatchPage["filter"];
const filters = {
  top: "Top picks",
  algorithms: "Algorithms",
  interests: "Interests",
} as const;
type Screen = "Find" | "Requests" | "Chats" | "Sharing";
const names = Object.keys(filters) as Filter[];
function reason(p: FriendRow, filter: Filter) {
  const feeds = p.shared.map((f) => f.name);
  if (feeds.length && (filter !== "interests" || !p.topicCount))
    return (
      feeds[0] +
      (p.count > 1
        ? " +" + (p.count - 1) + " more"
        : filter === "top" && p.topicCount
          ? " · " + p.topics[0]
          : "")
    );
  return (
    p.topics.slice(0, 2).join(" · ") +
    (p.topicCount > 2 ? " +" + (p.topicCount - 2) : "")
  );
}
function suggestions(data?: Roster) {
  return data?.people.filter((p) => p.state === "match") ?? [];
}

export function Friends({
  handle,
  incoming,
  go,
  updated,
  unread = 0,
  requested,
  consumed,
  topics = [],
  onBlend,
  currentBlend,
}: Props) {
  const [chat, openChat] = useState<{ handle: string; blend: boolean }>();
  const [term, search] = useState("");
  const [results, setResults] = useState<FriendRow[]>();
  const [searchError, setSearchError] = useState("");
  const [retrySearch, retry] = useState(0);
  const query = term.trim().replace(/^@/, "").trim();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<Roster>();
  const [screen, setScreen] = useState<Screen>("Find");
  const [filter, setFilter] = useState<Filter>("top");
  const [busy, setBusy] = useState(false);
  const [notice, say] = useState("");
  const [error, fail] = useState("");
  const [confirm, ask] = useState<Confirm>();
  const [menu, menuFor] = useState("");
  const searching = screen === "Find" && !!term.trim();
  useEffect(() => {
    setResults(undefined);
    setSearchError("");
    if (!open || !searching || query.length < 2 || chat || !handle) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api({ op: "friendSearch", query }, controller.signal)
        .then((rows: FriendRow[]) => {
          if (!controller.signal.aborted) setResults(rows);
        })
        .catch((e) => {
          if (!controller.signal.aborted) setSearchError(e.message);
        });
    }, 240);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, handle, query, searching, chat, data, retrySearch]);
  const seq = useRef(0);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    list.current?.scrollTo(0, 0);
  }, [filter, screen, confirm, query]);

  useEffect(() => {
    if (!open) return;
    const el = dialog.current!;
    function position() {
      const r = trigger.current!.getBoundingClientRect();
      const scale =
        Number(getComputedStyle(el).getPropertyValue("--app-scale")) || 1;
      el.style.setProperty(
        "--friends-y",
        Math.max(8, r.bottom / scale + 10) + "px",
      );
      el.style.setProperty(
        "--friends-right",
        Math.max(
          14,
          Math.min(
            (innerWidth - r.right) / scale - 14,
            innerWidth / scale - 428,
          ),
        ) + "px",
      );
    }
    position();
    el.showModal();
    window.addEventListener("resize", position);
    return () => {
      window.removeEventListener("resize", position);
      request.current?.abort();
      request.current = null;
      seq.current++;
    };
  }, [open]);

  function jump(page: string, id?: string) {
    dialog.current?.close();
    go(page, id);
  }

  function navigate(screen: Screen) {
    setScreen(screen);
    search("");
    menuFor("");
    ask(undefined);
    say("");
  }
  async function load(change?: Action, scope: Filter = filter, more = false) {
    if (request.current || !handle) return;
    const after = more ? data?.next : undefined;
    if (more && !after) return;
    const controller = new AbortController();
    request.current = controller;
    const n = ++seq.current;
    setBusy(true);
    fail("");
    say("");
    if (!more) menuFor("");
    try {
      const next: Roster = await api(
        { op: "friends", page: { filter: scope, after }, change },
        controller.signal,
      );
      if (n !== seq.current) return;
      const count = next.people.filter((p) => p.state === "incoming").length;
      updated(
        count,
        change?.action === "block" || change?.action === "remove",
        next.people.reduce((n, p) => n + (p.unread ?? 0), 0),
      );
      const previous = suggestions(data);
      const connections = next.people.filter((p) => p.state !== "match");
      const linked = new Set(connections.map((p) => p.handle));
      if (more) {
        const rows = new Map(
          [...previous, ...suggestions(next)]
            .filter((p) => !linked.has(p.handle))
            .map((p) => [p.handle, p]),
        );
        next.people = [...connections, ...rows.values()];
      } else if (change?.action === "request" && previous.length > 5) {
        next.people = [
          ...connections,
          ...previous.filter((p) => !linked.has(p.handle)),
        ];
        next.next = data?.next ?? null;
      } else if (!change) {
        list.current?.scrollTo(0, 0);
      }
      setData(next);
      setFilter(scope);
      ask(undefined);
      if (change) {
        if (change.action === "accept") navigate("Chats");
        if (
          change.action === "request" &&
          !searching &&
          !suggestions(next).length
        )
          navigate("Requests");
        say(
          change.action === "discover"
            ? change.enabled
              ? "Shared follows enabled"
              : "Shared follows disabled"
            : notices[change.action],
        );
      }
    } catch (e) {
      if (seq.current === n)
        fail(
          e instanceof Error ? e.message : "Couldn’t load Friends. Try again.",
        );
    } finally {
      if (n === seq.current) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  const matches = suggestions(data);
  const received = data?.people.filter((p) => p.state === "incoming") ?? [];
  const sent = data?.people.filter((p) => p.state === "sent") ?? [];
  const contacts = (
    data?.people.filter((p) => p.state === "friends") ?? []
  ).sort((a, b) => (b.activeAt ?? 0) - (a.activeAt ?? 0));
  const newMessages = contacts.reduce((n, p) => n + (p.unread ?? 0), 0);
  const showDirectory =
    filter === "top" && !matches.length && !!data?.directory?.length;
  function launch(peer?: string, blend = false) {
    setOpen(true);
    setData(undefined);
    navigate(
      peer ? "Chats" : incoming ? "Requests" : unread ? "Chats" : "Find",
    );
    setFilter("top");
    fail("");
    openChat(peer ? { handle: peer, blend } : undefined);
    if (handle) void load(undefined, "top");
  }
  // Keep reader clicks queued while the lazy Friends bundle loads.
  useEffect(() => {
    if (!requested) return;
    launch(requested.peer, requested.blend);
    consumed?.();
  }, [requested]);
  function markRead() {
    if (
      !chat ||
      !data ||
      !contacts.some((p) => p.handle === chat.handle && p.unread)
    )
      return;
    const people = data.people.map((p) =>
      p.handle === chat.handle ? { ...p, unread: 0 } : p,
    );
    updated(
      received.length,
      false,
      people.reduce((n, p) => n + (p.unread ?? 0), 0),
    );
    setData({ ...data, people });
  }
  function entry(p: FriendRow, index: number) {
    const act = (action: "request" | "decline" | "accept" | "cancel") =>
      load({ action, handle: p.handle });
    const expanded = menu === p.handle;
    const matched = p.state === "match";
    const subtitle = reason(p, matched ? filter : "top");
    return (
      <li className="fpPerson" key={p.handle}>
        <div className="fpIdentity">
          <button
            className="fpSummary"
            aria-expanded={expanded}
            onClick={() => menuFor(expanded ? "" : p.handle)}
            title={"Details for @" + p.handle}
          >
            <span className="fpAvatar" aria-hidden>
              <Portrait card={p.card} handle={p.handle} />
              {matched && !searching && !showDirectory && index < 5 && (
                <b>{index + 1}</b>
              )}
            </span>
            <span className="fpName">
              <strong>{p.card?.name || "@" + p.handle}</strong>
              {p.card?.name && <small>@{p.handle}</small>}
              {(subtitle || !p.card?.name) && (
                <small>
                  {subtitle ||
                    (p.state === "friends"
                      ? "Friends"
                      : p.state === "sent"
                        ? "Request sent"
                        : p.state === "incoming"
                          ? "Wants to connect"
                          : "Public profile")}
                </small>
              )}
            </span>
            <ChevronDown aria-hidden />
          </button>
          {matched && (
            <button
              className="fpSolid fpAdd"
              aria-label={"Add @" + p.handle + " as a friend"}
              disabled={busy}
              onClick={() => act("request")}
            >
              <UserPlus />
              Add
            </button>
          )}
          {p.state === "sent" && (
            <button
              className="fpLight"
              disabled={busy}
              onClick={() => act("cancel")}
            >
              Cancel request
            </button>
          )}
        </div>
        {p.state === "friends" && (
          <div className="fpRow fpActions">
            <button
              className="fpSolid"
              onClick={() => {
                if (currentBlend?.handle === p.handle) {
                  dialog.current?.close();
                  currentBlend.focus();
                } else openChat({ handle: p.handle, blend: false });
              }}
            >
              <MessageCircle /> Chat {p.unread ? <b>{p.unread}</b> : null}
            </button>
            <button
              className="fpLight"
              onClick={() =>
                p.blendId
                  ? jump("Feed", p.blendId)
                  : openChat({ handle: p.handle, blend: true })
              }
            >
              <Blend /> {p.blendId ? "Open blend" : "Start blend"}
            </button>
          </div>
        )}
        {p.state === "incoming" && (
          <div className="fpRow">
            <button
              className="fpSolid"
              disabled={busy}
              onClick={() => act("accept")}
            >
              <Check /> Accept
            </button>
            <button
              className="fpLight"
              disabled={busy}
              onClick={() => act("decline")}
            >
              Decline
            </button>
          </div>
        )}
        {(expanded || p.state === "incoming") && p.count > 0 && (
          <div className="fpFeeds">
            <strong>
              {p.count === 1
                ? "Shared algorithm"
                : p.count + " shared algorithms"}
            </strong>
            {p.shared.map((f) => (
              <a
                key={f.id}
                href={"/?feed=" + encodeURIComponent(f.id)}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
                    e.preventDefault();
                    jump("Feed", f.id);
                  }
                }}
              >
                {f.name}
                <ArrowUpRight />
              </a>
            ))}
            {p.count > p.shared.length && (
              <small>+{p.count - p.shared.length} more</small>
            )}
          </div>
        )}
        {expanded && p.card?.bio && <p className="fpBio">{p.card.bio}</p>}
        {expanded && p.topicCount > 0 && (
          <div className="fpFeeds">
            <strong>
              {p.topicCount === 1
                ? "Shared interest"
                : p.topicCount + " shared interests"}
            </strong>
            {p.topics.map((t) => (
              <span key={t}>{t}</span>
            ))}
            {p.topicCount > p.topics.length && (
              <small>+{p.topicCount - p.topics.length} more</small>
            )}
          </div>
        )}
        {expanded && (
          <div className="fpRow">
            {p.state === "friends" && (
              <button
                className="fpLight"
                onClick={() => ask({ action: "remove", handle: p.handle })}
              >
                Remove friend
              </button>
            )}
            <button
              className="fpLight"
              onClick={() => ask({ action: "block", handle: p.handle })}
            >
              Block
            </button>
          </div>
        )}
      </li>
    );
  }
  const find = screen === "Find";
  const more = !!data?.next && find && !confirm && !searching;
  function empty() {
    const algo = filter === "algorithms";
    const interests =
      filter === "interests" || (!algo && data?.hasFeeds && !data?.hasTopics);
    const hasSignals = algo
      ? data?.hasFeeds
      : interests
        ? data?.hasTopics
        : data?.hasTopics || data?.hasFeeds;
    return (
      <div className="fpEmpty">
        <Pair />
        <h3>
          {hasSignals
            ? algo
              ? "No shared algorithms yet"
              : interests
                ? "No shared interests yet"
                : "No new matches yet"
            : interests
              ? "What are you into?"
              : algo
                ? "Find a feed you like"
                : "Find someone you know"}
        </h3>
        <p>
          {algo
            ? "Follow a public feed to find its creator and people who share their follows."
            : interests
              ? "We compare your topics with listed interests and topics from published feeds."
              : "Search by name or @handle. Suggestions appear when you share interests or feeds."}
        </p>
        <button
          className="fpSolid"
          onClick={() => jump(interests ? "Setup" : "Explore")}
        >
          {interests ? "Edit interests" : "Explore feeds"}
          <ArrowUpRight />
        </button>
        {!algo && !interests && (
          <button className="fpLight" onClick={() => jump("Setup")}>
            Edit interests
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <button
        ref={trigger}
        className="friendButton"
        title="Friends"
        aria-label={
          "Friends" +
          (incoming
            ? ", " +
              incoming +
              " incoming " +
              (incoming === 1 ? "request" : "requests")
            : "") +
          (unread
            ? ", " +
              unread +
              " unread " +
              (unread === 1 ? "message" : "messages")
            : "")
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => launch()}
      >
        <UsersRound aria-hidden />
        {incoming + unread > 0 && (
          <b aria-hidden>
            {incoming + unread > 99 ? "99+" : incoming + unread}
          </b>
        )}
      </button>
      {open &&
        createPortal(
          <dialog
            ref={dialog}
            className={chat ? "friendsPop directChat" : "friendsPop"}
            aria-labelledby="fp-title"
            onClose={() => {
              setOpen(false);
              openChat(undefined);
              search("");
              setResults(undefined);
              setData(undefined);
              setBusy(false);
            }}
            onClick={(e) => {
              if (e.target !== e.currentTarget) return;
              const r = e.currentTarget.getBoundingClientRect();
              if (
                e.clientX < r.left ||
                e.clientX > r.right ||
                e.clientY < r.top ||
                e.clientY > r.bottom
              )
                e.currentTarget.close();
            }}
          >
            {chat ? (
              <FriendChat
                key={chat.handle}
                handle={chat.handle}
                initialBlend={chat.blend}
                suggestions={topics}
                read={markRead}
                back={() => {
                  openChat(undefined);
                  navigate("Chats");
                  void load();
                }}
                close={() => dialog.current?.close()}
                openFeed={(id) => jump("Feed", id)}
                changed={() => onBlend?.()}
              />
            ) : (
              <>
                <div className="fpHead">
                  <div className="fpRow">
                    {screen === "Sharing" && (
                      <button
                        className="fpIcon"
                        aria-label="Back to suggestions"
                        onClick={() => navigate("Find")}
                      >
                        <ArrowLeft />
                      </button>
                    )}
                    <h2 id="fp-title">{find ? "Friends" : screen}</h2>
                    {handle && (
                      <>
                        <button
                          className="fpIcon"
                          title="Refresh Friends"
                          disabled={busy}
                          aria-label="Refresh Friends"
                          onClick={() => load()}
                        >
                          <RefreshCw />
                        </button>
                        {screen !== "Sharing" && (
                          <button
                            className="fpIcon"
                            aria-label="Friend settings"
                            title="Friend settings"
                            onClick={() => navigate("Sharing")}
                          >
                            <Settings2 />
                          </button>
                        )}
                      </>
                    )}
                    <button
                      className="fpIcon"
                      aria-label="Close Friends"
                      onClick={() => dialog.current?.close()}
                    >
                      <X />
                    </button>
                  </div>
                  {handle && find && !confirm && (
                    <div className="fpSearch">
                      <Search aria-hidden />
                      <input
                        type="search"
                        aria-label="Search friends"
                        placeholder="Search by name or @handle"
                        value={term}
                        maxLength={64}
                        autoComplete="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        onChange={(e) => {
                          search(e.target.value);
                          menuFor("");
                          say("");
                        }}
                      />
                    </div>
                  )}
                  {handle &&
                    find &&
                    !searching &&
                    !confirm &&
                    data &&
                    (data.hasTopics || data.hasFeeds) && (
                      <div
                        className="fpTabs"
                        role="group"
                        aria-label="Find friends by"
                      >
                        {names.map((f) => (
                          <button
                            key={f}
                            disabled={busy}
                            aria-pressed={filter === f}
                            onClick={() => {
                              if (filter !== f) load(undefined, f);
                            }}
                          >
                            {filters[f]}
                          </button>
                        ))}
                      </div>
                    )}
                </div>
                <div className="fpNote" aria-live="polite">
                  {error || notice || (!data && busy ? "Finding people…" : "")}
                  {error && (
                    <button
                      className="fpLight"
                      disabled={busy}
                      onClick={() => load()}
                    >
                      Retry
                    </button>
                  )}
                </div>
                <div
                  ref={list}
                  className="fpBody"
                  aria-busy={busy}
                  onScroll={(e) => {
                    const v = e.currentTarget;
                    if (
                      more &&
                      !busy &&
                      !error &&
                      v.scrollTop > 0 &&
                      v.scrollHeight - v.clientHeight - v.scrollTop < 28
                    )
                      load(undefined, filter, true);
                  }}
                >
                  {!handle ? (
                    <div className="fpEmpty">
                      <Pair />
                      <h3>Find your people.</h3>
                      <p>
                        Sign in to see who shares your algorithms and interests.
                        Your top five appear first.
                      </p>
                      <div className="fpRow">
                        <button
                          className="fpSolid"
                          onClick={() => jump("Login")}
                        >
                          Sign in
                        </button>
                        <button
                          className="fpLight"
                          onClick={() => jump("Join")}
                        >
                          Create account
                        </button>
                      </div>
                    </div>
                  ) : confirm ? (
                    <div className="fpEmpty">
                      <h3>
                        {confirm.action === "off"
                          ? "Stop sharing follows?"
                          : (confirm.action === "remove" ? "Remove" : "Block") +
                            " @" +
                            confirm.handle +
                            "?"}
                      </h3>
                      <p>
                        {confirm.action === "off"
                          ? "Your follows will be hidden and pending requests cancelled. You’ll keep your friends and public suggestions."
                          : confirm.action === "block"
                            ? "This deletes your chat and blend for both of you, and hides you from each other in Friends."
                            : "This deletes your chat and blend for both of you. You may still see each other in suggestions."}
                      </p>
                      <div className="fpRow">
                        <button
                          className="fpLight"
                          disabled={busy}
                          onClick={() => ask(undefined)}
                        >
                          Cancel
                        </button>
                        <button
                          className="fpSolid"
                          disabled={busy}
                          onClick={() =>
                            load(
                              confirm.action === "off"
                                ? { action: "discover", enabled: false }
                                : confirm,
                            )
                          }
                        >
                          {confirm.action === "off"
                            ? "Stop sharing"
                            : confirm.action === "remove"
                              ? "Remove"
                              : "Block"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    data && (
                      <>
                        {find &&
                          (searching ? (
                            <div className="fpSearchResults" aria-live="polite">
                              {query.length < 2 ? (
                                <p>Type at least two characters.</p>
                              ) : searchError ? (
                                <p>
                                  {searchError}{" "}
                                  <button
                                    className="fpLight"
                                    onClick={() => retry((n) => n + 1)}
                                  >
                                    Retry
                                  </button>
                                </p>
                              ) : !results ? (
                                <p>Searching…</p>
                              ) : !results.length ? (
                                <div className="fpEmpty">
                                  <h3>No people found</h3>
                                  <p>
                                    Check the @handle. Only listed profiles and
                                    your connections appear here.
                                  </p>
                                </div>
                              ) : (
                                <>
                                  <h3 className="fpKicker">Search results</h3>
                                  <ul>
                                    {results
                                      .map(
                                        (p) =>
                                          data.people.find(
                                            (f) => f.handle === p.handle,
                                          ) ?? p,
                                      )
                                      .map(entry)}
                                  </ul>
                                </>
                              )}
                            </div>
                          ) : showDirectory ? (
                            <>
                              <h3 className="fpKicker">People on Unfeed</h3>
                              <small>
                                No matches yet. Browse public profiles or search
                                above.
                              </small>
                              <ul>{data.directory?.map(entry)}</ul>
                            </>
                          ) : matches.length ? (
                            <>
                              <h3 className="fpKicker">
                                {matches.length >= 5
                                  ? "Top 5 for you"
                                  : "Suggested for you"}
                              </h3>
                              <ol>{matches.slice(0, 5).map(entry)}</ol>
                              {matches.length > 5 && (
                                <>
                                  <h3 className="fpKicker">More people</h3>
                                  <ol start={6}>
                                    {matches
                                      .slice(5)
                                      .map((p, i) => entry(p, i + 5))}
                                  </ol>
                                </>
                              )}
                              {more && (
                                <button
                                  className="fpMore"
                                  disabled={busy}
                                  onClick={() => load(undefined, filter, true)}
                                >
                                  {busy ? "Finding people…" : "Show more"}
                                  <ArrowDown />
                                </button>
                              )}
                            </>
                          ) : (
                            empty()
                          ))}
                        {screen === "Requests" &&
                          (received.length || sent.length ? (
                            <>
                              {received.length > 0 && (
                                <>
                                  <h3 className="fpKicker">Received</h3>
                                  <ul>{received.map(entry)}</ul>
                                </>
                              )}
                              {sent.length > 0 && (
                                <>
                                  <h3 className="fpKicker">Sent</h3>
                                  <ul>{sent.map(entry)}</ul>
                                </>
                              )}
                            </>
                          ) : (
                            <div className="fpEmpty">
                              <Pair />
                              <h3>No pending requests</h3>
                              <p>
                                Requests you send or receive will appear here.
                              </p>
                              <button
                                className="fpLight"
                                onClick={() => navigate("Find")}
                              >
                                Find friends
                              </button>
                            </div>
                          ))}
                        {screen === "Chats" &&
                          (contacts.length ? (
                            <ul>{contacts.map(entry)}</ul>
                          ) : (
                            <div className="fpEmpty">
                              <Pair />
                              <h3>Start a chat</h3>
                              <button
                                className="fpLight"
                                onClick={() => navigate("Find")}
                              >
                                Find friends
                              </button>
                            </div>
                          ))}
                        {screen === "Sharing" && (
                          <div className="fpSharing">
                            <h3>How your picks work</h3>
                            <p>
                              Shared algorithms carry the most weight. Shared
                              topics come from listed interests and public
                              feeds. Your own preferred topics help rank your
                              suggestions and stay private.
                            </p>
                            <h3>Who can find you</h3>
                            <p>
                              {data.hidden
                                ? "You’re hidden from suggestions and new friend searches."
                                : "People can search for your public profile or find you through published feeds and shared interests."}
                            </p>
                            <button
                              className="fpLight"
                              onClick={() => jump("Profile")}
                            >
                              Edit visibility <ArrowUpRight />
                            </button>
                            {!data.hidden && (
                              <>
                                <h3>Shared follows</h3>
                                <p>
                                  Also show your handle and public feeds you
                                  both follow to people who share their follows.
                                </p>
                                <button
                                  className="fpSolid"
                                  disabled={busy}
                                  onClick={() =>
                                    data.enabled
                                      ? ask({ action: "off" })
                                      : load({
                                          action: "discover",
                                          enabled: true,
                                        })
                                  }
                                >
                                  {data.enabled
                                    ? "Stop sharing follows"
                                    : "Share mutual follows"}
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </>
                    )
                  )}
                </div>
                {handle && data && !confirm && (
                  <div className="fpFoot">
                    <button
                      aria-pressed={find}
                      onClick={() => navigate("Find")}
                    >
                      <Search /> Find
                    </button>
                    <button
                      aria-pressed={screen === "Chats"}
                      onClick={() => navigate("Chats")}
                    >
                      <MessageCircle /> Chats
                      {newMessages > 0 && <b>{newMessages}</b>}
                    </button>
                    <button
                      aria-pressed={screen === "Requests"}
                      onClick={() => navigate("Requests")}
                    >
                      <Inbox /> Requests
                      {received.length > 0 && <b>{received.length}</b>}
                    </button>
                  </div>
                )}
              </>
            )}
          </dialog>,
          document.body,
        )}
    </>
  );
}
