"use client";

import { useEffect, useRef, useState, useLayoutEffect } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Maximize2,
  Minimize2,
  Blend,
  SlidersHorizontal,
  MessageCircle,
  RotateCcw,
  Check,
  Plus,
  Reply,
  Send,
  X,
} from "lucide-react";
import type {
  Conversation,
  ConversationRequest,
  Quote,
  SharedPost,
} from "../lib/conversation";
import { api } from "./client-api";
import { SignalMixer } from "./ranking-controls";
import { base } from "../lib/model";

type Change = NonNullable<ConversationRequest["change"]>;
export type Intent = {
  blend?: boolean;
  reply?: Quote;
  post?: SharedPost;
};
type Props = {
  handle: string;
  initialBlend: boolean;
  suggestions: string[];
  close?: () => void;
  back?: () => void;
  openFeed?: (id: string) => void;
  read: (count: number) => void;
  changed: (rerank?: boolean) => void;
  reader?: {
    room: string;
    intent?: Intent;
    consume: () => void;
    active: boolean;
    inline: boolean;
    expand: () => void;
  };
};
const clock = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});
const day = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});
const key = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
function unique(values: string[]) {
  const seen = new Set<string>();
  return values
    .map((t) => t.trim().replace(/\s+/g, " "))
    .filter((t) => {
      if (!t || seen.has(key(t))) return false;
      seen.add(key(t));
      return true;
    });
}

export function FriendChat({
  handle,
  initialBlend,
  suggestions,
  close,
  back,
  openFeed,
  read,
  changed,
  reader,
}: Props) {
  const [editing, showBlend] = useState(initialBlend);
  const blend = reader?.inline || editing;
  const [mix, setMix] = useState<Conversation["weights"]>();
  const [saved, setSaved] = useState(false);
  const [room, setRoom] = useState<Conversation>();
  const [draft, edit] = useState("");
  const [reply, setReply] = useState<Quote>();
  const [post, setPost] = useState<SharedPost>();
  const [picks, choose] = useState<string[]>();
  const [topic, typeTopic] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [older, setOlder] = useState(false);
  const [error, fail] = useState("");
  const [offline, setOffline] = useState("");
  const [below, unreadBelow] = useState(false);
  const history = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const composer = useRef<HTMLTextAreaElement>(null);
  const topicInput = useRef<HTMLInputElement>(null);
  const latest = useRef<Conversation | undefined>(undefined);
  const reading = useRef<AbortController | null>(null);
  const retry = useRef<Change | undefined>(undefined);
  const acknowledged = useRef(0);
  const stick = useRef<number | null>(0);
  const busyRef = useRef(false);
  const revoked = useRef(false);
  const panel = useRef(blend);
  const callbacks = useRef({ read, changed });
  const focus = useRef(false);
  const intent = reader?.intent;
  const active = reader?.active ?? true;
  const inDialog = !!close;
  const [expanded, setExpanded] = useState(false);
  const anchor = useRef<{ row: Element; fraction: number } | null>(null);

  // Keep the first visible message in place when lines reflow at the new width.
  function resizeChat(full: boolean) {
    const log = history.current;
    if (log && !atEnd()) {
      const top = log.getBoundingClientRect().top;
      const row = Array.from(log.children).find(
        (node) => node.getBoundingClientRect().bottom > top,
      );
      if (row) {
        const rect = row.getBoundingClientRect();
        // A long message can shrink below the previous pixel offset.
        anchor.current = {
          row,
          fraction: (top - rect.top) / Math.max(rect.height, 1),
        };
      }
    }
    setExpanded(full);
  }
  useLayoutEffect(() => {
    const log = history.current;
    const prior = anchor.current;
    anchor.current = null;
    if (!log) return;
    if (prior && log.contains(prior.row)) {
      const rect = prior.row.getBoundingClientRect();
      log.scrollTop +=
        rect.top - log.getBoundingClientRect().top + prior.fraction * rect.height;
    } else if (following.current) {
      log.scrollTop = log.scrollHeight;
    }
  }, [expanded]);
  useLayoutEffect(() => {
    if (!inDialog || !active) {
      setExpanded(false);
      return;
    }
    const dialog = header.current?.closest("dialog");
    if (!dialog || !expanded) return;
    function restore(event: Event) {
      event.preventDefault();
      resizeChat(false);
    }
    // A browser may make repeated native cancel events non-cancelable.
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.isComposing) restore(event);
    }
    dialog.addEventListener("keydown", escape);
    dialog.addEventListener("cancel", restore);
    return () => {
      dialog.removeEventListener("keydown", escape);
      dialog.removeEventListener("cancel", restore);
    };
  }, [active, inDialog, expanded]);

  // On phones the keyboard can shrink the visual viewport without changing dvh.
  useEffect(() => {
    const element = header.current?.closest("dialog");
    const view = window.visualViewport;
    if (!inDialog || !active || !view || !element) return;
    const fit = () => {
      const scaled = view.scale !== 1;
      element.style.setProperty(
        "--chat-height",
        (scaled ? innerHeight : view.height) + "px",
      );
      element.style.setProperty(
        "--chat-offset",
        (scaled ? 0 : view.offsetTop) + "px",
      );
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
      element.style.removeProperty("--chat-height");
      element.style.removeProperty("--chat-offset");
    };
  }, [active, inDialog]);
  useLayoutEffect(() => {
    panel.current = blend;
    callbacks.current = { read, changed };
    if (focus.current && !busy && room && !intent) {
      const target = blend ? topicInput.current : composer.current;
      target?.focus({ preventScroll: true });
      focus.current = false;
    }
  });
  useEffect(() => {
    if (!intent || !reader || busy || !active) return;
    showBlend(!!intent.blend);
    if (intent.post || intent.reply) {
      setPost(intent.post);
      setReply(intent.reply);
    }
    stick.current = 0;
    focus.current = true;
    reader.consume();
  }, [intent, busy, active]);
  useLayoutEffect(() => {
    const el = history.current;
    if (!el || stick.current === null) return;
    el.scrollTop = el.scrollHeight - stick.current;
    following.current = !stick.current || atEnd();
    if (!stick.current) unreadBelow(false);
    stick.current = null;
  }, [room, blend, post, reply, intent]);
  // Moving the portal between the rail and the dialog resets scrollTop.
  // Keep a conversation at the bottom unless the reader scrolled up.
  const loaded = !!room;
  useLayoutEffect(() => {
    const el = history.current;
    if (!el || !active) return;
    const resize = new ResizeObserver(() => {
      if (el.clientHeight && following.current) el.scrollTop = el.scrollHeight;
    });
    resize.observe(el);
    return () => resize.disconnect();
  }, [active, blend, loaded, inDialog]);
  function atEnd() {
    const el = history.current;
    return !!el && el.scrollHeight - el.clientHeight - el.scrollTop < 45;
  }
  function visible() {
    const el = history.current;
    if (!el || document.hidden || !document.hasFocus() || !el.clientHeight)
      return false;
    const rect = el.getBoundingClientRect();
    return (
      rect.bottom > 0 &&
      rect.bottom <= innerHeight + 1 &&
      (!document.querySelector("dialog:modal") || !!el.closest("dialog:modal"))
    );
  }
  function unavailable(reason: string) {
    revoked.current = true;
    latest.current = undefined;
    setRoom(undefined);
    edit("");
    choose(undefined);
    setMix(undefined);
    setReply(undefined);
    setPost(undefined);
    setNote("");
    typeTopic("");
    retry.current = undefined;
    fail(reason);
    if (reader) callbacks.current.changed();
  }
  async function sync(change?: Change, previous = false) {
    if (
      revoked.current ||
      busyRef.current ||
      (reading.current && !change && !previous)
    )
      return;
    reading.current?.abort();
    const controller = new AbortController();
    reading.current = controller;
    const prior = latest.current;
    const tail = prior?.messages.at(-1)?.id;
    const seen =
      !previous &&
      !panel.current &&
      visible() &&
      tail &&
      tail > acknowledged.current &&
      atEnd()
        ? tail
        : undefined;
    if (change || previous) {
      busyRef.current = true;
      setBusy(true);
      fail("");
    }
    try {
      const result: Conversation = await api(
        {
          op: "conversation",
          handle,
          room: reader?.room ?? prior?.room,
          change,
          seen,
          after: previous ? undefined : tail,
          before: previous ? prior?.messages[0]?.id : undefined,
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (
        (prior && result.room !== prior.room) ||
        (reader && reader.room !== result.room)
      ) {
        unavailable("This friendship changed. Reopen the chat.");
        return;
      }
      const box = history.current;
      const pinned = !box || atEnd();
      if (seen) {
        acknowledged.current = seen;
        if (result.readCount) callbacks.current.read(result.readCount);
      }
      setOffline("");
      if (change) {
        retry.current = undefined;
        if (change.kind === "text") {
          edit("");
          setPost(undefined);
          setReply(undefined);
          focus.current = true;
        } else {
          choose(undefined);
          typeTopic("");
          setNote("");
          setMix(undefined);
          setSaved(true);
          if (reader && !reader.inline) close?.();
        }
      }
      if (previous || !prior) setOlder(result.more);
      if (
        !prior ||
        result.messages.length ||
        result.revision !== prior.revision ||
        previous
      ) {
        const entries = prior?.messages ?? [];
        const messages = previous
          ? [...result.messages, ...entries]
          : [...entries, ...result.messages];
        if (previous && box) stick.current = box.scrollHeight - box.scrollTop;
        else if (change || pinned) stick.current = 0;
        else if (result.messages.length) unreadBelow(true);
        latest.current = { ...result, messages };
        setRoom(latest.current);
      }
      if (
        prior &&
        (result.revision !== prior.revision ||
          (!previous && result.messages.some((m) => m.post)))
      )
        callbacks.current.changed(
          change?.kind === "topics" && !!change.weights,
        );
    } catch (e) {
      if (!controller.signal.aborted) {
        const reason = e instanceof Error ? e.message : "Couldn’t reach chat.";
        if (reason.startsWith("Chat unavailable")) unavailable(reason);
        else if (change || previous) fail(reason);
        else setOffline(reason);
      }
    } finally {
      if (reading.current === controller) {
        reading.current = null;
        busyRef.current = false;
        setBusy(false);
      }
    }
  }
  useEffect(() => {
    if (!active) return;
    if (!blend) stick.current = 0;
    const update = () => {
      if (!document.hidden && navigator.onLine) void sync();
    };
    void sync();
    const interval = setInterval(update, 7000);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("online", update);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("online", update);
      window.removeEventListener("focus", update);
      reading.current?.abort();
      reading.current = null;
      busyRef.current = false;
      setBusy(false);
    };
  }, [handle, active]);
  useEffect(() => {
    if (!active || blend || !room?.messages.length) return;
    const last = room.messages.at(-1)!;
    if (!last.mine && last.id > acknowledged.current && visible() && atEnd())
      void sync();
  }, [room, blend, active]);

  function submit(command: Change) {
    if (!room || busyRef.current) return;
    const old = retry.current;
    // Reuse the original nonce after a timeout, including for post notes.
    if (
      old &&
      JSON.stringify({ ...command, nonce: old.nonce }) === JSON.stringify(old)
    )
      command = old;
    retry.current = command;
    void sync(command);
  }
  function selectPanel(topics: boolean) {
    stick.current = 0;
    if (!topics && reader?.inline) reader.expand();
    showBlend(topics);
    focus.current = true;
    fail("");
  }
  const selected = picks ?? room?.mine ?? [];
  const topics = unique([...selected, ...topic.split(",")]);
  const invalid = topics.length > 4 || topics.some((t) => t.length > 50);
  const topicsDirty =
    JSON.stringify(topics) !== JSON.stringify(room?.mine ?? []);
  const weights = mix ?? room?.weights ?? base.weights;
  const rankingDirty = weights.some((v, i) => v !== room?.weights[i]);
  const dirty = topicsDirty || rankingDirty;
  const canSave =
    dirty &&
    !busy &&
    !invalid &&
    weights.some(Boolean) &&
    !!(room?.feed || topics.length);
  useEffect(() => {
    if (!saved) return;
    if (dirty) {
      setSaved(false);
      return;
    }
    const timer = setTimeout(() => setSaved(false), 2000);
    return () => clearTimeout(timer);
  }, [dirty, saved]);
  const hints = unique(suggestions)
    .filter(
      (t) =>
        t.length <= 50 &&
        !t.includes(",") &&
        !topics.some((p) => key(p) === key(t)),
    )
    .slice(0, 4);
  const add = () => {
    if (!invalid && topic.trim()) {
      choose(topics);
      typeTopic("");
      fail("");
      topicInput.current?.focus();
    }
  };
  const who = (mine: boolean) => (mine ? "You" : "@" + handle);
  const label = (m: Quote) => m.body || "Changed the blend topics";
  // Only the current two lists are stored. Never reconstruct a withdrawn
  // topic from an old message or attribute a later edit to an earlier note.
  const myEdit = room?.messages.findLast(
    (row) => row.mine && row.topicCount != null,
  );
  const theirEdit = room?.messages.findLast(
    (row) => !row.mine && row.topicCount != null,
  );
  function topicSummary(m: Conversation["messages"][number]) {
    if (m.topicCount === 0)
      return m.mine
        ? "You cleared your topics"
        : "@" + handle + " cleared their topics";
    if (m.topicCount == null) return who(m.mine) + " updated the blend";
    const latestEdit = m.mine ? myEdit : theirEdit;
    const terms = m.mine ? room?.mine : room?.theirs;
    const names =
      latestEdit?.id === m.id && terms?.length === m.topicCount
        ? terms.slice(0, 2).join(" · ") +
          (terms.length > 2 ? " +" + (terms.length - 2) : "")
        : m.topicCount + (m.topicCount === 1 ? " topic" : " topics");
    return who(m.mine) + " picked " + names;
  }
  return (
    <>
      <div className="fpHead fpChatHead" ref={header}>
        <div className="fpRow">
          {back && (
            <button
              className="fpIcon"
              onClick={back}
              aria-label="Back to chats"
            >
              <ArrowLeft />
            </button>
          )}
          {!blend && (
            <span className="fpInitial" aria-hidden="true">
              {handle[0]?.toUpperCase()}
            </span>
          )}
          <h2
            id={reader ? "blend-room-title" : "fp-title"}
            title={"@" + handle}
          >
            {blend && reader ? "Tune blend" : "@" + handle}
          </h2>
          {blend && (
            <button className="fpToChat" onClick={() => selectPanel(false)}>
              <MessageCircle /> Chat
            </button>
          )}
          {!blend && room && (
            <>
              {room.feed && openFeed && (
                <button
                  className="fpIcon"
                  title="Open blend"
                  aria-label="Open blend"
                  onClick={() => openFeed(room.feed!)}
                >
                  <ArrowUpRight />
                </button>
              )}
              {room.feed || reader ? (
                <button
                  className="fpEditTopics"
                  title="Tune blend"
                  aria-label="Tune blend"
                  onClick={() => selectPanel(true)}
                >
                  <SlidersHorizontal /> <span>Tune</span>
                </button>
              ) : (
                <button
                  className="fpEditTopics fpLight"
                  title="Blend"
                  aria-label="Blend"
                  onClick={() => selectPanel(true)}
                >
                  <Blend /> <span>Blend</span>
                </button>
              )}
            </>
          )}
          {inDialog && (
            <button
              type="button"
              className="fpIcon fpResize"
              title={expanded ? "Exit full screen" : "Full screen"}
              aria-label={expanded ? "Exit full screen" : "Full screen"}
              onClick={() => resizeChat(!expanded)}
              data-expanded={expanded}
            >
              {expanded ? <Minimize2 /> : <Maximize2 />}
            </button>
          )}
          {close && (
            <button
              className="fpIcon"
              onClick={close}
              aria-label={reader ? "Close chat" : "Close Friends"}
            >
              <X />
            </button>
          )}
        </div>
      </div>
      {(error || offline) && (
        <div className="fpNote" role="alert">
          {error || offline}
          {offline && (
            <button className="fpLight" onClick={() => void sync()}>
              Retry
            </button>
          )}
        </div>
      )}
      {!room ? (
        !error &&
        !offline && (
          <div className="fpBody" role="status">
            {blend ? "Loading blend…" : "Opening chat…"}
          </div>
        )
      ) : blend ? (
        <form
          className="fpTuner"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSave)
              submit({
                kind: "topics",
                room: room.room,
                nonce: crypto.randomUUID(),
                topics,
                weights: rankingDirty ? weights : undefined,
                revision: room.revision,
                note: topicsDirty && note.trim() ? note.trim() : undefined,
              });
          }}
        >
          <div className="fpBody fpMix">
            <div className="fpOwn">
              <label htmlFor="fp-topics">
                Your topics <small>{topics.length}/4</small>
              </label>
              {!!selected.length && (
                <div className="fpHints fpSelected">
                  {selected.map((t) => (
                    <button
                      key={t}
                      type="button"
                      disabled={busy}
                      aria-label={"Remove " + t}
                      onClick={() => choose(selected.filter((v) => v !== t))}
                    >
                      {t} <X />
                    </button>
                  ))}
                </div>
              )}
              {(selected.length < 4 || !!topic) && (
                <div className="fpTopicInput">
                  <input
                    id="fp-topics"
                    ref={topicInput}
                    value={topic}
                    autoComplete="off"
                    disabled={busy}
                    placeholder="Add a topic"
                    maxLength={206}
                    onChange={(e) => {
                      typeTopic(e.target.value);
                      fail("");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        add();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="fpIcon"
                    aria-label="Add topic"
                    disabled={invalid || busy || !topic.trim()}
                    onClick={add}
                  >
                    <Plus />
                  </button>
                </div>
              )}
              {invalid ? (
                <small role="alert">
                  Use up to four topics, 50 characters each.
                </small>
              ) : (
                !room.feed &&
                topics.length < 4 && (
                  <div className="fpHints">
                    {hints.map((t) => (
                      <button
                        key={t}
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          choose([...topics, t]);
                          typeTopic("");
                          fail("");
                        }}
                      >
                        + {t}
                      </button>
                    ))}
                  </div>
                )
              )}
              {topicsDirty && (
                <textarea
                  rows={1}
                  maxLength={280}
                  disabled={busy}
                  value={note}
                  aria-label="Note for this topic change"
                  placeholder="Note (optional)"
                  onChange={(e) => setNote(e.target.value)}
                />
              )}
            </div>
            {!!room.theirs.length && (
              <div className="fpPicks">
                <strong>{reader ? "@" + handle : "Their topics"}</strong>
                <div className="fpFeeds">
                  {room.theirs.map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                </div>
              </div>
            )}
            {(room.feed || topics.length > 0) && (
              <div className="fpRanking" role="group" aria-label="Your ranking">
                <div className="fpRankingTitle">
                  <strong>Your ranking</strong>
                  <button
                    type="button"
                    className="fpIcon"
                    disabled={
                      busy || weights.every((w, i) => w === base.weights[i])
                    }
                    aria-label="Reset ranking"
                    title="Reset ranking"
                    onClick={() => setMix(base.weights)}
                  >
                    <RotateCcw />
                  </button>
                </div>
                <SignalMixer
                  compact
                  weights={weights}
                  change={setMix}
                  disabled={busy}
                />
                {!weights.some(Boolean) && (
                  <small role="alert">
                    Keep at least one slider above zero.
                  </small>
                )}
              </div>
            )}
          </div>
          {(dirty || saved || !reader) && (
            <div className="fpApply">
              {dirty && (
                <button
                  type="button"
                  className="fpLight"
                  disabled={busy}
                  onClick={() => {
                    setMix(undefined);
                    choose(undefined);
                    typeTopic("");
                    setNote("");
                    fail("");
                  }}
                >
                  Cancel
                </button>
              )}
              {!dirty && room.feed && openFeed ? (
                <button
                  type="button"
                  className="fpSolid"
                  onClick={() => openFeed(room.feed!)}
                >
                  Open blend <ArrowUpRight />
                </button>
              ) : (
                <button type="submit" className="fpSolid" disabled={!canSave}>
                  {busy ? (
                    "Saving…"
                  ) : saved && !dirty ? (
                    <>
                      <Check /> Saved
                    </>
                  ) : !room.feed ? (
                    "Start blend"
                  ) : topicsDirty && !topics.length ? (
                    "Remove my topics"
                  ) : (
                    "Save changes"
                  )}
                </button>
              )}
            </div>
          )}
        </form>
      ) : (
        <>
          <div
            className="fpBody fpHistory"
            ref={history}
            role="log"
            aria-label={"Messages with @" + handle}
            aria-live="polite"
            onScroll={() => {
              if (!history.current?.clientHeight) return;
              following.current = atEnd();
              if (following.current) unreadBelow(false);
            }}
          >
            {older && (
              <button
                disabled={busy}
                className="fpMore"
                onClick={() => void sync(undefined, true)}
              >
                Earlier messages
              </button>
            )}
            {!room.messages.length && (
              <div className="fpEmpty">
                <h3>Say hi to @{handle}</h3>
              </div>
            )}
            {room.messages.map((m, i) => {
              const sent = new Date(m.sent);
              const event = m.topicCount != null || m.body === null;
              const previous = room.messages[i - 1];
              return (
                <div key={m.id}>
                  {(!previous ||
                    day.format(new Date(previous.sent)) !==
                      day.format(sent)) && (
                    <div className="fpDate">{day.format(sent)}</div>
                  )}
                  {event && (
                    <button
                      className="fpEvent"
                      onClick={() => selectPanel(true)}
                    >
                      <Blend /> {topicSummary(m)}
                    </button>
                  )}
                  {m.body && (
                    <div className="fpMessage" data-mine={m.mine}>
                      <div className="fpBubble">
                        {m.reply && (
                          <blockquote>
                            <b>{who(m.reply.mine)}</b>
                            <span>{label(m.reply)}</span>
                          </blockquote>
                        )}
                        {m.post && (
                          <a
                            className="fpShared"
                            href={m.post.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <b>
                              {m.post.sample ? "Sample · " : ""}
                              {m.post.source} <ArrowUpRight />
                            </b>
                            <span>{m.post.title}</span>
                          </a>
                        )}
                        {m.unavailable && <small>Post unavailable</small>}
                        <div dir="auto">{m.body}</div>
                      </div>
                      <div className="fpMeta">
                        <time title={sent.toLocaleString()} dateTime={m.sent}>
                          {clock.format(sent)}
                        </time>
                        <button
                          title="Reply"
                          aria-label={"Reply to " + who(m.mine)}
                          disabled={busy}
                          onClick={() => {
                            setReply(m);
                            setPost(undefined);
                            focus.current = true;
                          }}
                        >
                          <Reply />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {below && (
            <button
              className="fpJump"
              onClick={() =>
                history.current?.scrollTo(0, history.current.scrollHeight)
              }
            >
              New messages ↓
            </button>
          )}
          {(post || reply) && (
            <div className="fpContext">
              <div>
                <strong>
                  {post
                    ? "Your pick · " + post.source
                    : "Replying to " +
                      (reply?.mine ? "yourself" : "@" + handle)}
                </strong>
                <p>{post?.title || (reply && label(reply))}</p>
              </div>
              <button
                className="fpIcon"
                aria-label="Clear attachment"
                disabled={busy}
                onClick={() => {
                  setPost(undefined);
                  setReply(undefined);
                  focus.current = true;
                }}
              >
                <X />
              </button>
            </div>
          )}
          <form
            className="fpCompose"
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim())
                submit({
                  kind: "text",
                  body: draft.trim(),
                  room: room.room,
                  nonce: crypto.randomUUID(),
                  replyTo: reply?.id,
                  postId: post?.id,
                });
            }}
          >
            <textarea
              ref={composer}
              aria-label={"Message @" + handle}
              placeholder={post ? "Add a note…" : "Message…"}
              rows={1}
              value={draft}
              maxLength={1200}
              autoComplete="off"
              readOnly={busy}
              onChange={(e) => {
                edit(e.target.value);
                fail("");
              }}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  matchMedia("(pointer:fine)").matches
                ) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <button
              className="fpSolid"
              aria-label={post ? "Send pick" : "Send message"}
              disabled={busy || !draft.trim()}
            >
              <Send />
            </button>
          </form>
        </>
      )}
    </>
  );
}
