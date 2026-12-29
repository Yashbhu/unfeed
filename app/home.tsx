"use client";
import {
  ReaderSession,
  viewKey as screenKey,
  reflect,
  pendingReaction,
} from "../lib/reader-session";
import {
  firstWindow,
  windowCap,
  readingWindow,
  pageStep,
  keepPlace,
} from "../lib/reading-window";
import type { Card, MyCard } from "../lib/profile";
import { useViewerGuard } from "./session";
import { invitedTopics } from "../lib/topic-invite";
import { TopicLink } from "./topic-link";
import { ActiveFilters, FeedBoundary } from "./reader-refinements";
import { graphTrigger, ReaderNav } from "./reader-nav";
import { FeedRun, differentSelection } from "../lib/feed-run";
import { PostMedia } from "./post-media";
import { mediaAction } from "../lib/media";
import { postImage } from "../lib/platforms";
import type { Selection } from "../lib/source-selection";
import { SourcePicker, selectionValid, TopicSearch } from "./source-picker";
import { FeedControls } from "./feed-controls";
import { Terms } from "./terms";
import { branches, branchId } from "../lib/personal";
import { LanguagePicker, languageName } from "./language-picker";
import { FeedArt } from "./feed-art";
import { rankingKey } from "../lib/market";
import { Market } from "./market";
import { AgePicker, TuneTopics, ages } from "./feed-tuning";
import { defaultHomeHours } from "../lib/model";
import { Brand } from "./source-picker";
import dynamic from "next/dynamic";
const StickerShop = dynamic(() =>
  import("./sticker-shop").then((m) => m.StickerShop),
);
const RenameFeed = dynamic(() =>
  import("./feed-identity").then((m) => m.RenameFeed),
);
const Setup = dynamic(() => import("./onboarding").then((m) => m.Setup));
const Editor = dynamic(() => import("./editor").then((m) => m.Editor));
const Profile = dynamic(() => import("./spaces").then((m) => m.Profile));
const Login = dynamic(() => import("./spaces").then((m) => m.Login));
const Studio = dynamic(() => import("./spaces").then((m) => m.Studio));
const People = dynamic(() => import("./spaces").then((m) => m.People));
const Friends = dynamic(() => import("./friends").then((m) => m.Friends));
import type { Intent } from "./friend-chat";
import { BlendPicks, BlendAction, BlendMatch } from "./blend-actions";
const BlendRoom = dynamic(
  () => import("./blend-room").then((m) => m.BlendRoom),
  { ssr: false },
);
const Advanced = dynamic(() => import("./advanced").then((m) => m.Advanced), {
  ssr: false,
});
import { GraphPanel, type MapTarget } from "./graph-loader";
import type { VectorLink } from "../lib/vectors";
import { useLayoutEffect } from "react";
import { Continue, anchorPost } from "./flow";
import { z } from "zod";
const readerRoute = z.string();
import {
  usePositions,
  reader,
  studioDraft,
  layoutOverride,
  builder,
  draftKey,
  loadView,
  storeView,
  readLookup,
  stageLookup,
} from "./memory";
import { usePostLookup, type PostLookup } from "./use-post-lookup";
import { safeKeyword } from "../lib/topics";
import {
  Borders,
  Handles,
  templates,
  tiles,
  layoutStyle,
  mascotHeight,
  toggle,
  type Tile,
  type Canvas,
} from "./canvas";
import { Layer, Mascot, NavbarPins } from "./decals";
import { dimensions, Dividers } from "./board";
import { excerpt } from "../lib/excerpt";
import { api, feedRequest, recordEvent } from "./client-api";
import { refreshGate } from "../lib/reader-refresh";
import { appearance, applyAppearance, saveAppearance } from "../lib/appearance";
import { readerStyle, original, type Theme } from "../lib/model";
import { House, Palette, LayoutGrid, List } from "lucide-react";
import { addTopics, libraryTopics, recentExamples } from "../lib/tour";
import { Landing } from "./landing";
import { Computer } from "./net-art";
import { Edition } from "./edition";
import { useEffect, useState, useRef, useMemo } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  Compass,
  GitFork,
  Heart,
  Link2,
  MessageCircle,
  Plus,
  RefreshCw,
  LockKeyhole,
  SlidersHorizontal,
  Sparkles,
  Ellipsis,
  Search,
  Orbit,
  ExternalLink,
  X,
  EyeOff,
  ThumbsDown,
  Flag,
  VolumeX,
  Info,
  ChevronDown,
  Users,
  Network,
  Pencil,
} from "lucide-react";
import { base, signals, type Algo, type Config, type Pref } from "../lib/model";
import { availableSources, sources, type Source } from "../lib/platforms";
import { pageTitle, feedSummary } from "../lib/public-pages";
import type { Ranked, History } from "../lib/rank";
export type State = {
  syncVersion?: string;
  asOf?: number;
  hasMore?: boolean;
  windowFull?: boolean;
  viewerTag?: string;
  card?: MyCard | null;
  friendRequests?: number;
  friendUnread?: number;
  handle: string | null;
  storageHandle?: string | null;
  people: {
    card?: Card | null;
    handle: string;
    mode: string | null;
    topics: string[];
  }[];
  algos: Algo[];
  prefs: Pref;
  items: Ranked[];
  languages?: string[];
  languageMiss?: boolean;
  graph?: Record<string, string[]>;
  links?: VectorLink[];
  semantic?: boolean;
  day?: number;
  entries?: import("../lib/discovery").Entry[];
  signals?: { topic: string; strength: number }[];
  history: History;
  samples: boolean;
  topicProviders?: Source[];
  coverage: { source: string; total: number; fetched: string }[];
  versions: { revision: number; config: Config }[];
};
const postDate = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const nav = ["Home", "Explore", "My feeds", "Saved", "Studio", "Profile"];
const split = (v: string) =>
  v
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
const short = (n: number) =>
  Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
export default function Home({
  initialData,
  initialPage,
  initialId,
  clerkEnabled,
  googleEnabled,
  loginFailed,
}: {
  clerkEnabled: boolean;
  googleEnabled: boolean;
  loginFailed: boolean;
  initialData?: State;
  initialPage: string;
  initialId: string;
}) {
  const [data, set] = useState<State | undefined>(initialData),
    [page, go] = useState(initialPage),
    [id, select] = useState(initialId),
    [filter, filterBy] = useState("All"),
    [error, fail] = useState(""),
    [notice, say] = useState(""),
    [busy, lock] = useState(false);
  useViewerGuard(initialData?.viewerTag ?? data?.viewerTag);
  const [editor, edit] = useState<{
      initial: Config;
      requested?: boolean;
      original?: Algo;
      fork?: string;
      advanced?: boolean;
    }>(),
    [preview, show] = useState<Config>(),
    [prefs, personalize] = useState<Pref>();
  const [suggestions, setSuggestions] = useState<{
    key: string;
    ideas: string[];
  }>();
  const [rename, renameFeed] = useState<Algo>();
  const [sourcesFirst, setSourcesFirst] = useState(false);
  const [topicDraft, setTopicDraft] = useState("");
  const [showOptions, setOptions] = useState(false);
  const [exploreKey, showBeyond] = useState<string>();
  const focusHome = page === "Home" && !editor;
  useEffect(() => {
    if (!focusHome) {
      setOptions(false);
      showBeyond(undefined);
    }
  }, [focusHome]);
  function preferences(sourcesFirst = false) {
    if (!data) return;
    fail("");
    setSourcesFirst(sourcesFirst);
    setOptions(false);
    setTopicDraft("");
    personalize(data.prefs);
  }
  const [rankPanel, openAdvanced] = useState<{ topic?: string }>();
  const graphPanel = useRef<((target: MapTarget) => void) | null>(null);
  function openMap(target: MapTarget) {
    graphPanel.current?.(target);
  }
  const [undo, remember] = useState<string>();
  const report = (id: string) => {
    const reason = window.prompt("What should we review? (3–300 characters)");
    if (reason) act({ op: "report", id, reason }, "Report received");
  };
  const [incoming, countNew] = useState(0);
  const lastAuto = useRef({ key: "", at: 0 });
  const [selection, track] = useState<
    Selection & { scope: string; at: number; handle: string; settled?: boolean }
  >();
  function watchSelection(result?: Selection, scope = "") {
    if (!result || !data?.handle) return;
    if (result.checking && !scope) {
      const current = { ...result, handle: data.handle, scope, at: Date.now() };
      track(current);
      // Do not wait for the slowest provider to render our initial library.
      // Each provider commits independently. The final read picks up late rows.
      const finish = (report?: Selection) => {
        views.clear();
        track((previous) =>
          previous === current
            ? {
                ...(report ?? { missing: [], unavailable: true }),
                scope,
                handle: current.handle,
                settled: true,
                at: Date.now(),
              }
            : previous,
        );
      };
      void api({ op: "checkTopics" }).then(
        (r) => finish(r.selection),
        () => finish(),
      );
      return;
    }
    track(
      result.background ||
        result.search ||
        result.missing.length ||
        result.unavailable
        ? { ...result, handle: data.handle, scope, at: Date.now() }
        : undefined,
    );
  }
  const pendingSelection =
    selection &&
    selection.handle === data?.handle &&
    !editor &&
    (selection.scope
      ? page === "Feed" && id === selection.scope
      : page === "Home") &&
    !data?.prefs.paused
      ? selection
      : undefined;
  useEffect(() => {
    if (!selection) return;
    const timer = setTimeout(
      () => track(undefined),
      selection.background || selection.checking
        ? 45000
        : selection.search || selection.settled
          ? 15000
          : 180000,
    );
    return () => clearTimeout(timer);
  }, [selection]);
  const [waiting, wait] = useState(false);
  const [sort, sortBy] = useState("personal");
  const sorts = [
    ["personal", "Ranked"],
    ["latest", "Latest"],
    ["relevance", "On topic"],
  ] as const;
  function chooseChannel(s: string) {
    if (filter === s) return;
    currentChannel.current = sources.find((value) => value === s);
    filterBy(s);
    depth.current = firstWindow;
    more(pageStep);
    read(page, id, null, sort, false, false, true);
  }
  function chooseOrder(order: string) {
    if (order === sort) return;
    sortBy(order);
    depth.current = firstWindow;
    more(pageStep);
    read(page, id, null, order, false, false, true);
  }
  const [expanded, expandPost] = useState<string[]>([]);
  const seq = useRef(0);
  const [views] = useState(() => {
    const session = new ReaderSession<State>();
    if (initialData)
      session.set(screenKey(initialPage, initialId), initialData);
    return session;
  });
  const mutation = useRef<Promise<unknown> | null>(null);
  useEffect(() => {
    const reset = () => views.clear();
    document.addEventListener("visibilitychange", reset);
    window.addEventListener("pagehide", reset);
    return () => {
      document.removeEventListener("visibilitychange", reset);
      window.removeEventListener("pagehide", reset);
    };
  }, [views]);
  const pendingSettings = useRef<Promise<unknown> | null>(null);
  const [pendingLanguage, setPendingLanguage] = useState<string>();
  const [pendingGain, setPendingGain] = useState<Pref["influence"]>();
  const pendingRead = useRef<AbortController | undefined>(undefined);
  const currentChannel = useRef<Source | undefined>(undefined);
  const [loadedRoute, markLoaded] = useState(
    initialData ? JSON.stringify([initialPage, initialId]) : "",
  );
  const route = JSON.stringify([page, id]);
  const currentRoute = useRef(route);
  currentRoute.current = route;
  const returnToDraft = useRef(restoreEditor);
  returnToDraft.current = restoreEditor;
  const latestNavigate = useRef(navigate);
  latestNavigate.current = navigate;

  const [loading, loadingNow] = useState(false);
  const restoreAnchor = useRef<ReturnType<typeof anchorPost>>(undefined);
  useLayoutEffect(() => {
    restoreAnchor.current?.();
    restoreAnchor.current = undefined;
  }, [data]);
  const refreshLabel = data?.handle
    ? "Refresh feed"
    : "Sign in to refresh feed";
  const refresh = (
    <button
      className="refreshNow"
      aria-label={refreshLabel}
      title={refreshLabel}
      disabled={loading}
      onClick={() =>
        data?.handle ? read(page, id, null, sort, true) : navigate("Login")
      }
    >
      {data?.handle ? <RefreshCw /> : <LockKeyhole />}
    </button>
  );

  const metric = (event: string, feed = id) =>
    api({ op: "event", event, id: feed || undefined }).catch(() => {});
  useEffect(() => {
    metric("visitor");
    if (
      new URLSearchParams(location.search).get("via") === "share" &&
      initialId
    )
      metric("referred", initialId);
  }, []);
  useEffect(() => {
    if (
      data &&
      !data.samples &&
      data.items.some((r) => !r.discovery) &&
      !editor &&
      (page === "Home" || page === "Feed")
    )
      metric("read");
  }, [page, id, editor, data?.items.length]);

  // First-party daily counts. No topics, source names or algorithm IDs.
  const firstGuest =
    page === "Discover" &&
    !editor &&
    !error &&
    data?.samples === false &&
    !data.handle &&
    !data.prefs.paused &&
    !data.prefs.interests.length;
  useEffect(() => {
    if (firstGuest) void metric("guest_landing", "");
  }, [firstGuest]);

  // Only the committed reader for the exact saved rules can deliver a
  // build without posts. Keep this receipt in memory across the save redirect.
  const submittedRead = useRef<{
    id: number;
    run: FeedRun;
    expires: number;
    target:
      | {
          page: "Home";
          interests: string[];
          platforms?: Source[];
          firstGuest?: boolean;
          referral?: "topic" | "picks";
        }
      | {
          page: "Feed";
          feed: string;
          revision: number;
          publish: boolean;
          rules: string;
        };
  } | null>(null);
  useEffect(() => {
    const pending = submittedRead.current;
    if (!pending || loading || editor) return;
    const { target } = pending;
    if (
      pending.id === seq.current &&
      page === target.page &&
      !error &&
      data &&
      loadedRoute === route &&
      Date.now() <= pending.expires
    ) {
      const matches = data.items.filter((r) => !r.discovery).length;
      if (!matches && pendingSelection?.checking) return;
      if (target.page === "Home") {
        const saved =
          !data.prefs.paused &&
          target.interests.length > 0 &&
          !differentSelection(target.interests, data.prefs.interests) &&
          (!target.platforms ||
            !differentSelection(
              target.platforms,
              data.prefs.platforms ?? sources,
            ));
        if (saved) {
          pending.run.result(data.samples, matches, "saved");
          if (target.referral && !data.samples && matches > 0)
            void metric(target.referral + "_matches", "");
          if (target.firstGuest && !data.samples && matches > 0)
            void metric("guest_matches", "");
        }
      } else {
        const feed = data.algos.find((a) => a.id === target.feed);
        if (
          id === target.feed &&
          feed?.mine &&
          feed.public === target.publish &&
          feed.revision === target.revision &&
          rankingKey(feed.config) === target.rules
        )
          pending.run.result(data.samples, matches, "saved");
      }
    }
    submittedRead.current = null;
  }, [
    loading,
    data,
    editor,
    error,
    loadedRoute,
    route,
    page,
    id,
    pendingSelection,
  ]);
  const [limit, more] = useState(pageStep);
  const depth = useRef(firstWindow);
  const [exhausted, stopAt] = useState<string>();
  const resumeKey = JSON.stringify([
    page,
    id,
    sort,
    filter,
    data?.handle,
    data?.prefs.interests,
    data?.prefs.platforms,
    data?.prefs.homeHours,
    data?.items.length,
    data?.items.at(-1)?.post.id,
  ]);
  const [extending, extend] = useState(false);
  const [pageError, setPageError] = useState(false);
  const linkedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const edge of data?.links ?? []) {
      ids.add(edge.from);
      ids.add(edge.to);
    }
    return ids;
  }, [data?.links]);

  function read(
    p = page,
    i = id,
    config: Config | null | undefined = preview,
    order = sort,
    manualRefresh = false,
    retainOrder = false,
    allowReuse = false,
    committed?: State,
    grow: boolean | "scroll" = false,
  ) {
    const n = ++seq.current;
    pendingRead.current?.abort();
    const cacheKey = screenKey(p, i, order, currentChannel.current);
    const take = grow ? readingWindow(depth.current + 1) : depth.current;
    extend(!!grow);
    if (manualRefresh || (!grow && !retainOrder)) stopAt(undefined);
    setPageError(false);
    const outstanding = pendingSettings.current ?? mutation.current;
    const reuse =
      allowReuse &&
      !outstanding &&
      !config &&
      !manualRefresh &&
      views.get(cacheKey);
    if (
      reuse &&
      (!i || reuse.items.length > 0) &&
      (!reuse.hasMore || reuse.items.length >= take)
    ) {
      loadingNow(false);
      wait(false);
      countNew(0);
      fail("");
      markLoaded(JSON.stringify([p, i]));
      set(reuse);
      return;
    }
    const channel = currentChannel.current;
    const controller = new AbortController();
    pendingRead.current = controller;
    loadingNow(!grow);
    wait(!!config);
    if (!grow) countNew(0);
    const fetchFeed = () =>
      feedRequest(
        {
          op: "read",
          refresh: grow === "scroll" ? "scroll" : manualRefresh || undefined,
          take: config ? undefined : take,
          ifVersion:
            manualRefresh &&
            !incoming &&
            !outstanding &&
            !config &&
            loadedRoute === route
              ? data?.syncVersion
              : undefined,
          id: i || undefined,
          directory: ["Discover", "Setup", "Explore"].includes(p) && !config,
          saved: p === "Saved" && !config,
          home: ["Home", "Similar", "Studio"].includes(p) && !config,
          likedPosts: p === "Liked" && !config,
          likedOnly: p === "Similar" && !config,
          order: config ? "personal" : order,
          preview: config ?? undefined,
          channel: config ? undefined : channel,
        },
        data?.items,
        controller.signal,
      );
    // A route change during Apply must read the committed settings.
    const pending = outstanding;
    (committed
      ? Promise.resolve(committed)
      : pending
        ? pending.then(fetchFeed, fetchFeed)
        : fetchFeed()
    )
      .then((d) => {
        if (n === seq.current) {
          loadingNow(false);
          wait(false);
          extend(false);
          if (d.refreshPending)
            watchSelection({ missing: [], background: true }, i || "");
          const noMatches = d.refreshPending
            ? "Checking for fresh posts…"
            : d.refreshUnavailable
              ? "Source check failed. Showing the saved library."
              : "No new matches in the library";
          if (d.unchanged) {
            fail("");
            say(noMatches);
            return;
          }
          if (
            !config &&
            p === page &&
            i === id &&
            order === sort &&
            loadedRoute === route
          )
            restoreAnchor.current = anchorPost();
          if (manualRefresh) {
            const ids = new Set(data?.items.map((r) => r.post.id));
            const added = d.items.filter(
              (r: Ranked) => !ids.has(r.post.id),
            ).length;
            say(
              added
                ? added + (added === 1 ? " new post" : " new posts")
                : noMatches,
            );
          }
          if (grow === "scroll") {
            const held = new Set(data?.items.map((r) => r.post.id));
            if (!d.items.some((r: Ranked) => !held.has(r.post.id))) {
              stopAt(resumeKey);
              if (d.refreshUnavailable) setPageError(true);
            }
            views.clear();
          }
          if ((grow || retainOrder) && data && !config) {
            const { kept, added } = keepPlace<Ranked>(data.items, d.items);
            d.items = [...kept, ...added];
            // Server membership has been checked. Preserve the reading order.
            d.syncVersion = undefined;
          }
          if (grow) {
            depth.current = take;
            more((v) => Math.min(v + pageStep, Math.max(v, d.items.length)));
            countNew(0);
          }
          markLoaded(config ? route : JSON.stringify([p, i]));
          if (data?.prefs.styleRevision !== d.prefs.styleRevision) {
            displayGrid(undefined);
            if (!config) {
              previewTheme(undefined);
              building(false);
            }
          }
          if (
            !config &&
            currentChannel.current &&
            d.prefs.platforms &&
            !d.prefs.platforms.includes(currentChannel.current)
          ) {
            currentChannel.current = undefined;
            filterBy("All");
            read(p, i, null, order);
            return;
          }
          if (!config && !mutation.current && !pendingSettings.current) {
            if (
              data?.prefs.styleRevision !== d.prefs.styleRevision ||
              manualRefresh
            )
              views.clear();
            if (!i?.startsWith("blend-")) views.set(cacheKey, d);
          }
          set(
            config && data?.entries
              ? { ...d, entries: data.entries, asOf: data.asOf }
              : d,
          );
          fail("");
        }
      })
      .catch((e) => {
        if (n === seq.current) {
          loadingNow(false);
          wait(false);
          extend(false);
          if (grow) setPageError(true);
          else fail(e.message);
        }
      });
  }
  function navigate(p: string, i = "", push = true, firstFeed?: State) {
    if (push && p === page && i === id && editor && history.state?.unfeedFrom) {
      history.back();
      return;
    }
    if (push && p === page && i === id && !editor) {
      const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth";
      document.querySelector(".stream")?.scrollTo({ top: 0, behavior });
      window.scrollTo({ top: 0, behavior });
      return;
    }
    if ((page === "Login" || page === "Join") && p !== "Login" && p !== "Join")
      stageLookup();
    // Keep the originating tab through nested feeds, editor saves and reloads.
    const entry = {
      unfeedFrom: page,
      unfeedTab: page === "Feed" ? window.history.state?.unfeedTab : page,
    };
    if (push && editor && window.history.state?.unfeedEditor) {
      window.history.replaceState(
        entry,
        "",
        i
          ? "/?feed=" + encodeURIComponent(i)
          : "/?view=" + encodeURIComponent(p),
      );
    } else if (push)
      window.history.pushState(
        entry,
        "",
        i
          ? "/?feed=" + encodeURIComponent(i)
          : p === "Discover" && !data?.handle
            ? "/"
            : "/?view=" + encodeURIComponent(p),
      );
    // Switching views closes the editor without discarding the session draft.
    if (window.history.state?.unfeedEditor)
      window.history.replaceState(
        { ...window.history.state, unfeedEditor: false },
        "",
      );
    openShop(false);
    storeView("route." + userKey, undefined);
    remember(undefined);
    renameFeed(undefined);
    openMap(undefined);
    openAdvanced(undefined);
    say("");
    fail("");
    if (firstFeed) {
      // A new mix starts at the first post across all its sources. Keep Studio
      // layout, disclosure and other reader choices intact.
      const key = JSON.stringify([userKey, p, i]);
      const saved = loadView(key, reader);
      if (saved)
        storeView(key, {
          ...saved,
          sort: "personal",
          filter: "All",
          limit: pageStep,
        });
      storeView("offset." + key, undefined);
    }
    const order = restoreReader(p, i);
    currentRoute.current = JSON.stringify([p, i]);

    if (!editor && p !== page) window.scrollTo({ top: 0, behavior: "instant" });
    go(p);
    select(i);

    edit(undefined);
    show(undefined);
    personalize(undefined);
    if (editor || p !== page || i !== id) {
      markLoaded("");
      set((prev) =>
        prev
          ? {
              ...prev,
              items: [],
              languages: undefined,
              languageMiss: false,
              graph: undefined,
              links: undefined,
              signals: undefined,
              versions: [],
            }
          : prev,
      );
    }
    read(p, i, null, order, false, false, !firstFeed, firstFeed);
  }
  function reviewTopics(topics: string[]) {
    stageLookup(topics);
    navigate(data?.handle ? "Setup" : "Login");
  }
  // Returning accounts land on Home. New accounts already land in Setup.
  // Neither path opts anyone in or sends the guest query automatically.
  useEffect(() => {
    if (page === "Home" && data?.handle && !editor && readLookup())
      navigate("Setup");
  }, [page, data?.handle, !!editor]);
  // The landing page and account setup both submit one explicit choice.
  // Reuse the server's ranked response so we don't need a second round trip.
  async function firstRead(
    patch: Pick<Pref, "interests"> &
      Partial<Pick<Pref, "muted" | "platforms" | "topicSearch">>,
  ) {
    if (pendingSettings.current)
      throw Error("A preference update is in progress.");
    const run = new FeedRun(recordEvent);
    if (data?.samples === false) run.begin(window.mindcase);
    const save = api({
      op: "settings",
      quick: true,
      patch,
      reader: { order: "personal", take: firstWindow },
    });
    pendingSettings.current = save;
    const referral =
      new URLSearchParams(location.search).get("via") === "picks"
        ? "picks"
        : invitedTopics(location.hash)
          ? "topic"
          : undefined;
    if (firstGuest) void metric("guest_build", "");
    views.clear();
    try {
      const { selection, reader } = await save;
      views.clear();
      revisionChannel.current?.postMessage("invalidate");
      if (currentRoute.current !== route) return;
      watchSelection(selection);
      navigate("Home", "", true, reader);
      submittedRead.current = {
        id: seq.current,
        run,
        target: {
          page: "Home",
          interests: patch.interests,
          platforms: patch.platforms,
          referral,
          firstGuest,
        },
        expires: Date.now() + 180000,
      };
    } finally {
      pendingSettings.current = null;
    }
  }
  function restoreEditor(forward = false) {
    if (!data) return false;
    const target = loadView(
      "editor." + userKey,
      z.object({
        original: z.string().optional(),
        fork: z.string().optional(),
      }),
    );
    const key = draftKey(userKey, target?.original, target?.fork);
    const saved = loadView(key, builder);
    if (
      !saved ||
      saved.original !== target?.original ||
      saved.fork !== target?.fork
    )
      return false;
    const original = data.algos.find(
      (a) => a.id === saved.original && a.mine && a.revision === saved.revision,
    );
    if (
      (saved.original && !original) ||
      (saved.fork && !data.algos.some((a) => a.id === saved.fork))
    )
      return false;
    if (forward) {
      if (
        history.state?.unfeedDraft !== key ||
        history.state?.unfeedRoute !== route
      )
        return false;
    } else if (
      !history.state?.unfeedEditor ||
      loadView("route." + userKey, readerRoute) !== route
    )
      return false;
    pendingRead.current?.abort();
    ++seq.current;
    loadingNow(false);
    edit({ ...saved, original });
    show(saved.initial);
    wait(true);
    set((prev) =>
      prev
        ? {
            ...prev,
            items: [],
            graph: undefined,
            signals: undefined,
            links: undefined,
          }
        : prev,
    );
    return true;
  }
  useLayoutEffect(() => {
    function pop() {
      if (window.history.state?.unfeedEditor && returnToDraft.current(true))
        return;
      const q = new URLSearchParams(location.search),
        i = q.get("feed") || "",
        v = q.get("view") || "";
      // Native anchors move within the tour without a directory fetch or a jump to the top.
      if (!i && (!v || v === "Discover") && document.querySelector(".front"))
        return;
      latestNavigate.current(
        i
          ? "Feed"
          : ["Login", "Setup", "Join", "People", "Liked", "Similar"].includes(
                v,
              ) || nav.includes(v)
            ? v
            : "Discover",
        i,
        false,
      );
    }
    if (!initialData) pop();
    else {
      const order = restoreReader(page, id);
      if (
        !restoreEditor() &&
        (order !== "personal" ||
          currentChannel.current ||
          depth.current > firstWindow)
      ) {
        markLoaded("");
        read(page, id, null, order);
      }
    }
    hydrated(true);
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    window.addEventListener("popstate", pop);
    return () => {
      window.history.scrollRestoration = previousRestoration;
      window.removeEventListener("popstate", pop);
      pendingRead.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (
      !data?.handle ||
      editor ||
      loading ||
      extending ||
      !(id || page === "Home" || page === "Similar")
    )
      return;
    const due = refreshGate(Date.now());
    const feed = id ? data.algos.find((a) => a.id === id && a.mine) : undefined;
    const live =
      !data.samples &&
      !data.prefs.paused &&
      (id
        ? feed?.config.topicSearch && feed.config.topics.length
        : page === "Home" &&
          data.prefs.topicSearch &&
          data.prefs.interests.length);
    const key = JSON.stringify([data.handle, page, id]);
    if (pendingSelection) lastAuto.current = { key, at: pendingSelection.at };
    const controller = new AbortController();
    let version = data?.syncVersion;
    let disposed = false;
    let polling = false;
    const check = (event: Event) => {
      const libraryOnly = event.type === "library";
      if (
        document.hidden ||
        !navigator.onLine ||
        polling ||
        mutation.current ||
        pendingSettings.current ||
        (!libraryOnly &&
          event.type !== "enter" &&
          !due(
            Date.now(),
            event.type === "visibilitychange" ||
              event.type === "focus" ||
              event.type === "online",
          ))
      )
        return;
      const current = seq.current;
      if (!libraryOnly) lastAuto.current = { key, at: Date.now() };
      polling = true;
      api(
        {
          op: "read",
          ifVersion: version,
          take: depth.current,
          refresh: libraryOnly ? undefined : "active",
          id: id || undefined,
          home: page === "Home" || page === "Similar",
          likedOnly: page === "Similar",
          order: sort,
          channel: currentChannel.current,
        },
        controller.signal,
      )
        .then((next: State | { unchanged: true; syncVersion: string }) => {
          if (disposed || current !== seq.current || "unchanged" in next)
            return;
          version = next.syncVersion;
          views.clear();
          const ids = new Set(data.items.map((r) => r.post.id));
          const { kept, added } = keepPlace(data.items, next.items);
          const fresh = added.length;
          if (
            pendingSelection &&
            !pendingSelection.checking &&
            fresh &&
            pendingSelection.missing.every((source) =>
              next.items.some((row) => row.post.source === source),
            )
          )
            track(undefined);
          countNew(fresh);
          if (
            next.handle === data.handle &&
            (next.friendRequests !== data.friendRequests ||
              next.friendUnread !== data.friendUnread)
          )
            set((prev) =>
              prev && prev.handle === next.handle
                ? {
                    ...prev,
                    friendRequests: next.friendRequests,
                    friendUnread: next.friendUnread,
                  }
                : prev,
            );
          const blend =
            id?.startsWith("blend-") && data.algos.find((a) => a.id === id);
          const updatedBlend = blend && next.algos.find((a) => a.id === id);
          if (
            !kept.length ||
            ((pendingSelection || event.type === "enter") &&
              fresh > 0 &&
              (document.querySelector(".stream")?.scrollTop ?? 0) < 20 &&
              window.scrollY < 20) ||
            next.handle !== data.handle ||
            (id && !next.algos.some((a) => a.id === id)) ||
            (blend &&
              updatedBlend &&
              (updatedBlend.revision !== blend.revision ||
                updatedBlend.blendWith !== blend.blendWith ||
                JSON.stringify(updatedBlend.picks) !==
                  JSON.stringify(blend.picks)))
          ) {
            countNew(0);
            set(next);
          } else if (kept.length !== data.items.length) {
            restoreAnchor.current = anchorPost();
            set({
              ...next,
              // The visible subset must never validate as a complete result.
              syncVersion: undefined,
              items: kept,
              links: next.links?.filter(
                (e) => ids.has(e.from) && ids.has(e.to),
              ),
              graph: Object.fromEntries(
                Object.entries(next.graph ?? {}).map(([id, row]) => [
                  id,
                  row.filter((x) => ids.has(x)),
                ]),
              ),
            });
          }
        })
        .catch(() => {
          if (!disposed && current === seq.current)
            fail("Could not check for updates.");
        })
        .finally(() => {
          polling = false;
        });
    };
    // Follow a save with bounded, conditional database reads. These do
    // not activate adapters or renew worker demand.
    const delays = pendingSelection?.background
      ? [500, 1800, 4500, 9000, 16000, 26000, 35000, 43000]
      : pendingSelection?.checking
        ? [750, 2100, 4500, 9000, 16000, 26000, 35000]
        : pendingSelection?.settled
          ? [100, 1600, 4800]
          : pendingSelection?.search
            ? pendingSelection.search.added
              ? []
              : [1600, 4800]
            : pendingSelection?.missing.length
              ? [4000, 12000, 30000, 65000, 135000]
              : [];
    const timers = pendingSelection
      ? delays
          .map((delay) => pendingSelection.at + delay - Date.now())
          .filter((delay) => delay > 0)
          .map((delay) => setTimeout(() => check(new Event("library")), delay))
      : [];
    if (
      live &&
      !pendingSelection &&
      (lastAuto.current.key !== key ||
        Date.now() - lastAuto.current.at >= 60000)
    ) {
      timers.push(setTimeout(() => check(new Event("enter")), 500));
    }
    const options = { passive: true, signal: controller.signal };
    document.addEventListener("visibilitychange", check, options);
    document.addEventListener("scroll", check, { ...options, capture: true });
    for (const event of ["focus", "online", "pointerdown", "keydown"])
      window.addEventListener(event, check, options);
    return () => {
      disposed = true;
      timers.forEach(clearTimeout);
      controller.abort();
    };
  }, [page, id, editor, data, sort, loading, extending, pendingSelection]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => say(""), 3000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  async function settings(
    patch: Omit<Partial<Pref>, "theme"> & { theme?: Theme | null },
    msg = "",
  ) {
    if (pendingSettings.current || busy) return;
    const visual = "theme" in patch;
    fail("");
    lock(true);
    setPendingGain(patch.influence);
    const before = seq.current;
    views.clear();
    const reader =
      ((patch.qualityOnly !== undefined || patch.muted) &&
        page === "Home" &&
        !id &&
        !editor) ||
      patch.language ||
      patch.homeHours !== undefined ||
      (patch.interests && page === "Home" && !id)
        ? {
            id: id || undefined,
            likedOnly: page === "Similar",
            channel: patch.interests ? undefined : currentChannel.current,
            order: sort,
          }
        : undefined;
    const build =
      page === "Home" &&
      !id &&
      !editor &&
      data?.samples === false &&
      patch.interests &&
      patch.interests.length > 0 &&
      !data.prefs.paused &&
      (differentSelection(patch.interests, data.prefs.interests) ||
        differentSelection(
          patch.platforms ?? sources,
          data.prefs.platforms ?? sources,
        ))
        ? new FeedRun(recordEvent)
        : undefined;
    build?.begin(window.mindcase);
    setPendingLanguage(patch.language);
    const save = api({
      op: "settings",
      patch,
      reader,
      quick: !!patch.interests && !!reader && !id && !editor,
    });
    pendingSettings.current = save;
    try {
      const {
        updated,
        reader: filtered,
        selection: report,
      } = (await save) as {
        selection?: Selection;
        updated: Pref;
        reader?: State;
      };
      views.clear();
      watchSelection(report);
      if (!visual)
        revisionChannel.current?.postMessage(
          filtered ? "language" : "invalidate",
        );
      if (
        filtered &&
        before === seq.current &&
        route === currentRoute.current
      ) {
        countNew(0);
        depth.current = firstWindow;
        more(pageStep);
        if (patch.qualityOnly !== undefined || patch.muted) {
          personalize(undefined);
          showBeyond(undefined);
        }
        if (patch.interests) {
          personalize(undefined);
          filterBy("All");
          currentChannel.current = undefined;
          document.querySelector(".stream")?.scrollTo(0, 0);
          window.scrollTo(0, 0);
        }
        if (build && patch.interests)
          submittedRead.current = {
            run: build,
            target: {
              page: "Home",
              interests: patch.interests,
              platforms: patch.platforms,
            },
            id: before,
            expires: Date.now() + 180000,
          };
        set(filtered);
        return;
      }
      set((prev) => (prev ? { ...prev, prefs: updated } : prev));
      if (visual) {
        revisionChannel.current?.postMessage("applied");
        storeView("studio." + userKey, undefined);
        previewTheme(undefined);
        displayGrid(undefined);
        building(false);
      }
      if (route === currentRoute.current) {
        if (patch.tuning) openAdvanced(undefined);
        else personalize(undefined);
        if (patch.platforms || patch.interests) {
          depth.current = firstWindow;
          more(pageStep);
        }
        if (
          currentChannel.current &&
          (patch.platforms ||
            patch.interests ||
            (updated.platforms &&
              !updated.platforms.includes(currentChannel.current)))
        ) {
          currentChannel.current = undefined;
          filterBy("All");
        }
        if (before === seq.current && (!visual || loading))
          read(page, id, preview, sort);
        say(msg);
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      pendingSettings.current = null;
      setPendingGain(undefined);
      setPendingLanguage(undefined);
      lock(false);
    }
  }
  const [publishedFeed, publishedNow] = useState("");
  async function act(
    body: object,
    msg = "",
    open?: { run: FeedRun; config: Config; publish: boolean },
  ) {
    if (busy) return;
    lock(true);
    views.clear();
    const whenStarted = seq.current;
    const optimistic =
      data && pendingReaction(body) ? reflect(data.history, body) : undefined;
    if (optimistic)
      set((prev) => (prev ? { ...prev, history: optimistic } : prev));
    const inline =
      "op" in body &&
      body.op === "react" &&
      !editor &&
      !preview &&
      !loading &&
      !pendingSettings.current &&
      loadedRoute === route &&
      ["Home", "Feed", "Similar", "Studio"].includes(page);
    const saving = inline
      ? feedRequest(
          {
            ...body,
            reader: {
              id: id || undefined,
              channel: currentChannel.current,
              order: sort,
              likedOnly: page === "Similar",
              take: depth.current,
            },
          },
          data?.items,
        )
      : api(body);
    mutation.current = saving;
    try {
      const r = await saving;
      watchSelection(r.selection, r.id ?? id);
      views.clear();
      revisionChannel.current?.postMessage(
        "op" in body && (body.op === "react" || body.op === "reset")
          ? "library-change"
          : "invalidate",
      );
      if (open && editor && "op" in body && body.op === "save")
        storeView(
          draftKey(userKey, editor.original?.id, editor.fork),
          undefined,
        );
      if (route !== currentRoute.current) return;
      if ("op" in body && body.op === "save") renameFeed(undefined);
      if ("op" in body && body.op === "delete") navigate("My feeds");
      else if (open) {
        if (open.publish) publishedNow(r.id);
        if (editor && r.id) {
          // navigate reads immediately for new feeds, or on popstate when
          // returning to a feed that was edited in place.
          submittedRead.current = {
            id: seq.current + 1,
            run: open.run,
            expires: Date.now() + 180000,
            target: {
              page: "Feed",
              feed: r.id,
              revision: (editor.original?.revision ?? 0) + 1,
              publish: open.publish,
              rules: rankingKey(open.config),
            },
          };
        }
        navigate("Feed", r.id);
      } else {
        personalize(undefined);
        if (whenStarted === seq.current)
          read(
            page,
            id,
            preview,
            sort,
            false,
            "op" in body && body.op === "react",
            false,
            inline ? r.reader : undefined,
          );
      }
      say(msg);
    } catch (e) {
      if (optimistic && data)
        set((prev) =>
          prev?.history === optimistic
            ? { ...prev, history: data.history }
            : prev,
        );
      if (route === currentRoute.current) fail((e as Error).message);
    } finally {
      mutation.current = null;
      lock(false);
    }
  }
  const active = data?.algos.find((a) => a.id === id);
  const [canBack, allowBack] = useState(false);
  const [tab, rememberTab] = useState<string>();
  useLayoutEffect(() => {
    allowBack(!!history.state?.unfeedFrom);
    rememberTab(history.state?.unfeedTab ?? history.state?.unfeedFrom);
    document.title = editor
      ? (editor.original
          ? "Edit feed"
          : editor.fork
            ? "Remix feed"
            : "Make a feed") + " · Unfeed"
      : pageTitle(page, active?.public ? active : undefined, data?.algos);
  }, [page, id, editor, active?.public, active?.config.name, data?.algos]);
  const discover = page === "Discover";
  const special = [
    "Login",
    "Join",
    "Profile",
    "Studio",
    "Setup",
    "People",
  ].includes(page);
  const explore = page === "Explore";
  const [advanced, building] = useState(false);
  const [shop, openShop] = useState(false);
  const [draftTheme, previewTheme] = useState<Theme>();
  const [grid, displayGrid] = useState<boolean>();
  const [search, searchFor] = useState("");
  // Drafts, scroll positions and tab messages keep the account's first key.
  const storageHandle = initialData?.storageHandle ?? initialData?.handle;
  const userKey =
    storageHandle === "guest" ? "account:guest" : (storageHandle ?? "guest");
  const [ready, hydrated] = useState(false);
  const [opened, openSections] = useState<string[]>([]);
  function disclosure(name: string) {
    return {
      open: opened.includes(name),
      onToggle: (event: React.SyntheticEvent<HTMLDetailsElement>) => {
        const active = event.currentTarget.open;
        openSections((prev) =>
          prev.includes(name) === active
            ? prev
            : active
              ? [...prev.slice(-499), name]
              : prev.filter((x) => x !== name),
        );
      },
    };
  }
  const viewKey = JSON.stringify([userKey, page, id]);
  function restoreReader(p: string, i: string) {
    const v =
      loadView(JSON.stringify([userKey, p, i]), reader) ?? reader.parse({});
    openSections(v.opened);
    displayGrid(layoutOverride(v, data?.prefs));
    sortBy(v.sort);
    depth.current = readingWindow(v.limit);
    more(v.limit);
    expandPost(v.expanded);
    currentChannel.current = ["Home", "Feed", "Similar"].includes(p)
      ? sources.find((s) => s === v.filter)
      : undefined;
    const source = currentChannel.current;
    const allowed = data?.algos.find((a) => a.id === i)?.config.sources;
    if (
      source &&
      (!availableSources(data?.coverage ?? []).includes(source) ||
        (data?.prefs.platforms && !data.prefs.platforms.includes(source)) ||
        (allowed && !allowed.includes(source)))
    ) {
      currentChannel.current = undefined;
      filterBy("All");
    } else filterBy(v.filter);
    pinSource(undefined);
    searchFor(v.search);
    const draft = loadView("studio." + userKey, studioDraft);
    const compatible = draft?.styleRevision === data?.prefs.styleRevision;
    building(p === "Studio" && compatible && !!draft?.advanced);
    previewTheme(p === "Studio" && compatible ? draft?.theme : undefined);
    return v.sort;
  }
  useEffect(() => {
    if (ready && !editor)
      storeView(viewKey, {
        styleRevision: data?.prefs.styleRevision,
        opened,
        grid,
        sort,
        limit,
        expanded,
        filter,
        search,
      });
  }, [
    ready,
    viewKey,
    data?.prefs.styleRevision,
    opened,
    grid,
    sort,
    limit,
    expanded,
    filter,
    search,
    editor,
  ]);
  useEffect(() => {
    if (ready && page === "Studio")
      storeView("studio." + userKey, {
        theme: draftTheme,
        advanced,
        styleRevision: data?.prefs.styleRevision,
      });
  }, [ready, page, draftTheme, advanced, data?.prefs.styleRevision]);
  useEffect(() => {
    if (ready && editor) {
      if (page === "Discover")
        window.history.replaceState(
          { ...window.history.state, unfeedEditor: true },
          "",
        );
      storeView("editor." + userKey, {
        original: editor.original?.id,
        fork: editor.fork,
      });
      storeView("route." + userKey, JSON.stringify([page, id]));
    }
  }, [ready, editor, page, id]);
  const theme =
    (page === "Studio" && !editor ? draftTheme : undefined) ??
    readerStyle(data?.prefs, active?.config.theme);
  const refreshLanguage = useRef(() => {});
  refreshLanguage.current = () => {
    if (
      !editor &&
      (page === "Home" ||
        page === "Similar" ||
        page === "Feed" ||
        page === "Studio")
    )
      read();
  };
  function applyProfile({
    handle,
    card,
    prefs,
  }: Pick<State, "handle" | "card" | "prefs">) {
    views.clear();
    set((v) => {
      if (!v?.handle || !handle) return v;
      return {
        ...v,
        handle,
        card,
        prefs,
        algos:
          handle === v.handle
            ? v.algos
            : v.algos.map((a) => (a.mine ? { ...a, curator: handle } : a)),
      };
    });
  }
  // Messages contain no post IDs. Reauthorize in the receiving tab and use
  // the same mutation barrier and stale-response checks as normal navigation.
  const reloadCollection = useRef(() => {});
  reloadCollection.current = () => {
    if (!editor && (page === "Liked" || page === "Saved" || page === "Similar"))
      read();
  };
  const revisionChannel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("unfeed.styles." + userKey);
    revisionChannel.current = channel;
    let ignore = false;
    channel.onmessage = async (event) => {
      views.clear();
      if (event.data === "invalidate") return;
      if (event.data === "library-change") return reloadCollection.current();
      if (event.data === "language") return refreshLanguage.current();
      try {
        const { prefs, handle, card } = await api({ op: "read" });
        if (ignore) return;
        if (event.data === "profile") {
          applyProfile({ handle, prefs, card });
          return;
        }
        if (handle !== data?.handle) return;
        if (event.data === "collection") {
          set((v) =>
            v ? { ...v, prefs: { ...v.prefs, stickers: prefs.stickers } } : v,
          );
          return;
        }
        set((v) => (v ? { ...v, prefs } : v));
        previewTheme(undefined);
        displayGrid(undefined);
        building(false);
        storeView("studio." + userKey, undefined);
      } catch {
        if (!ignore) fail("Couldn’t sync your style. Refresh to retry.");
      }
    };
    return () => {
      ignore = true;
      channel.close();
      revisionChannel.current = null;
    };
  }, [userKey, data?.handle]);

  const character = theme.mascot ? (theme.character ?? "Peek") : "Off";
  const panels = dimensions(theme);
  const masonry =
    !editor &&
    page !== "Explore" &&
    ((page === "Studio" ? undefined : grid) ?? theme.layout === "masonry") &&
    !theme.canvas;
  const actions = data
    ? { data, act, settings, busy, go: navigate }
    : undefined;
  const likes = page === "Liked";
  const collection = page === "Saved" || likes;
  const collectionTitle = likes ? "Liked posts" : "Saved posts";
  const scope = editor
    ? "preview"
    : collection
      ? "library"
      : page === "Similar"
        ? "personal:liked"
        : id || "home";
  const imported = availableSources(data?.coverage ?? []);
  const canRequest = !!data?.handle && !data.samples && !data.prefs.paused;
  const canSearch = prefs?.topicSearch ?? true;
  const selectedPlatforms =
    prefs?.platforms ??
    (canRequest && imported.length
      ? [...new Set([...imported, ...(data?.topicProviders ?? [])])]
      : [...sources]);
  const draftTopics = addTopics(prefs?.interests ?? [], topicDraft);
  const appliedTopics = draftTopics.topics ?? prefs?.interests ?? [];
  function applyTune() {
    if (!prefs || !data || draftTopics.error) return;
    const changeTopics = differentSelection(
      appliedTopics,
      data.prefs.interests,
    );
    const changePlatforms = differentSelection(
      prefs.platforms ?? sources,
      data.prefs.platforms ?? sources,
    );
    const changeLookup =
      canRequest &&
      !!appliedTopics.length &&
      canSearch !== (data.prefs.topicSearch ?? true);
    // A local quality or mute change must never start a provider search.
    const search = changeTopics || changePlatforms || changeLookup;
    void settings(
      {
        ...(search
          ? {
              interests: appliedTopics,
              platforms: canRequest ? selectedPlatforms : prefs.platforms,
              topicSearch:
                canRequest && appliedTopics.length
                  ? canSearch
                  : prefs.topicSearch,
            }
          : {}),
        muted: prefs.muted,
        qualityOnly: !!prefs.qualityOnly,
      },
      "Feed updated",
    );
  }
  const preferenceIssue = !prefs
    ? ""
    : prefs.platforms && !selectionValid(prefs.platforms, imported, canRequest)
      ? imported.length && !canRequest
        ? "In Sources, keep at least one source from the library."
        : "Select a source."
      : draftTopics.error
        ? draftTopics.error
        : prefs.interests.length > 8
          ? "Keep up to 8 interests."
          : prefs.muted.length > 12
            ? "Keep up to 12 mutes."
            : [...prefs.interests, ...prefs.muted].some((t) => t.length > 50)
              ? "Keep each interest or mute to 50 characters."
              : "";
  const channels = (active?.config.sources ?? imported).filter(
    (s) =>
      imported.includes(s) &&
      (!data?.prefs.platforms || data.prefs.platforms.includes(s)),
  );
  const switcher =
    data?.algos.filter(
      (a) =>
        a.mine ||
        a.following ||
        data.people.some((p) => p.mode === "follow" && a.curator === p.handle),
    ) ?? [];

  const similar = page === "Similar";
  // Use the shared directory, independent of the current feed and its filters.
  // Request only labels when the reader does not already have that directory.
  const needsIdeas = !!(editor || prefs) && !!data && !data.samples;
  const ideaKey = needsIdeas
    ? JSON.stringify([
        userKey,
        data?.day,
        data?.prefs.platforms,
        data?.prefs.homeHours,
        data?.prefs.muted,
      ])
    : "";
  const localIdeas = useMemo(() => {
    if (!ideaKey || !data?.entries?.length) return;
    const pool = recentExamples(
      data.entries,
      data.asOf,
      data.prefs.homeHours,
    ).filter(
      (post) =>
        !data.prefs.platforms || data.prefs.platforms.includes(post.source),
    );
    return libraryTopics(pool, data.algos, data.day ?? 0, data.prefs.muted);
  }, [ideaKey, data?.entries, data?.asOf]);
  useEffect(() => {
    if (!ideaKey || localIdeas || suggestions?.key === ideaKey) return;
    const controller = new AbortController();
    api({ op: "read", directory: true, ideasOnly: true }, controller.signal)
      .then(({ ideas }) => {
        if (!controller.signal.aborted && Array.isArray(ideas))
          setSuggestions({ key: ideaKey, ideas });
      })
      .catch(() => {}); // Suggestions are optional. Typed topics still work.
    return () => controller.abort();
  }, [ideaKey, localIdeas, suggestions?.key]);
  const editorIdeas =
    localIdeas ?? (suggestions?.key === ideaKey ? suggestions.ideas : []);
  const age = data?.prefs.homeHours ?? (data?.samples ? 0 : defaultHomeHours);
  const ageControl = (
    <AgePicker
      compact
      value={age}
      disabled={busy || loading}
      choose={(homeHours) => settings({ homeHours })}
    />
  );
  const languageControl = data && (
    <LanguagePicker
      available={data.languages ?? []}
      value={pendingLanguage ?? data.prefs.language ?? "all"}
      disabled={busy || loading}
      pending={!!pendingLanguage}
      choose={(language) => settings({ language })}
    />
  );
  const graphControl = (
    <button
      className="readerGraph"
      {...graphTrigger(ready)}
      aria-haspopup="dialog"
      onClick={() => {
        setOptions(false);
        openMap("");
      }}
    >
      <Network aria-hidden /> Graph
    </button>
  );
  const personalTitle = (
    <div className="personalTitle">
      <h1>{similar ? "Similar to likes" : "For you"}</h1>
      <ChevronDown aria-hidden="true" />
      <select
        aria-label="Switch feed"
        value={similar ? "Similar" : "Home"}
        onChange={(e) => {
          const value = e.target.value;
          if (value === "Home" || value === "Liked" || value === "Similar")
            navigate(value);
          else navigate("Feed", value);
        }}
      >
        <option value="Home">For you</option>
        <option value="Liked">Liked posts</option>
        <option value="Similar">Similar to likes</option>
        {switcher.map((a) => (
          <option key={a.id} value={a.id}>
            {libraryName(a)}
          </option>
        ))}
      </select>
    </div>
  );
  // Preserve the curator's title, but disambiguate identical names in navigation.
  function libraryName(a: Algo) {
    const same = switcher.filter(
      (b) => b.config.name.toLowerCase() === a.config.name.toLowerCase(),
    );
    if (same.length < 2) return a.config.name;
    const topic = a.config.topics[0];
    if (topic && same.filter((b) => b.config.topics[0] === topic).length === 1)
      return a.config.name + " · " + topic;
    const index = same
      .map((b) => b.id)
      .sort()
      .indexOf(a.id);
    return a.config.name + " · " + (index + 1);
  }
  const studio = page === "Studio" && !editor;
  const catalog = explore || page === "My feeds";
  const designing = studio && advanced;
  const canvas = designing
    ? (theme.canvas ?? templates.Split)
    : !special && !editor && !catalog
      ? theme.canvas
      : undefined;
  const simpleHome =
    focusHome && !canvas && !theme.panels && theme.layout !== "wide";
  usePositions(
    editor
      ? draftKey(userKey, editor.original?.id, editor.fork)
      : viewKey + (designing ? ".canvas" : ""),
    ready &&
      !!data &&
      loadedRoute === route &&
      !(editor && waiting && !data.items.length),
  );
  const setCanvas = (canvas: Canvas) => previewTheme({ ...theme, canvas });
  const previewStyle = (next: Theme) => {
    if (
      next.mascot &&
      next.canvas &&
      !next.canvas.Mascot[2] &&
      (next.character !== theme.character || !theme.mascot)
    ) {
      const restored = toggle(next.canvas, "Mascot");
      if (restored) next = { ...next, canvas: restored };
    }
    if (
      next.canvas &&
      next.mascotHeight &&
      next.mascotHeight !== theme.mascotHeight
    ) {
      next = {
        ...next,
        canvas: mascotHeight(
          next.canvas,
          next.mascotHeight,
          window.innerHeight,
        ),
      };
    }
    previewTheme(next);
  };
  const grip = (k: Tile) =>
    designing && canvas ? <Handles k={k} c={canvas} set={setCanvas} /> : null;
  function start(a?: Algo, fork = false, draft?: Config) {
    if (a?.blendWith)
      return a.id === id && !editor
        ? openBlend({ blend: true })
        : openSocialPanel({ peer: a.blendWith, blend: true });
    const platforms = availableSources(data?.coverage ?? []);
    const enabled = data?.prefs.platforms ?? [
      ...new Set([
        ...platforms,
        ...(canRequest ? (data?.topicProviders ?? []) : []),
      ]),
    ];
    const saved = loadView(
      draftKey(userKey, fork ? undefined : a?.id, fork ? a?.id : undefined),
      builder,
    );
    if (
      draft &&
      saved &&
      JSON.stringify(saved.initial) !== JSON.stringify(draft) &&
      !confirm(
        "Replace your saved draft “" +
          saved.initial.name +
          "” with this new mix?",
      )
    )
      return;
    const resume =
      !draft &&
      saved &&
      saved.original === (fork ? undefined : a?.id) &&
      saved.fork === (fork ? a?.id : undefined) &&
      (!saved.original || saved.revision === a?.revision)
        ? saved
        : undefined;
    if (!resume)
      storeView(
        "offset." +
          draftKey(userKey, fork ? undefined : a?.id, fork ? a?.id : undefined),
        undefined,
      );
    const initial =
      draft ??
      resume?.initial ??
      (a
        ? {
            ...a.config,
            topicSearch: fork ? false : a.config.topicSearch,
            theme: fork ? undefined : a.config.theme,
            name: fork
              ? a.config.name.slice(0, 49).trimEnd() + " remix"
              : a.config.name,
          }
        : {
            ...base,
            windowHours: data?.samples ? 0 : defaultHomeHours,
            sources: enabled.length ? enabled : base.sources,
            topicSearch: canRequest && (data?.prefs.topicSearch ?? true),
            name: "My mix",
          });
    pendingRead.current?.abort();
    ++seq.current;
    loadingNow(false);
    window.history.pushState(
      {
        unfeedEditor: true,
        unfeedFrom: page,
        unfeedTab: tab,
        unfeedRoute: route,
        unfeedDraft: draftKey(
          userKey,
          fork ? undefined : a?.id,
          fork ? a?.id : undefined,
        ),
      },
      "",
      location.pathname + location.search,
    );
    say("");
    edit({
      initial,
      requested: !!draft || fork,
      advanced: resume?.advanced,
      original: fork ? undefined : a,
      fork: fork ? a?.id : undefined,
    });
    show(initial);
    fail("");
    set((prev) =>
      prev
        ? {
            ...prev,
            items: [],
            graph: undefined,
            links: undefined,
            signals: undefined,
          }
        : prev,
    );
    openMap(undefined);
    wait(true);
    window.scrollTo(0, 0);
  }
  const follow = (a: Algo) => (
    <button
      disabled={busy}
      aria-label={(a.following ? "Unfollow " : "Follow ") + a.config.name}
      className={a.following ? "selected" : ""}
      onClick={() =>
        act(
          { op: "follow", id: a.id, on: !a.following },
          a.following ? "Unfollowed" : "Added to Library",
        )
      }
    >
      {a.following ? <Check /> : <Plus />}
      {a.following ? "Following" : "Follow"}
    </button>
  );
  const link = (a: Algo) => (
    <a
      href={"/?feed=" + a.id}
      onClick={(e) => {
        if (!e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          navigate("Feed", a.id);
        }
      }}
    >
      {a.config.name}
    </a>
  );
  const list = switcher.filter(
    (a) =>
      filter === "All" ||
      (filter === "Following"
        ? a.following ||
          (!a.mine &&
            data?.people.some(
              (p) => p.mode === "follow" && p.handle === a.curator,
            ))
        : a.mine),
  );
  const savedTerm = collection && !editor ? search.trim().toLowerCase() : "";
  const [pinFilter, pinSource] = useState<Source>();
  const selectedSource =
    collection &&
    !editor &&
    data?.items.some((r) => r.post.source === pinFilter)
      ? pinFilter
      : undefined;
  const searched = savedTerm
    ? (data?.items.filter(({ post: p }) =>
        [p.title, p.body, p.author, p.community, p.source]
          .join(" ")
          .toLowerCase()
          .includes(savedTerm),
      ) ?? [])
    : (data?.items ?? []);
  const listed = selectedSource
    ? searched.filter((r) => r.post.source === selectedSource)
    : searched;
  // Ranked suggestions can follow sparse guest results. Never render
  // them as matches, or scroll into them without a deliberate request.
  const interests = data?.prefs.paused ? [] : (data?.prefs.interests ?? []);
  const topicKey = JSON.stringify([
    page,
    id,
    interests,
    filter,
    sort,
    age,
    data?.prefs.language,
    data?.prefs.platforms,
    data?.prefs.muted,
    data?.prefs.qualityOnly,
  ]);
  const focusTopics = focusHome && interests.length > 0;
  const onTopic = focusTopics ? listed.filter((r) => !r.discovery) : listed;
  const folded = listed.length > onTopic.length && exploreKey !== topicKey;
  // A refresh can append a new match after a previously revealed suggestion.
  // Keep the "Beyond your topics" divider attached to the right group.
  const shownItems = folded
    ? onTopic
    : onTopic.length === listed.length
      ? listed
      : [...onTopic, ...listed.filter((r) => r.discovery)];
  const canExtend = !!(
    data?.handle &&
    !editor &&
    !collection &&
    !data.samples &&
    !data.prefs.paused &&
    !pendingSelection?.checking &&
    !data.windowFull &&
    shownItems.length < windowCap &&
    (page === "Home"
      ? data.prefs.topicSearch && data.prefs.interests.length
      : page === "Feed" &&
        active?.mine &&
        active.config.topicSearch &&
        active.config.topics.length)
  );
  const remote =
    canExtend &&
    !data?.hasMore &&
    limit >= shownItems.length &&
    (pageError || exhausted !== resumeKey);
  const matchesInView =
    page === "Home" ? shownItems.filter((item) => !item.discovery).length : 0;
  const thinHome =
    page === "Home" &&
    !editor &&
    !!data &&
    !data.samples &&
    !data.prefs.paused &&
    !data.languageMiss &&
    !loading &&
    !waiting &&
    !pendingSelection?.checking &&
    !error &&
    matchesInView < 8 &&
    !!data.prefs.interests.length;
  const viewLabel = interests[0] || "For you";
  const extraTopics = interests.length > 1 ? " +" + (interests.length - 1) : "";
  const shortFeed =
    focusHome &&
    !error &&
    !loading &&
    !waiting &&
    !data?.languageMiss &&
    !pendingSelection?.checking &&
    ((folded && limit >= onTopic.length) ||
      !shownItems.length ||
      (thinHome &&
        listed.length === onTopic.length &&
        !data?.hasMore &&
        !remote));
  const refinements =
    focusHome && data
      ? {
          source: filter,
          prefs: data.prefs,
          age,
          disabled: busy || loading || waiting,
          allSources: () => chooseChannel("All"),
          update: settings,
        }
      : undefined;
  const canLookUp =
    !!data?.prefs.interests.some((t) => safeKeyword(t)) &&
    !!data?.topicProviders?.length;
  const onboarding = ["Setup", "Login", "Join"].includes(page) && !editor;
  const personalGraph =
    !!data &&
    !editor &&
    (page === "Home" || !!active || similar) &&
    !data.prefs.paused &&
    sort === "personal";
  const activeNodes = useMemo(
    () =>
      personalGraph && data
        ? branches(data.items, data.prefs.interests, page === "Home")
        : [],
    [personalGraph, data?.items, data?.prefs.interests, page],
  );
  function localLink(event: React.MouseEvent) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;
    const a = (event.target as Element).closest("a");
    if (
      !a ||
      a.target ||
      a.hasAttribute("download") ||
      (a.getAttribute("href") !== "/" &&
        !a.getAttribute("href")?.startsWith("/?"))
    )
      return;
    const url = new URL(a.href);
    if (url.origin !== location.origin || url.hash) return;
    const name =
      a.getAttribute("href") === "/"
        ? "Discover"
        : url.searchParams.get("view");
    const feed = url.searchParams.get("feed");
    if (
      !feed &&
      (!name ||
        ![
          "Login",
          "Setup",
          "Join",
          "People",
          "Liked",
          "Similar",
          "Discover",
          ...nav,
        ].includes(name))
    )
      return;
    event.preventDefault();
    if (feed) navigate("Feed", feed);
    else if (name) navigate(name);
  }
  const [socialPanel, openSocialPanel] = useState<{
    peer?: string;
    blend?: boolean;
  }>();
  const [blendIntent, requestBlend] = useState<{
    feed: string;
    action: Intent;
  }>();
  const openBlend = (action: Intent) => requestBlend({ feed: id, action });
  useEffect(() => {
    requestBlend(undefined);
  }, [id, data?.handle]);
  function refreshBlend(rerank = false) {
    views.clear();
    if (!active?.blendWith) return;
    if (rerank && sort !== "personal") chooseOrder("personal");
    else read();
  }
  const friendsButton = data?.handle && (
    <Friends
      key={data.handle ?? "guest"}
      handle={data.handle}
      incoming={data.friendRequests ?? 0}
      unread={data.friendUnread ?? 0}
      requested={socialPanel}
      consumed={() => openSocialPanel(undefined)}
      topics={data.prefs.paused ? [] : data.prefs.interests}
      onBlend={refreshBlend}
      currentBlend={
        !editor && !special && !catalog && active?.blendWith
          ? { handle: active.blendWith, focus: () => openBlend({}) }
          : undefined
      }
      go={(p, i) => {
        if (i?.startsWith("blend-") && i === id && !editor) read();
        else navigate(p, i);
      }}
      updated={(count, blocked, unread) => {
        if (
          blocked ||
          count !== data.friendRequests ||
          unread !== data.friendUnread
        ) {
          views.clear();
          revisionChannel.current?.postMessage("invalidate");
        }
        if (blocked) read();
        else
          set((prev) =>
            prev &&
            prev.handle === data.handle &&
            (prev.friendRequests !== count || prev.friendUnread !== unread)
              ? { ...prev, friendRequests: count, friendUnread: unread }
              : prev,
          );
      }}
    />
  );
  const findPosts: PostLookup | undefined =
    !data?.samples && !data?.prefs.paused && data?.topicProviders?.length
      ? {
          signed: !!data.handle,
          enabled: data.prefs.topicSearch,
          review: (term) => reviewTopics([term]),
          providers: sources.filter(
            (s) =>
              (data.topicProviders?.includes(s) || s === "YouTube") &&
              (!data.prefs.platforms || data.prefs.platforms.includes(s)),
          ),
          channelsOnly: !data.topicProviders.includes("YouTube"),
        }
      : undefined;
  const feedLookup = usePostLookup(
    active?.config.topics.length === 1 ? active.config.topics[0].trim() : "",
    findPosts,
    active?.config.sources,
  );
  const previewTerm =
    editor && preview?.topics.length === 1 ? preview.topics[0].trim() : "";
  const previewLookup = usePostLookup(previewTerm, findPosts, preview?.sources);
  const landing = discover && !editor && !!data && !error;
  // Preview is scoped to Studio. Only applied settings reach public pages.
  const appliedPalette = data ? appearance(data.prefs.theme) : undefined;
  const visiblePalette = appearance(theme);
  useLayoutEffect(() => {
    if (appliedPalette) saveAppearance(appliedPalette);
  }, [appliedPalette]);
  useLayoutEffect(() => {
    if (appliedPalette) applyAppearance(visiblePalette);
  }, [visiblePalette, appliedPalette]);
  if (landing)
    return (
      <>
        <Layer items={theme.decals} />
        <Landing
          findPosts={findPosts}
          navigate={navigate}
          localLink={localLink}
          userKey={userKey}
          day={data.day}
          asOf={data.asOf}
          build={(rule) => start(undefined, false, rule)}
          prefs={data.prefs}
          readTopics={(interests, topicSearch) =>
            firstRead({ interests, topicSearch })
          }
          providers={data.topicProviders}
          theme={theme}
          join={() => navigate("Join")}
          platforms={imported}
          entries={data.entries ?? []}
          studio={() => navigate("Studio")}
          signed={!!data.handle}
          feeds={data.algos.filter((a) => a.public)}
          samples={data.samples}
          library={() => navigate(data.handle ? "Home" : "Login")}
          create={(text) => {
            if (!text.trim()) return start();
            const topics = split(
              text.replace(
                /^(show me |i want |more )?(posts |videos )?(about |on )?/i,
                "",
              ),
            )
              .map((t) => t.slice(0, 50))
              .slice(0, 8);
            start(undefined, false, {
              ...base,
              windowHours: data?.samples ? 0 : defaultHomeHours,
              sources:
                data.prefs.platforms ??
                (imported.length
                  ? [
                      ...new Set([
                        ...imported,
                        ...(canRequest ? (data.topicProviders ?? []) : []),
                      ]),
                    ]
                  : base.sources),
              topicSearch: canRequest && (data.prefs.topicSearch ?? true),
              name: topics.join(", ").slice(0, 55) || "My mix",
              topics,
              strict: false,
            });
          }}
        />
      </>
    );
  return (
    <div
      className={
        "shell" +
        (onboarding ? " entryFlow" : "") +
        (onboarding && page === "Setup" ? " firstFeed" : "") +
        (editor ? " editing" : "") +
        (masonry ? " tiled" : "") +
        (catalog && !editor ? " catalog" : "") +
        (explore && !editor ? " marketView" : "") +
        (studio ? " studioView" : "") +
        (special && !studio && !editor ? " standalone" : "")
      }
      onClick={localLink}
      data-reading={focusHome ? "home" : undefined}
      data-simple={simpleHome || undefined}
      data-inline-controls={
        (focusHome && (simpleHome || canvas?.Controls[2] === 0)) || undefined
      }
      data-skin={theme.skin ?? "Butter"}
      data-tinted={!!theme.tint}
      data-canvas={!!canvas}
      data-design={designing}
      data-resize={
        !simpleHome && !canvas && (studio || (!editor && !catalog && !special))
      }
      data-flip={panels.flip}
      style={
        {
          "--mascotHeight": (theme.mascotHeight ?? 310) + "px",
          "--railWidth": panels.library + "vw",
          "--library": panels.library + "%",
          "--tools": panels.tools + "%",
          "--textScale": panels.text / 100,
          "--mediaSize": panels.media + "%",
        } as React.CSSProperties
      }
      data-paper={theme.paper}
      data-accent={theme.accent}
      data-density={theme.density}
      data-type={theme.type}
      data-layout={theme.layout}
    >
      {onboarding ? (
        <div className="entryNav">
          <a href="/?view=Discover" className="word">
            unfeed.
          </a>
          <button onClick={() => navigate("Explore")}>
            {data?.handle ? (
              "Discover"
            ) : (
              <>
                Discover feeds <ArrowRight />
              </>
            )}
          </button>
          <NavbarPins items={theme.decals} />
        </div>
      ) : (
        <header>
          {loading && (
            <span
              className="progressInk"
              aria-label="Updating feed"
              role="progressbar"
            />
          )}
          <div className="bar">
            <a href="#content" className="skipPage">
              Skip to content
            </a>
            {editor ? (
              <a href="/?view=Home" className="word" aria-label="Unfeed home">
                unfeed.
              </a>
            ) : (
              <>
                <ReaderNav
                  focus={
                    focusHome ? (
                      <div className="focusBar">
                        <button
                          className="focusViews"
                          disabled={!data || !ready}
                          aria-haspopup="dialog"
                          aria-expanded={showOptions}
                          aria-label={
                            viewLabel + extraTopics + ", feed options"
                          }
                          onClick={() => setOptions(true)}
                        >
                          <span dir="auto">{viewLabel}</span>
                          {extraTopics && <b>{extraTopics}</b>}
                          <ChevronDown />
                        </button>
                        <button
                          className="focusTune"
                          disabled={!data || !ready}
                          aria-label={
                            interests.length || data?.prefs.paused
                              ? "Tune feed"
                              : "Pick topics"
                          }
                          aria-haspopup="dialog"
                          onClick={() => preferences()}
                        >
                          <SlidersHorizontal />{" "}
                          {interests.length || data?.prefs.paused
                            ? "Tune"
                            : "Pick topics"}
                        </button>
                      </div>
                    ) : undefined
                  }
                  pins={theme.decals}
                  friends={friendsButton}
                  openFriends={() =>
                    data?.handle ? openSocialPanel({}) : navigate("Login")
                  }
                  page={page}
                  canBack={canBack}
                  origin={tab}
                  editing={!!editor}
                  card={data?.card}
                  handle={data?.handle}
                  ready={!!data}
                  interactive={ready}
                  go={navigate}
                  create={() => start()}
                  preferences={() => preferences()}
                  advanced={() => openAdvanced({})}
                  graph={() => {
                    if (
                      !editor &&
                      !studio &&
                      page !== "Home" &&
                      !active &&
                      !similar &&
                      !collection
                    )
                      navigate("Home");
                    openMap("");
                  }}
                />
                <Mascot look={character} />
              </>
            )}
          </div>
        </header>
      )}
      <Layer items={theme.decals} />
      {shop && data && (
        <StickerShop
          prefs={data.prefs}
          close={() => openShop(false)}
          collected={(prefs) => {
            views.clear();
            revisionChannel.current?.postMessage("collection");
            openShop(false);
            set((prev) => (prev ? { ...prev, prefs } : prev));
            storeView(
              "studioSection." +
                JSON.stringify(data.storageHandle ?? data.handle),
              "Stickers",
            );
            if (!studio) navigate("Studio");
            if (studio && matchMedia("(max-width:740px)").matches)
              window.scrollTo({ top: 0, behavior: "instant" });
            say("Choose a sticker to pin");
          }}
        />
      )}
      {designing && canvas && data && (
        <div className="canvasBar">
          <button onClick={() => building(false)}>← Studio</button>
          {Object.keys(templates).map((key) => (
            <button
              key={key}
              onClick={() =>
                setCanvas({
                  ...templates[key],
                  Mascot: canvas.Mascot[2]
                    ? templates[key].Mascot
                    : canvas.Mascot,
                })
              }
            >
              {key}
            </button>
          ))}
          <details>
            <summary>Blocks ▾</summary>
            <div>
              {tiles
                .filter((k) => k !== "Stream")
                .map((k) => (
                  <button
                    key={k}
                    aria-pressed={!!canvas[k][2]}
                    onClick={() => {
                      const result = toggle(canvas, k);
                      if (result) setCanvas(result);
                      else say("Make a free 2 × 2 space first");
                    }}
                  >
                    {canvas[k][2] ? "✓ " : "+ "}
                    {k}
                  </button>
                ))}
            </div>
          </details>
          {!!canvas.Mascot[2] && character !== "Off" && (
            <label className="heightAdjust">
              Mascot height
              <input
                type="range"
                min={120}
                max={420}
                value={theme.mascotHeight ?? 310}
                onChange={(e) =>
                  previewStyle({
                    ...theme,
                    canvas,
                    mascotHeight: Number(e.target.value),
                  })
                }
              />
            </label>
          )}
          <small>Drag labels to move · Drag borders to resize</small>
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              settings({ theme: { ...theme, canvas } }, "Layout saved")
            }
          >
            Apply layout
          </button>
        </div>
      )}
      <main id="content" tabIndex={-1}>
        {designing && canvas && <Borders c={canvas} set={setCanvas} />}
        {canvas && (
          <div
            className="canvasMascot"
            style={layoutStyle(canvas, "Mascot")}
            data-dock={
              character === "Off"
                ? "none"
                : canvas.Mascot[0] === 0
                  ? "left"
                  : canvas.Mascot[0] + canvas.Mascot[2] === 12
                    ? "right"
                    : "inside"
            }
            data-floor={canvas.Mascot[1] + canvas.Mascot[3] === 12}
          >
            {grip("Mascot")}
            {character !== "Off" && (
              <div
                className="mascotFrame"
                data-side={
                  canvas.Mascot[0] + canvas.Mascot[2] / 2 > 6 ? "right" : "left"
                }
              >
                <Mascot look={character} mini />
              </div>
            )}
            {designing && character === "Off" && "Mascot off"}
          </div>
        )}
        {!editor && (!special || studio) && !explore && (
          <div className={canvas ? "freeLibrary" : "libraryRail"}>
            {!special || studio || editor ? (
              <div
                className={canvas ? "libraryRail" : "feedGroup"}
                style={layoutStyle(canvas, "Library")}
              >
                {grip("Library")}
                <h2>Library</h2>
                {[
                  ["Home", "For you"],
                  ["Liked", "Liked posts"],
                  ["Saved", "Saved posts"],
                ].map(([v, label]) => (
                  <button
                    key={v}
                    aria-pressed={
                      (page === v || (v === "Liked" && similar)) && !editor
                    }
                    onClick={() => navigate(v)}
                  >
                    {v === "Home" ? (
                      <House />
                    ) : v === "Saved" ? (
                      <Bookmark />
                    ) : (
                      <Heart />
                    )}
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
            {!special || studio || editor ? (
              <div
                className={canvas ? "libraryRail feedBlock" : "feedGroup"}
                style={layoutStyle(canvas, "Feeds")}
              >
                {grip("Feeds")}
                <div className="libraryTitle">
                  <h2>My feeds</h2>
                  <button
                    aria-label="New feed"
                    title="New feed"
                    onClick={() => start()}
                    disabled={!!editor}
                  >
                    <Plus />
                  </button>
                </div>
                {!switcher.length && (
                  <button
                    className="findFeeds"
                    onClick={() => navigate("Explore")}
                  >
                    <Compass />
                    Discover feeds
                  </button>
                )}
                {switcher.map((a) => (
                  <button
                    key={a.id}
                    aria-pressed={id === a.id && !editor}
                    onClick={() => navigate("Feed", a.id)}
                  >
                    <FeedArt className="feedTile" feed={a} />
                    <span>{libraryName(a)}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        )}{" "}
        {data &&
          !simpleHome &&
          !editor &&
          (!special || designing) &&
          !catalog && (
            <div className="railPanel" style={layoutStyle(canvas, "Controls")}>
              {grip("Controls")}
              {focusHome ? (
                <section className="readerSettings" aria-label="Feed controls">
                  <h2>{interests.length ? "Your topics" : "For you"}</h2>
                  {data.prefs.paused ? (
                    <p>Personalization paused</p>
                  ) : (
                    !!interests.length && (
                      <p dir="auto">{interests.join(", ")}</p>
                    )
                  )}
                  <button
                    className="primary"
                    aria-haspopup="dialog"
                    onClick={() => preferences()}
                  >
                    <SlidersHorizontal />
                    {interests.length || data.prefs.paused
                      ? "Tune feed"
                      : "Pick topics"}
                  </button>
                  <button
                    className="railFilters"
                    aria-haspopup="dialog"
                    aria-expanded={showOptions}
                    onClick={() => setOptions(true)}
                  >
                    Filters <ChevronDown />
                  </button>
                </section>
              ) : active?.blendWith ? (
                <BlendRoom
                  key={JSON.stringify([
                    data.handle,
                    active.id,
                    active.blendWith,
                  ])}
                  handle={active.blendWith}
                  room={active.id.slice("blend-".length)}
                  intent={
                    blendIntent?.feed === id ? blendIntent.action : undefined
                  }
                  consume={() => requestBlend(undefined)}
                  suggestions={data.prefs.paused ? [] : data.prefs.interests}
                  changed={refreshBlend}
                  read={(count) =>
                    set((prev) =>
                      prev && prev.handle === data.handle
                        ? {
                            ...prev,
                            friendUnread: Math.max(
                              0,
                              (prev.friendUnread ?? 0) - count,
                            ),
                          }
                        : prev,
                    )
                  }
                />
              ) : collection ? (
                <div className="savedGuide">
                  <h2>
                    {data.items.length
                      ? "Sources"
                      : likes
                        ? "Your likes"
                        : "Your bookmarks"}
                  </h2>
                  {data.items.length ? (
                    <>
                      <div className="savedSources">
                        {Array.from(
                          new Set(data.items.map((r) => r.post.source)),
                        ).map((source) => (
                          <button
                            key={source}
                            onClick={() => {
                              pinSource(
                                selectedSource === source ? undefined : source,
                              );
                              more(20);
                            }}
                            aria-pressed={selectedSource === source}
                          >
                            <Brand s={source} />
                            {source}
                            <b>
                              {
                                data.items.filter(
                                  (r) => r.post.source === source,
                                ).length
                              }
                            </b>
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p>
                      {likes
                        ? "Tap a heart to keep a post here."
                        : "Tap a bookmark to read it later."}
                    </p>
                  )}
                  <button
                    className="mixSources"
                    onClick={() => navigate("Explore")}
                  >
                    <Compass />
                    Discover feeds <ArrowRight />
                  </button>
                </div>
              ) : (
                <>
                  <h2>
                    {similar
                      ? "Similar to likes"
                      : active
                        ? "Tune this feed"
                        : "Your feed"}
                  </h2>
                  {similar ? (
                    <p>Recommendations from posts you liked.</p>
                  ) : active?.config.description ? (
                    <p>{active.config.description}</p>
                  ) : !imported.length ? (
                    <p>No posts imported yet.</p>
                  ) : null}
                  <div className="topicStack">
                    {(active?.config.topics ?? data.prefs.interests)
                      .slice(0, 5)
                      .map((t, i) => (
                        <span key={i}>{t}</span>
                      ))}
                  </div>
                  {active && (
                    <div className="weights">
                      {signals.map((name, i) => (
                        <label key={name}>
                          <span>
                            {name}
                            <b>{active.config.weights[i]}</b>
                          </span>
                          <meter
                            min="0"
                            max="100"
                            value={active.config.weights[i]}
                          />
                        </label>
                      ))}
                    </div>
                  )}
                  <button
                    className="primary"
                    onClick={() =>
                      active ? start(active, !active.mine) : preferences()
                    }
                  >
                    {active ? (
                      active.mine ? (
                        "Edit feed"
                      ) : (
                        "Remix feed"
                      )
                    ) : (
                      <>
                        <SlidersHorizontal />{" "}
                        {interests.length || data.prefs.paused
                          ? "Tune feed"
                          : "Pick topics"}
                      </>
                    )}
                    <ArrowRight />
                  </button>
                  {!designing && (
                    <div className="mixNote">
                      <button
                        className="graphAction"
                        {...graphTrigger(ready)}
                        onClick={() => openMap("")}
                      >
                        <Orbit /> Graph <ArrowUpRight />
                      </button>
                      {data.prefs.paused ? (
                        <p>Personalization paused.</p>
                      ) : sort === "personal" && activeNodes.length ? (
                        <div className="branchTease">
                          {activeNodes
                            .filter(
                              (n) =>
                                n.kind === "interest" ||
                                n.kind === "saved" ||
                                n.kind === "less" ||
                                n.kind === "liked" ||
                                n.posts.length > 1,
                            )
                            .slice(0, 4)
                            .map((n) => (
                              <button
                                key={n.kind + n.label}
                                {...graphTrigger(ready)}
                                onClick={() => openMap({ branch: branchId(n) })}
                                aria-haspopup="dialog"
                                title={"See matches for " + n.label}
                              >
                                <span dir="auto">{n.label}</span>
                                <b>{n.posts.length}</b>
                              </button>
                            ))}
                        </div>
                      ) : null}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        {data && catalog && !explore && !editor && (
          <div className="railPanel">
            <h2>Start a feed</h2>
            <p>Pick topics, sources and ranking. Preview changes as you go.</p>
            <button className="primary" onClick={() => start()}>
              Create feed <ArrowRight />
            </button>
            <button onClick={() => navigate("People")}>Find curators</button>
          </div>
        )}
        {rename && (
          <RenameFeed
            feed={rename}
            busy={busy}
            error={error}
            close={() => {
              fail("");
              renameFeed(undefined);
            }}
            save={(config) =>
              act(
                {
                  op: "save",
                  id: rename.id,
                  revision: rename.revision,
                  config,
                  publish: rename.public,
                },
                "Feed updated",
              )
            }
          />
        )}
        {data ? (
          <GraphPanel
            ref={graphPanel}
            scope={scope}
            samples={!!data.samples}
            advanced={
              page === "Home" && !editor
                ? (topic) => openAdvanced({ topic })
                : undefined
            }
            personal={
              !editor && (page === "Home" || !!active || similar)
                ? {
                    nodes: activeNodes,
                    paused: !!data.prefs.paused,
                    ranked: sort === "personal",
                    tune: () => {
                      openMap(undefined);
                      preferences();
                    },
                  }
                : undefined
            }
            loading={loading}
            items={data.items}
            feedName={
              preview?.name ??
              active?.config.name ??
              (collection
                ? collectionTitle
                : similar
                  ? "Similar to likes"
                  : "For you")
            }
            links={data.links ?? []}
            saved={data.history.saved}
            busy={busy}
            error={error}
            memoryKey={
              data.prefs.paused || editor || studio
                ? undefined
                : "trail." + viewKey
            }
            save={
              editor || studio || page === "Saved"
                ? undefined
                : (post, on) =>
                    void act({
                      op: "react",
                      kind: "saved",
                      id: post,
                      on,
                      scope,
                    })
            }
            read={(i) => {
              if (savedTerm) searchFor("");
              if (selectedSource) pinSource(undefined);
              more((v) => Math.max(v, i + 1));
            }}
          />
        ) : null}
        {rankPanel && data && (
          <Advanced
            prefs={data.prefs}
            sources={imported}
            topic={rankPanel.topic}
            busy={busy}
            error={error}
            close={() => openAdvanced(undefined)}
            commit={(mix) => void settings(mix, "Ranking saved")}
          />
        )}
        {error && !rename && !prefs && (
          <div className="readerNotice" role="alert">
            {error} <button onClick={() => read()}>Retry</button>
          </div>
        )}
        {notice && (
          <div className="readerNotice" role="status">
            {notice}{" "}
            {notice === "Post hidden" && undo && (
              <button
                style={{ color: "#111" }}
                onClick={() =>
                  act(
                    { op: "react", kind: "hidden", scope, id: undo, on: false },
                    "Restored",
                  )
                }
              >
                Undo
              </button>
            )}
          </div>
        )}
        {!data && !error && <p>Loading feeds…</p>}
        {prefs && (
          <dialog
            className="editPrefs focusSheet"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                const r = e.currentTarget.getBoundingClientRect();
                if (
                  e.clientX < r.left ||
                  e.clientX > r.right ||
                  e.clientY < r.top ||
                  e.clientY > r.bottom
                )
                  personalize(undefined);
              }
            }}
            aria-label="Tune feed"
            ref={(el) => {
              if (el && !el.open) el.showModal();
            }}
            onCancel={() => personalize(undefined)}
          >
            <div className="row">
              <h2>
                {interests.length || prefs.paused ? "Tune feed" : "Pick topics"}
              </h2>
              <button aria-label="Close" onClick={() => personalize(undefined)}>
                <X />
              </button>
            </div>
            <div className="preferenceFields">
              {!interests.length && !prefs.paused && (
                <p className="whyTune">
                  Follow a topic across apps. See new posts, videos and articles
                  together here.
                </p>
              )}
              {data && (
                <TuneTopics
                  starters={editorIdeas}
                  data={data}
                  prefs={prefs}
                  change={personalize}
                  raw={topicDraft}
                  write={setTopicDraft}
                />
              )}
              {!prefs.paused && !preferenceIssue && !!appliedTopics.length && (
                <TopicLink topics={appliedTopics} />
              )}
              <button
                type="button"
                role="switch"
                aria-checked={!!prefs.qualityOnly}
                aria-label="Filter low-quality posts"
                className="qualitySwitch"
                onClick={() =>
                  personalize({ ...prefs, qualityOnly: !prefs.qualityOnly })
                }
              >
                <span>
                  Filter low-quality posts
                  <small>Hide promos, engagement bait and weak matches.</small>
                </span>
                <i aria-hidden="true" />
              </button>
              <details
                className="tuneFold"
                open={sourcesFirst}
                onToggle={(e) => setSourcesFirst(e.currentTarget.open)}
              >
                <summary>
                  Sources
                  <span>
                    {selectedPlatforms.length === sources.length
                      ? "All"
                      : selectedPlatforms.length + " selected"}
                  </span>
                  <ChevronDown />
                </summary>
                <SourcePicker
                  compact
                  showIssue={false}
                  canRequest={canRequest}
                  value={selectedPlatforms}
                  providers={data?.topicProviders}
                  imported={imported}
                  change={(platforms) => personalize({ ...prefs, platforms })}
                />
              </details>
              <details className="tuneFold">
                <summary>
                  Advanced
                  <span>
                    {prefs.muted.length ? prefs.muted.length + " muted" : ""}
                  </span>
                  <ChevronDown />
                </summary>
                <Terms
                  name="Mute words or authors"
                  values={prefs.muted}
                  change={(muted) => personalize({ ...prefs, muted })}
                />
                <button className="rankLink" onClick={() => openAdvanced({})}>
                  Ranking settings <ArrowRight />
                </button>
              </details>
              {canRequest && !!appliedTopics.length && (
                <TopicSearch
                  providers={data?.topicProviders}
                  selected={selectedPlatforms}
                  enabled={canSearch}
                  onChange={(topicSearch) =>
                    personalize({ ...prefs, topicSearch })
                  }
                />
              )}
            </div>
            {(preferenceIssue || error) && (
              <small
                className="preferenceIssue"
                role="alert"
                id="preferenceIssue"
              >
                {preferenceIssue || error}
              </small>
            )}
            <button
              className="primary"
              disabled={busy || !!preferenceIssue}
              aria-describedby={
                preferenceIssue || error ? "preferenceIssue" : undefined
              }
              onClick={applyTune}
            >
              {busy ? "Updating…" : "Apply to feed"}
            </button>
          </dialog>
        )}
        {actions &&
          !editor &&
          special &&
          (page === "Setup" ? (
            <Setup
              key={userKey}
              data={actions.data}
              userKey={userKey}
              look={character}
              skip={() => navigate("Home")}
              generate={firstRead}
            />
          ) : page === "People" ? (
            <People {...actions} findFriends={() => openSocialPanel({})} />
          ) : page === "Studio" ? (
            designing ? null : (
              <Studio
                {...actions}
                browse={() => openShop(true)}
                advanced={() => {
                  building(true);
                  window.scrollTo(0, 0);
                }}
                t={theme}
                dirty={!!draftTheme}
                reset={() => previewTheme(undefined)}
                preview={previewStyle}
              />
            )
          ) : page === "Profile" ? (
            <Profile
              {...actions}
              onSaved={(saved) => {
                applyProfile(saved);
                revisionChannel.current?.postMessage("profile");
              }}
            />
          ) : (
            <div className="entryStage">
              <div className="entryArt">
                <Computer look={character} />
              </div>
              <Login
                key={page}
                register={page === "Join"}
                clerk={clerkEnabled}
                google={googleEnabled}
                failed={loginFailed}
              />
            </div>
          ))}
        {data && explore && !editor && (
          <Market
            findPosts={findPosts}
            entries={data.entries ?? []}
            day={data.day}
            interests={data.prefs.paused ? [] : data.prefs.interests}
            character={character}
            key={userKey}
            algos={data.algos}
            imported={imported}
            search={search}
            filter={filter}
            searchFor={searchFor}
            filterBy={filterBy}
            memoryKey={"market." + userKey}
            samples={data.samples}
            loading={loading}
            go={navigate}
            follow={follow}
            remix={(a) => start(a, true)}
            edit={(a) => start(a)}
            create={(term, s) =>
              term
                ? start(undefined, false, {
                    ...base,
                    windowHours: data?.samples ? 0 : defaultHomeHours,
                    name: term,
                    topics: [term],
                    sources: s
                      ? [s]
                      : (data.prefs.platforms ??
                        (imported.length
                          ? [
                              ...new Set([
                                ...imported,
                                ...(canRequest
                                  ? (data.topicProviders ?? [])
                                  : []),
                              ]),
                            ]
                          : base.sources)),
                    topicSearch: canRequest && (data.prefs.topicSearch ?? true),
                  })
                : start()
            }
          />
        )}
        {data && page === "My feeds" && !editor && (
          <div className="directory">
            <div className="row title">
              <h1>Library</h1>
              <div className="filters" role="group" aria-label="Show feeds">
                {["All", "Created", "Following"].map((s) => (
                  <button
                    key={s}
                    className={filter === s ? "active" : ""}
                    aria-pressed={filter === s}
                    onClick={() => filterBy(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid">
              {list.map((a) => (
                <article key={a.id}>
                  <a
                    aria-label={"Read " + a.config.name}
                    href={"/?feed=" + a.id}
                    className="cover sleeveArt"
                    data-tile={a.config.art % 4}
                  >
                    <FeedArt feed={a} />
                  </a>
                  <div className="copy">
                    <h3>{link(a)}</h3>
                    <small>
                      {a.mine
                        ? "By you"
                        : a.curator
                          ? "By " +
                            (a.curator === "Unfeed"
                              ? "Unfeed"
                              : "@" + a.curator)
                          : "Guest curator"}{" "}
                      · {a.public ? "Public" : "Private"}
                    </small>
                    <p>
                      {a.config.description ||
                        a.config.topics.join(" · ") ||
                        "A custom mix from the shared library."}
                    </p>
                    <div className="row">
                      <div className="brands">
                        {a.config.sources.slice(0, 4).map((s) => (
                          <Brand s={s} key={s} />
                        ))}
                        {a.config.sources.length > 4 && (
                          <small title={a.config.sources.join(", ")}>
                            +{a.config.sources.length - 4}
                          </small>
                        )}
                        {a.followers > 0 && (
                          <small>
                            <Users />
                            {short(a.followers)}
                          </small>
                        )}
                      </div>
                      {a.mine ? (
                        <div className="ownerTools">
                          <button
                            aria-label={
                              "Rename or change cover for " + a.config.name
                            }
                            title="Name & cover"
                            onClick={() => {
                              fail("");
                              renameFeed(a);
                            }}
                          >
                            <Pencil />
                          </button>
                          <button onClick={() => start(a)}>
                            <SlidersHorizontal />
                            Edit
                          </button>
                        </div>
                      ) : (
                        follow(a)
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {!list.length && (
              <div className="directoryEmpty">
                <p>
                  {filter === "Following"
                    ? "Follow a feed to keep it here."
                    : filter === "Created"
                      ? "Feeds you make will appear here."
                      : "Your own feeds and feeds you follow live here."}
                </p>
                {filter !== "Following" && (
                  <button className="primary" onClick={() => start()}>
                    <Plus />
                    Make a feed
                  </button>
                )}
                <button onClick={() => navigate("Explore")}>
                  Discover feeds <ArrowRight />
                </button>
              </div>
            )}
          </div>
        )}
        {data && ((!catalog && !special) || editor || studio) && (
          <div className={editor ? "split" : ""}>
            {editor && (
              <Editor
                suggested={editorIdeas}
                interests={data.prefs.paused ? [] : data.prefs.interests}
                requested={editor.requested}
                previewed={preview}
                items={data.items}
                pending={waiting || loading}
                previewError={!!error}
                previous={
                  editor.original?.config ??
                  data.algos.find((a) => a.id === editor.fork)?.config
                }
                curator={data.handle ? "@" + data.handle : "Guest curator"}
                samples={data.samples}
                canRequest={canRequest}
                providers={data.topicProviders}
                coverage={data.coverage}
                memoryKey={draftKey(userKey, editor.original?.id, editor.fork)}
                busy={busy}
                published={!!editor.original?.public}
                restore={{
                  advanced: editor.advanced,
                  original: editor.original?.id,
                  revision: editor.original?.revision,
                  fork: editor.fork,
                }}
                style={theme}
                onPreview={(c, rerank) => {
                  show(c);
                  if (rerank) read("Feed", "", c);
                }}
                key={editor.fork || editor.original?.id || "new"}
                initial={editor.initial}
                cancel={(discard) => {
                  if (discard)
                    storeView(
                      draftKey(userKey, editor.original?.id, editor.fork),
                      undefined,
                    );
                  if (history.state?.unfeedEditor && history.state?.unfeedFrom)
                    history.back();
                  else navigate(page, id, false);
                  if (
                    !discard &&
                    loadView(
                      draftKey(userKey, editor.original?.id, editor.fork),
                      builder,
                    )
                  )
                    say("Draft kept in this tab");
                }}
                save={(config, publish, run) =>
                  act(
                    {
                      op: "save",
                      config,
                      publish,
                      parent: editor.fork,
                      id: editor.original?.id,
                      revision: editor.original?.revision,
                    },
                    publish ? "Published" : "Saved privately",
                    { run, config, publish },
                  )
                }
              />
            )}
            <section
              id="readerPreview"
              tabIndex={editor || studio ? -1 : undefined}
              className="stream"
              style={layoutStyle(canvas, "Stream")}
            >
              {grip("Stream")}
              {focusHome && (
                <h1 className="mobileReaderTitle screenReader">
                  {interests.length
                    ? "Your feed for " + interests.join(", ")
                    : "For you"}
                </h1>
              )}
              {studio && !canvas && (
                <Dividers theme={theme} change={previewTheme} />
              )}

              {focusHome && (
                <div className="readerLine">
                  <span dir="auto" aria-hidden="true" className="readerSubject">
                    {viewLabel}
                    {extraTopics}
                  </span>
                  <button
                    onClick={() => setOptions(true)}
                    aria-haspopup="dialog"
                    aria-expanded={showOptions}
                  >
                    Filters <ChevronDown />
                  </button>
                  <button
                    className="pickAction"
                    onClick={() => preferences()}
                    aria-haspopup="dialog"
                  >
                    <SlidersHorizontal />
                    {interests.length || data.prefs.paused
                      ? "Tune feed"
                      : "Pick topics"}
                  </button>
                </div>
              )}
              {focusHome && (
                <div
                  className="readingShortcuts"
                  role="group"
                  aria-label="Reading shortcuts"
                >
                  {!data.samples && !!shownItems.length && (
                    <Edition
                      key={viewKey + filter + data.day + !!data.prefs.paused}
                      storageKey={
                        data.prefs.paused
                          ? undefined
                          : "edition." + viewKey + "." + filter
                      }
                      day={data.day ?? 0}
                      viewer={initialData?.viewerTag ?? data.viewerTag}
                      items={shownItems}
                      saved={data.history.saved}
                      save={(post, on) =>
                        void act({
                          op: "react",
                          kind: "saved",
                          id: post,
                          on,
                          scope,
                        })
                      }
                      busy={busy || loading}
                      fail={error}
                    />
                  )}
                  {languageControl}
                  {ageControl}
                  {graphControl}
                  <button
                    className="readerFiltersButton"
                    aria-haspopup="dialog"
                    aria-expanded={showOptions}
                    onClick={() => setOptions(true)}
                  >
                    Filters <ChevronDown aria-hidden />
                  </button>
                </div>
              )}
              <FeedControls
                home={focusHome}
                opened={showOptions}
                close={() => setOptions(false)}
              >
                {editor ? (
                  <div className="liveHead">
                    <h2>Preview</h2>
                    <button
                      className="backToRules"
                      onClick={() => {
                        const rules = document.getElementById("editRules");
                        rules?.scrollIntoView({ block: "start" });
                        rules?.focus({ preventScroll: true });
                      }}
                    >
                      Edit rules
                    </button>
                    <em dir="auto">
                      {preview?.topics.join(", ") || "All topics"}
                    </em>
                  </div>
                ) : studio ? (
                  <div className="previewTools">
                    <h1>Preview</h1>
                    <button
                      className="jumpPreview"
                      onClick={() => {
                        const target =
                          document.getElementById("studioControls");
                        target?.scrollIntoView({ block: "start" });
                        target?.focus({ preventScroll: true });
                      }}
                    >
                      <Palette /> Studio
                    </button>
                  </div>
                ) : similar ? (
                  <>
                    <div className="row">
                      {personalTitle}
                      {refresh}
                    </div>
                    <button
                      className="likeSwitch"
                      onClick={() => navigate("Liked")}
                    >
                      <Heart /> Liked posts
                    </button>
                  </>
                ) : collection ? (
                  <div className="keptHead">
                    <h1>{collectionTitle}</h1>
                    <div
                      className="collectionSwitch"
                      role="group"
                      aria-label="Post library"
                    >
                      <button
                        aria-pressed={!likes}
                        onClick={() => navigate("Saved")}
                      >
                        <Bookmark /> Saved
                      </button>
                      <button
                        aria-pressed={likes}
                        onClick={() => navigate("Liked")}
                      >
                        <Heart /> Liked
                      </button>
                      {likes && !!data.items.length && !data.prefs.paused && (
                        <button onClick={() => navigate("Similar")}>
                          Similar <ArrowRight />
                        </button>
                      )}
                    </div>
                    {selectedSource && (
                      <button
                        className="pinFilter"
                        onClick={() => pinSource(undefined)}
                      >
                        {" "}
                        {selectedSource} ×
                      </button>
                    )}
                    {!!data.items.length && (
                      <label>
                        <Search />
                        <input
                          type="search"
                          autoComplete="off"
                          name={likes ? "liked" : "saved"}
                          aria-label={
                            likes ? "Search liked posts" : "Search bookmarks"
                          }
                          placeholder="Search by keyword, creator or source"
                          value={search}
                          onChange={(e) => {
                            searchFor(e.target.value);
                            more(20);
                          }}
                        />
                      </label>
                    )}
                  </div>
                ) : page === "Home" ? (
                  <>
                    <div className="row">
                      {personalTitle}
                      {refresh}
                      <button
                        className="mobileTune"
                        title="Tune feed"
                        aria-label="Tune feed"
                        onClick={() => preferences()}
                      >
                        <SlidersHorizontal />
                        <span>Tune feed</span>
                      </button>
                    </div>
                  </>
                ) : active ? (
                  <>
                    {active.public && publishedFeed === active.id && (
                      <div className="publishNote">
                        Published in Discover{" "}
                        <button
                          onClick={() => {
                            const key = JSON.stringify([
                              userKey,
                              "Explore",
                              "",
                            ]);
                            storeView(key, undefined);
                            storeView("offset." + key, undefined);
                            storeView("market." + userKey, {
                              order: "Community first",
                              selection: active.id,
                            });
                            publishedNow("");
                            navigate("Explore");
                          }}
                        >
                          View listing <ArrowRight />
                        </button>
                      </div>
                    )}
                    {active.blendWith ? (
                      <>
                        <div className="feedTitle blendTitle">
                          <span className="blendArt" aria-hidden="true">
                            <i />
                            <i />
                          </span>
                          <h1>{active.config.name}</h1>
                          <span
                            className="blendLock"
                            title="Private blend"
                            role="img"
                            aria-label="Private blend"
                          >
                            <LockKeyhole />
                          </span>
                          {refresh}
                          <button
                            className="blendTuneToggle"
                            disabled={!ready}
                            onClick={() => openBlend({ blend: true })}
                          >
                            <SlidersHorizontal /> Tune
                          </button>
                          <button
                            className="blendChatToggle"
                            disabled={!ready}
                            onClick={() => openBlend({})}
                          >
                            <MessageCircle /> Chat
                          </button>
                        </div>
                        <BlendPicks
                          key={active.id}
                          feed={active}
                          open={openBlend}
                        />
                      </>
                    ) : (
                      <>
                        <div className="feedTitle">
                          <FeedArt feed={active} />
                          <h1>{active.config.name}</h1>
                          {active.mine && (
                            <button
                              className="renameButton"
                              onClick={() => {
                                fail("");
                                renameFeed(active);
                              }}
                              title="Name & cover"
                              aria-label="Rename or change cover"
                            >
                              <Pencil />
                            </button>
                          )}
                        </div>
                        <p className="description">
                          {active.public
                            ? feedSummary(active)
                            : active.config.description}
                        </p>
                        <small className="credit">
                          {active.mine
                            ? "By you"
                            : active.curator
                              ? active.curator === "Unfeed"
                                ? "By Unfeed"
                                : "By @" + active.curator
                              : "Guest curator"}{" "}
                          · v{active.revision}
                        </small>
                        {active.parent && (
                          <a
                            className="lineage"
                            href={"/?feed=" + active.parent}
                          >
                            Remixed from{" "}
                            {data.algos.find((a) => a.id === active.parent)
                              ?.config.name || "another feed"}{" "}
                            ↗
                          </a>
                        )}
                        <div className="tools">
                          {active.mine ? (
                            <button onClick={() => start(active)}>
                              <SlidersHorizontal />
                              Edit
                            </button>
                          ) : (
                            follow(active)
                          )}
                          <button onClick={() => start(active, true)}>
                            <GitFork />
                            Remix
                          </button>
                          {active.public ? (
                            <button
                              className="shareFeed"
                              aria-label="Share feed"
                              onClick={async () => {
                                try {
                                  const url =
                                    location.origin +
                                    "/?feed=" +
                                    encodeURIComponent(active.id) +
                                    "&via=share";
                                  if (
                                    navigator.share &&
                                    matchMedia("(pointer:coarse)").matches
                                  ) {
                                    await navigator.share({
                                      title: active.config.name,
                                      text:
                                        "Explore " +
                                        active.config.name +
                                        " on Unfeed",
                                      url,
                                    });
                                    metric("share");
                                    return;
                                  }
                                  await navigator.clipboard.writeText(url);
                                  metric("share");
                                  say("Link copied");
                                } catch (e) {
                                  if (
                                    e instanceof Error &&
                                    e.name === "AbortError"
                                  )
                                    return;
                                  window.prompt(
                                    "Copy feed link",
                                    location.href,
                                  );
                                }
                              }}
                            >
                              <Link2 />
                              <span>Share feed</span>
                            </button>
                          ) : (
                            <small>Private</small>
                          )}
                          {refresh}
                        </div>
                      </>
                    )}
                  </>
                ) : (
                  <h2>{loading ? "Opening feed…" : "Feed unavailable"}</h2>
                )}
                {!editor && (page === "Home" || similar || active) && (
                  <div className="readerTools">
                    {showOptions && focusHome ? (
                      <div className="viewFields">
                        {!!interests.length && (
                          <button
                            className="optionTopics"
                            onClick={() => preferences()}
                          >
                            <span dir="auto">{interests.join(", ")}</span>
                            <b>Edit topics</b>
                          </button>
                        )}
                        <label>
                          Source
                          <select
                            aria-label="Filter by platform"
                            value={filter}
                            onChange={(e) =>
                              chooseChannel(e.currentTarget.value)
                            }
                          >
                            <option value="All">All sources</option>
                            {channels.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Feed order
                          <select
                            value={sort}
                            aria-label="Sort posts"
                            onChange={(e) => chooseOrder(e.target.value)}
                          >
                            {sorts.map(([s, label]) => (
                              <option key={s} value={s}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="viewActions">
                          {!canvas && (
                            <button
                              className="viewLayout"
                              onClick={() => displayGrid(!masonry)}
                            >
                              {masonry ? <List /> : <LayoutGrid />}
                              {masonry ? "List view" : "Grid view"}
                            </button>
                          )}
                          {graphControl}
                        </div>
                      </div>
                    ) : (
                      <div
                        className="readerBar"
                        data-simple={channels.length <= 3}
                      >
                        {channels.length || filter !== "All" ? (
                          <>
                            <div
                              className="channelKeys"
                              role="group"
                              aria-label="Sources"
                            >
                              <button
                                aria-pressed={filter === "All"}
                                onClick={() => chooseChannel("All")}
                              >
                                All
                              </button>
                              {channels.map((s) => (
                                <button
                                  key={s}
                                  aria-pressed={filter === s}
                                  onClick={() => chooseChannel(s)}
                                  aria-label={s}
                                  title={s}
                                >
                                  <Brand s={s} />
                                  <span className="channelLabel">{s}</span>
                                </button>
                              ))}
                            </div>
                            <label className="platformFilter">
                              <span aria-hidden="true">
                                {(filter === "All"
                                  ? channels.slice(0, 3)
                                  : channels.filter((s) => s === filter)
                                ).map((s) => (
                                  <Brand key={s} s={s} />
                                ))}
                              </span>
                              <span>
                                {filter === "All" ? "All sources" : filter}
                              </span>
                              <ChevronDown />
                              <select
                                value={filter}
                                aria-label="Filter by platform"
                                onChange={(e) =>
                                  chooseChannel(e.currentTarget.value)
                                }
                              >
                                <option value="All">All sources</option>
                                {channels.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </>
                        ) : null}
                        {page === "Home" && (
                          <button
                            className="addChannels"
                            onClick={() => preferences(true)}
                            aria-label="Manage platforms"
                            title="Manage platforms"
                          >
                            <Plus />
                          </button>
                        )}
                        <div className="sorter">
                          {!canvas && (
                            <button
                              aria-label={masonry ? "List view" : "Grid view"}
                              title={masonry ? "List view" : "Grid view"}
                              onClick={() => displayGrid(!masonry)}
                            >
                              {masonry ? <List /> : <LayoutGrid />}
                            </button>
                          )}
                          <select
                            className="compactSort"
                            value={sort}
                            aria-label="Sort posts"
                            onChange={(e) => chooseOrder(e.target.value)}
                          >
                            {sorts.map(([s, label]) => (
                              <option key={s} value={s}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                    {page === "Home" &&
                      !showOptions &&
                      !data.prefs.paused &&
                      data.prefs.interests.length > 0 && (
                        <div
                          className="quickTopics"
                          data-open={opened.includes("filters")}
                        >
                          <button
                            onClick={() => preferences()}
                            aria-label={
                              "Edit topics: " + data.prefs.interests.join(", ")
                            }
                          >
                            <span>{data.prefs.interests[0]}</span>
                            {data.prefs.interests.length > 1 && (
                              <b>+{data.prefs.interests.length - 1}</b>
                            )}
                          </button>
                          <button
                            aria-expanded={opened.includes("filters")}
                            onClick={() =>
                              openSections((prev) =>
                                prev.includes("filters")
                                  ? prev.filter((t) => t !== "filters")
                                  : [...prev.slice(-499), "filters"],
                              )
                            }
                          >
                            Filters
                            {age !== (data.samples ? 0 : defaultHomeHours) ||
                            (data.prefs.language &&
                              data.prefs.language !== "all")
                              ? " on"
                              : ""}{" "}
                            <ChevronDown aria-hidden />
                          </button>
                        </div>
                      )}
                    {page === "Home" && !editor && showOptions && ageControl}
                    {(!focusHome || showOptions) && languageControl}
                  </div>
                )}
                {!studio && !editor && !collection && (
                  <details className="feedInfo" {...disclosure("insights")}>
                    <summary
                      aria-label={editor ? "Sources & dates" : "Feed details"}
                      title={editor ? "Sources & dates" : "Feed details"}
                    >
                      <Info aria-hidden="true" />
                      <span>{editor ? "Sources & dates" : "Details"}</span>
                      <ChevronDown aria-hidden="true" />
                    </summary>
                    <div className="insights">
                      {!loading &&
                        !waiting &&
                        !pendingSelection?.checking &&
                        page === "Home" &&
                        !editor &&
                        data &&
                        !data.prefs.paused &&
                        !!data.prefs.interests.length &&
                        (() => {
                          const missing = data.prefs.interests.filter(
                            (t) =>
                              !data.items.some((r) =>
                                r.matchedTopics?.includes(t),
                              ),
                          );
                          if (
                            !missing.length ||
                            data.items.every((r) => r.discovery)
                          )
                            return null;
                          return (
                            <div className="topicShortfall" role="status">
                              <span>
                                No matches in this view for{" "}
                                <strong>{missing.join(", ")}</strong>.
                              </span>
                              <button onClick={() => preferences()}>
                                Edit topics
                              </button>
                            </div>
                          );
                        })()}

                      {active && !editor && (
                        <details className="rules" {...disclosure("algorithm")}>
                          <summary>
                            Feed rules <ChevronDown />
                          </summary>

                          {!active.blendWith && active.config.description && (
                            <p className="mobileBlurb">
                              {active.config.description}
                            </p>
                          )}
                          <p>
                            {active.config.format &&
                              active.config.format + " · "}
                            {active.config.sources.length === sources.length
                              ? "All " + sources.length + " sources"
                              : active.config.sources.join(", ")}{" "}
                            · {active.config.topics.join(", ") || "All topics"}{" "}
                            ·{" "}
                            {active.config.strict
                              ? "Exact topics"
                              : "Open discovery"}
                          </p>
                          <p>
                            {signals
                              .map((s, i) => s + " " + active.config.weights[i])
                              .join(" · ")}{" "}
                            · Diversity {active.config.diversity}
                          </p>
                          <p>
                            Required ·{" "}
                            {active.config.required.join(", ") || "None"} ·
                            Excluded ·{" "}
                            {active.config.exclude.join(", ") || "None"} ·{" "}
                            {ages[active.config.windowHours]}
                          </p>
                          {active.mine ? (
                            <>
                              <div className="tools">
                                {data.versions.map((v) => (
                                  <button
                                    key={v.revision}
                                    onClick={() =>
                                      start(active, false, v.config)
                                    }
                                  >
                                    Restore v{v.revision} in editor
                                  </button>
                                ))}
                              </div>
                              <button
                                onClick={() => {
                                  if (
                                    confirm(
                                      "Delete this feed and its versions?",
                                    )
                                  )
                                    act(
                                      { op: "delete", id: active.id },
                                      "Deleted",
                                    );
                                }}
                              >
                                Delete feed
                              </button>
                            </>
                          ) : (
                            <button onClick={() => report(active.id)}>
                              Report feed
                            </button>
                          )}
                        </details>
                      )}

                      {!editor && (page === "Home" || similar || active) && (
                        <details className="memory" {...disclosure("signals")}>
                          <summary>
                            Personalization{" "}
                            <span className="gainValue">
                              {data.prefs.paused
                                ? "Paused"
                                : sort !== "personal"
                                  ? "Ranked only"
                                  : {
                                      light: "Light",
                                      balanced: "Balanced",
                                      strong: "Strong",
                                    }[
                                      pendingGain ??
                                        data.prefs.influence ??
                                        "balanced"
                                    ]}
                            </span>{" "}
                            <ChevronDown />
                          </summary>
                          <p>
                            {data.prefs.paused
                              ? "Personalization paused"
                              : data.history.liked.length +
                                " liked · " +
                                data.history.less?.length +
                                " less · " +
                                data.history.hidden.length +
                                " hidden"}
                          </p>
                          {!data.prefs.paused && (
                            <>
                              <p>
                                {sort !== "personal"
                                  ? "Feedback applies when you sort by Ranked."
                                  : "How much should likes, saves and “Less” affect ranking?"}
                              </p>
                              <div
                                className="gain"
                                role="group"
                                aria-label="Feedback influence"
                              >
                                {(["light", "balanced", "strong"] as const).map(
                                  (influence) => (
                                    <button
                                      key={influence}
                                      disabled={busy}
                                      aria-pressed={
                                        (pendingGain ??
                                          data.prefs.influence ??
                                          "balanced") === influence
                                      }
                                      onClick={() =>
                                        settings(
                                          { influence },
                                          "Personalization saved",
                                        )
                                      }
                                    >
                                      {(pendingGain ??
                                        data.prefs.influence ??
                                        "balanced") === influence && <Check />}
                                      {influence[0].toUpperCase() +
                                        influence.slice(1)}
                                    </button>
                                  ),
                                )}
                              </div>
                              <p className="influenceHint">
                                {
                                  {
                                    light:
                                      "Light gives feedback half its usual weight.",
                                    balanced:
                                      "Balanced uses the standard feedback weight.",
                                    strong:
                                      "Strong gives feedback 1.65× its usual weight.",
                                  }[
                                    pendingGain ??
                                      data.prefs.influence ??
                                      "balanced"
                                  ]
                                }
                              </p>
                              {!!data.signals?.length && (
                                <p>
                                  {data.signals
                                    .map(
                                      (v) =>
                                        (v.strength > 0 ? "More " : "Less ") +
                                        v.topic,
                                    )
                                    .join(" · ")}
                                </p>
                              )}
                            </>
                          )}
                          <button
                            disabled={busy}
                            onClick={() =>
                              settings(
                                { paused: !data.prefs.paused },
                                "Personalization saved",
                              )
                            }
                          >
                            {data.prefs.paused ? "Resume" : "Pause"}{" "}
                            personalization
                          </button>{" "}
                          <button
                            onClick={() => {
                              if (
                                confirm(
                                  "Reset this feed’s feedback? Bookmarks stay saved.",
                                )
                              )
                                act({ op: "reset", scope }, "Reset");
                            }}
                          >
                            Reset this feed
                          </button>
                        </details>
                      )}
                      {!data.samples && !collection && (
                        <div className="stats">
                          <small className="coverage">
                            {(preview?.sources ?? channels)
                              .filter(
                                (s) =>
                                  imported.includes(s) &&
                                  (preview || filter === "All" || filter === s),
                              )
                              .map((s) => {
                                const fetched = data.coverage.find(
                                  (c) => c.source === s,
                                )?.fetched;
                                return (
                                  <span className="sourceImport" key={s}>
                                    <b>{s}</b> ·{" "}
                                    {
                                      shownItems.filter(
                                        (r) => r.post.source === s,
                                      ).length
                                    }{" "}
                                    loaded
                                    {fetched && (
                                      <>
                                        {" "}
                                        · Imported{" "}
                                        <time dateTime={fetched}>
                                          {fetched
                                            .slice(0, 16)
                                            .replace("T", " ")}{" "}
                                          UTC
                                        </time>
                                      </>
                                    )}
                                  </span>
                                );
                              })}
                            Archive marks posts published over 30 days ago.{" "}
                            {data.handle
                              ? "Refresh checks the shared library."
                              : "Sign in to refresh this feed."}
                          </small>
                        </div>
                      )}
                    </div>
                    {!editor && !studio && active?.public && (
                      <div className="learnFeed">
                        <a href="/guides/how-feed-ranking-works">
                          How ranking works
                        </a>
                        <a href="/?view=Explore">Discover more feeds</a>
                      </div>
                    )}
                  </details>
                )}
              </FeedControls>
              {refinements && (
                <ActiveFilters
                  {...refinements}
                  empty={shortFeed && !shownItems.length}
                  samples={data.samples}
                  sort={sort}
                  ranked={() => chooseOrder("personal")}
                />
              )}
              {data.samples && (
                <aside>
                  <Info />
                  Mindcase samples · Offline library
                </aside>
              )}
              {pendingSelection &&
                !incoming &&
                !loading &&
                !(shortFeed && pendingSelection.background) && (
                  <aside role="status">
                    <Info />
                    {pendingSelection.checking ||
                    pendingSelection.background ? (
                      "Checking for fresh posts…"
                    ) : pendingSelection.search ? (
                      <span>
                        {pendingSelection.search.added
                          ? pendingSelection.search.added +
                            " new " +
                            (pendingSelection.search.added === 1
                              ? "item"
                              : "items") +
                            " added to the shared library."
                          : pendingSelection.search.checked.length
                            ? "Checked public sources. No new matches."
                            : "No fresh source check was available. Showing the shared library."}
                        {pendingSelection.search.failed.length > 0 &&
                          (pendingSelection.search.failed.some((s) =>
                            pendingSelection.search?.checked.includes(s),
                          )
                            ? " Some channels didn’t respond."
                            : " Couldn’t check " +
                              pendingSelection.search.failed.join(", ") +
                              ".")}
                      </span>
                    ) : pendingSelection.unavailable ? (
                      "Some sources couldn’t be checked. Your choices are saved."
                    ) : (
                      <>
                        Limited matches on{" "}
                        {pendingSelection.missing.slice(0, 3).join(", ")}
                        {pendingSelection.missing.length > 3
                          ? " and " +
                            (pendingSelection.missing.length - 3) +
                            " more"
                          : ""}
                        . New posts appear here when available.
                      </>
                    )}
                  </aside>
                )}
              {!!incoming && (
                <div className="updateSlot">
                  <button
                    className="freshPill"
                    onClick={(e) => {
                      e.currentTarget.closest(".stream")?.scrollTo(0, 0);
                      window.scrollTo(0, 0);
                      read();
                    }}
                  >
                    ↑ {incoming} {incoming === 1 ? "new match" : "new matches"}
                  </button>
                </div>
              )}
              <div className="entries" aria-busy={waiting || loading}>
                {focusHome && !!shownItems.length && (
                  <h2 className="screenReader">Posts</h2>
                )}
                {(() => {
                  const firstDiscovery =
                    focusTopics && shownItems.find((row) => row.discovery);
                  const render = (r: Ranked) => {
                    const x = r.post;
                    const whyKey = "why:" + x.id;
                    const explain = opened.includes(whyKey);
                    const body = excerpt(x.body);
                    const shortBody =
                      body.length > 360 && !expanded.includes(x.id)
                        ? body.slice(0, 360) + "…"
                        : body;
                    function reaction(
                      kind: "liked" | "hidden" | "saved" | "less",
                      label: string,
                      Icon: typeof Heart,
                    ) {
                      const on = data!.history[kind]?.includes(x.id);
                      const actionLabel =
                        kind === "saved" && on
                          ? "Remove bookmark"
                          : kind === "liked" && on
                            ? collection
                              ? "Remove like from all feeds"
                              : "Unlike post"
                            : label;
                      return (
                        <button
                          aria-label={actionLabel}
                          disabled={busy}
                          title={actionLabel}
                          aria-pressed={on}
                          onClick={(e) => {
                            const menu = e.currentTarget.closest("details");
                            if (menu) menu.open = false;
                            if (kind === "hidden") remember(x.id);
                            return act(
                              { op: "react", kind, scope, id: x.id, on: !on },
                              kind === "hidden" ? "Post hidden" : "",
                            );
                          }}
                        >
                          <Icon fill={on ? "currentColor" : "none"} />
                          {(kind === "less" || kind === "hidden") && label}
                        </button>
                      );
                    }
                    function openedOriginal() {
                      if (!editor && !data!.prefs.paused && !collection)
                        metric("open");
                    }
                    const links = (
                      <>
                        {linkedIds.has(x.id) && (
                          <button
                            className={editor ? "wormhole" : "moreRelated"}
                            {...graphTrigger(ready)}
                            aria-label="Related posts"
                            title="Explore related posts"
                            onClick={(e) => {
                              const menu =
                                e.currentTarget.closest("details.morePost");
                              if (menu instanceof HTMLDetailsElement)
                                menu.open = false;
                              openMap(x.id);
                            }}
                          >
                            <Orbit />{" "}
                            <span>{editor ? "Related" : "Related posts"}</span>
                          </button>
                        )}
                        <button
                          aria-label="Copy post link"
                          title="Copy link"
                          onClick={async (e) => {
                            const menu =
                              e.currentTarget.closest("details.morePost");
                            if (menu instanceof HTMLDetailsElement)
                              menu.open = false;
                            try {
                              await navigator.clipboard.writeText(x.url);
                              say("Post link copied");
                            } catch {
                              window.prompt("Copy post link", x.url);
                            }
                          }}
                        >
                          <Link2 />
                          {!editor && "Copy link"}
                        </button>
                      </>
                    );
                    const thumbnail = !data.samples ? postImage(x) : undefined;
                    return (
                      <section className="post" data-post={x.id} key={x.id}>
                        {r === firstDiscovery && (
                          <div className="discoveryBreak" tabIndex={-1}>
                            <strong>Beyond your topics</strong>
                            <button
                              onClick={() => {
                                showBeyond(undefined);
                                requestAnimationFrame(() =>
                                  document
                                    .querySelector<HTMLButtonElement>(
                                      ".feedBoundary summary, .feedBoundary .browseBeyond",
                                    )
                                    ?.focus(),
                                );
                              }}
                            >
                              Hide other posts
                            </button>
                          </div>
                        )}
                        <div className="by">
                          <Brand s={x.source} />
                          <b dir="auto">{x.community || x.author}</b>
                          {x.community && <small dir="auto">{x.author}</small>}
                          <time
                            dateTime={x.date}
                            title={
                              x.dateBasis === "discovered"
                                ? "Original publication date unavailable"
                                : undefined
                            }
                          >
                            {x.dateBasis === "discovered" && "Found "}
                            {data.day &&
                            Date.parse(x.date) <
                              (data.day - 30) * 86_400_000 ? (
                              <span className="archiveLabel">Archive</span>
                            ) : null}
                            {postDate.format(new Date(x.date))}
                          </time>
                          <a
                            className="sourceDoor"
                            aria-label={"Open on " + x.source}
                            title={"Open on " + x.source}
                            href={x.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <ExternalLink />
                          </a>
                        </div>
                        {!data.samples && x.media && (
                          <PostMedia post={x} onOpen={openedOriginal} />
                        )}
                        <a
                          onClick={openedOriginal}
                          href={x.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {thumbnail && (
                            <img
                              width={480}
                              height={360}
                              className="thumb"
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              alt=""
                              src={thumbnail}
                              onError={(e) => (e.currentTarget.hidden = true)}
                            />
                          )}
                          <h3
                            dir="auto"
                            className={x.title ? "headline" : "bodyCopy"}
                          >
                            {x.title || shortBody}
                          </h3>
                          {x.title && body && (
                            <p dir="auto">
                              {x.source === "Art Institute of Chicago" &&
                                "Art Institute of Chicago · "}
                              {shortBody}
                            </p>
                          )}
                          {(x.media?.kind === "article" ||
                            x.media?.kind === "repository") && (
                            <span className="readOriginal">
                              {mediaAction(x.media.kind, x.source)}{" "}
                              <ExternalLink size={14} />
                            </span>
                          )}
                        </a>
                        {body.length > 360 && (
                          <button
                            className="expand"
                            aria-expanded={expanded.includes(x.id)}
                            onClick={() =>
                              expandPost((prev) =>
                                prev.includes(x.id)
                                  ? prev.filter((key) => key !== x.id)
                                  : [...prev, x.id],
                              )
                            }
                          >
                            {expanded.includes(x.id)
                              ? "Show less"
                              : "Show more"}
                          </button>
                        )}
                        <div className="postActions">
                          {!editor && (
                            <>
                              {reaction("liked", "Like post", Heart)}
                              {reaction("saved", "Bookmark", Bookmark)}
                            </>
                          )}
                          {r.parts && (
                            <button
                              className="explain"
                              aria-label="Why this post?"
                              title="Why this post?"
                              aria-expanded={explain}
                              onClick={() =>
                                openSections((prev) =>
                                  prev.includes(whyKey)
                                    ? prev.filter((key) => key !== whyKey)
                                    : [...prev.slice(-499), whyKey],
                                )
                              }
                            >
                              <Info />
                              <span>Why?</span>
                            </button>
                          )}
                          <span className="pushTools" />
                          {!editor && active?.blendWith && (
                            <BlendAction
                              feed={active}
                              row={r}
                              open={openBlend}
                            />
                          )}
                          {editor && links}
                          {!editor && (
                            <details
                              className="morePost"
                              name="post-actions"
                              onToggle={(e) => {
                                const menu = e.currentTarget;
                                if (!menu.open) return;
                                const panel = menu.querySelector("div");
                                if (!panel) return;
                                const top = menu.getBoundingClientRect().top;
                                menu.toggleAttribute(
                                  "data-below",
                                  top < panel.offsetHeight + 70 &&
                                    window.innerHeight - top > top,
                                );
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") {
                                  e.currentTarget.open = false;
                                  e.currentTarget
                                    .querySelector("summary")
                                    ?.focus();
                                }
                              }}
                              onBlur={(e) => {
                                if (
                                  e.relatedTarget &&
                                  !e.currentTarget.contains(e.relatedTarget)
                                )
                                  e.currentTarget.open = false;
                              }}
                            >
                              <summary
                                title="More actions"
                                aria-label="More post actions"
                              >
                                <Ellipsis />
                              </summary>
                              <div>
                                {links}
                                {!collection &&
                                  reaction(
                                    "less",
                                    "Less like this",
                                    ThumbsDown,
                                  )}
                                {!collection &&
                                  reaction("hidden", "Hide post", EyeOff)}
                                <button
                                  onClick={(e) => {
                                    e.currentTarget.closest("details")!.open =
                                      false;
                                    report(x.id);
                                  }}
                                >
                                  <Flag /> Report
                                </button>
                              </div>
                            </details>
                          )}
                        </div>
                        {r.parts && explain && (
                          <div className="whyRank">
                            <h4>Why this post?</h4>
                            {!editor && active?.blendWith && (
                              <BlendMatch feed={active} row={r} />
                            )}
                            <p>
                              {[
                                ...r.hits,
                                ...r.neighbors,
                                ...r.interests,
                                ...(r.evidence?.length ? [] : r.learned),
                              ]
                                .filter((t, i, a) => a.indexOf(t) === i)
                                .join(" · ") ||
                                (r.discovery
                                  ? "Beyond your topics · From your selected sources"
                                  : r.channelTopic
                                    ? ""
                                    : r.semantic || r.taste
                                      ? "Ranked match"
                                      : "Recent or related discovery")}
                              {r.proximity?.length ? (
                                <span>
                                  {" "}
                                  Nearby words match {r.proximity.join(", ")}.
                                </span>
                              ) : null}
                              {r.linkedTerms?.length > 0 && (
                                <span>
                                  {" "}
                                  Related to {r.linkedTerms.join(", ")}.
                                </span>
                              )}
                              {r.topicSpot && (
                                <span> Shown early for {r.topicSpot}.</span>
                              )}
                              {r.channelTopic && (
                                <span> Channel topic · {r.channelTopic}</span>
                              )}
                              {r.semantic && sort !== "latest" && r.parts[0] > 0
                                ? " · Related to “" + r.semantic.topic + "”"
                                : ""}
                              {r.taste
                                ? " · " +
                                  (r.taste.kind === "less"
                                    ? "Reduced by a similar post you marked Less"
                                    : r.taste.kind === "saved"
                                      ? "Similar to a post you saved"
                                      : "Similar to a post you liked")
                                : ""}
                              {sort === "latest" && !editor
                                ? " · Sorted by publication date"
                                : ""}
                              {r.sourcePenalty > 0 &&
                              (editor || sort !== "latest")
                                ? " · Source repetition −" +
                                  r.sourcePenalty.toFixed(1)
                                : ""}
                              {r.parts[3] > 0 && r.detail
                                ? " · More descriptive text"
                                : ""}
                              {r.parts[3] > 0 && r.spam
                                ? " · Excess links lowered quality"
                                : ""}
                              {r.parts[3] > 0 && r.repetitive
                                ? " · Repeated words or excessive hashtags lowered quality"
                                : ""}
                              {r.promo && r.parts[3] > 0
                                ? " · Promotional wording lowered quality"
                                : ""}
                              {r.reply &&
                              (editor || sort !== "latest") &&
                              r.parts[0] > 0 &&
                              (r.hits.length > 0 ||
                                (!r.neighbors.length && !r.semantic))
                                ? " · Reply downweighted"
                                : ""}
                              {r.tagOnly
                                ? " · Topic matched only in tags"
                                : r.hits.length && !r.prominent
                                  ? " · Topic appears later"
                                  : ""}
                              {r.down &&
                              !r.evidence?.length &&
                              (editor || sort === "personal")
                                ? " · Less like this applied"
                                : ""}
                              {r.evidence?.length
                                ? " · Your feedback " +
                                  r.evidence
                                    .map(
                                      (e) =>
                                        (e.strength > 0
                                          ? "boosted "
                                          : "reduced ") +
                                        (e.topic.startsWith("creator:")
                                          ? "this creator"
                                          : e.topic),
                                    )
                                    .join(", ")
                                : ""}
                              {r.sparseEngagement && r.parts[4] > 0
                                ? " · Engagement neutral (small sample for this source and age)"
                                : ""}
                              {r.author &&
                              !r.evidence?.length &&
                              (editor || sort === "personal")
                                ? " · Creator you liked or saved"
                                : ""}
                            </p>
                            {(x.likes > 0 || x.comments > 0) && (
                              <p className="engagement">
                                {x.likes > 0 && (
                                  <span>
                                    <Heart /> {short(x.likes)}{" "}
                                    {x.likes === 1 ? "like" : "likes"}
                                  </span>
                                )}
                                {x.comments > 0 && (
                                  <span>
                                    <MessageCircle /> {short(x.comments)}{" "}
                                    {x.comments === 1 ? "comment" : "comments"}
                                  </span>
                                )}
                              </p>
                            )}
                            <div className="tools">
                              {!editor && (
                                <button
                                  style={{ width: "auto" }}
                                  onClick={() =>
                                    settings(
                                      {
                                        muted: [
                                          ...new Set([
                                            ...data.prefs.muted,
                                            x.creator,
                                          ]),
                                        ],
                                      },
                                      "Muted in preferences",
                                    )
                                  }
                                >
                                  <VolumeX />
                                  Mute author
                                </button>
                              )}
                              <button
                                style={{ width: "auto" }}
                                onClick={() => report(x.id)}
                              >
                                <Flag />
                                Report
                              </button>
                            </div>
                            {signals.map((s, i) => (
                              <div className="row" key={s}>
                                <span>{s}</span>
                                <meter
                                  aria-label={s + " contribution"}
                                  min={0}
                                  max={Math.max(1, ...r.parts)}
                                  value={r.parts[i]}
                                />
                                <b>+{r.parts[i].toFixed(1)}</b>
                              </div>
                            ))}
                            {r.adjustments &&
                              Object.entries(r.adjustments)
                                .filter(([, v]) => v !== 0)
                                .map(([k, v]) => (
                                  <div className="row" key={k}>
                                    {
                                      {
                                        rule: "Custom rule",
                                        source: "Source preference",
                                        topics: "Topic adjustment",
                                        exploration: "Exploration",
                                      }[k]
                                    }
                                    <b>
                                      {v > 0 ? "+" : ""}
                                      {v.toFixed(1)}
                                    </b>
                                  </div>
                                ))}
                            <div className="row">
                              Diversity adjustment
                              <b>−{r.penalty.toFixed(1)}</b>
                            </div>
                            <div className="row">
                              Rank score
                              <b>{(r.score - r.penalty).toFixed(1)}</b>
                            </div>
                          </div>
                        )}
                      </section>
                    );
                  };
                  const visible = shownItems.slice(0, limit);
                  // Column balancing across the whole list relocates old posts
                  // when a page arrives. Only balance within each batch.
                  if (!masonry) return visible.map(render);
                  return Array.from(
                    { length: Math.ceil(visible.length / pageStep) },
                    (_, i) => (
                      <div key={i} className="readerBatch">
                        {visible
                          .slice(i * pageStep, (i + 1) * pageStep)
                          .map(render)}
                      </div>
                    ),
                  );
                })()}
              </div>
              {refinements && shortFeed && (
                <FeedBoundary
                  key={topicKey}
                  {...refinements}
                  count={matchesInView}
                  edit={() => preferences()}
                  checking={pendingSelection?.background}
                  limitedVideo={
                    !!(
                      data.handle &&
                      !data.topicProviders?.includes("YouTube") &&
                      (filter === "YouTube" ||
                        (data.prefs.platforms?.length === 1 &&
                          data.prefs.platforms[0] === "YouTube"))
                    )
                  }
                  review={
                    !thinHome || !canLookUp
                      ? undefined
                      : !data.handle
                        ? {
                            label: "Sign in to find more posts",
                            action: () => reviewTopics(data.prefs.interests),
                          }
                        : !data.prefs.topicSearch && canRequest
                          ? {
                              label: "Review source search",
                              action: () => preferences(),
                            }
                          : undefined
                  }
                  beyond={
                    folded
                      ? () => {
                          more((current) =>
                            Math.max(current, matchesInView + pageStep),
                          );
                          showBeyond(topicKey);
                          requestAnimationFrame(() =>
                            document
                              .querySelector<HTMLElement>(".discoveryBreak")
                              ?.focus(),
                          );
                        }
                      : undefined
                  }
                  more={
                    !matchesInView &&
                    remote &&
                    pendingSelection?.search?.continuing?.length
                      ? {
                          action: () =>
                            read(
                              page,
                              id,
                              null,
                              sort,
                              false,
                              true,
                              false,
                              undefined,
                              "scroll",
                            ),
                          label: extending
                            ? "Checking…"
                            : pageError
                              ? "Retry source check"
                              : "Check next page",
                        }
                      : undefined
                  }
                />
              )}
              {savedTerm && !!data.items.length && !shownItems.length && (
                <div className="softEmpty">
                  <h3>
                    {likes ? "No matching likes" : "No matching bookmarks"}
                  </h3>
                  <button
                    onClick={() => {
                      searchFor("");
                      pinSource(undefined);
                    }}
                  >
                    Clear search
                  </button>
                </div>
              )}
              {shownItems.length > 0 &&
                !shortFeed &&
                (!editor || limit < shownItems.length) && (
                  <Continue
                    key={viewKey}
                    limit={limit}
                    total={shownItems.length}
                    pending={extending}
                    disabled={busy || loading || waiting}
                    retry={pageError}
                    remote={remote}
                    hasMore={!editor && !collection && data.hasMore}
                    capped={!editor && data.windowFull}
                    next={() => {
                      if (loading || extending || busy || waiting) return;
                      if (limit < shownItems.length) more((v) => v + pageStep);
                      else if ((data.hasMore || remote) && !editor)
                        read(
                          page,
                          id,
                          null,
                          sort,
                          false,
                          true,
                          false,
                          undefined,
                          remote ? "scroll" : true,
                        );
                    }}
                    explore={() => navigate("Explore")}
                  />
                )}
              {loading && !data.items.length && (
                <div className="readingIn" role="status">
                  <span className="screenReader">Loading posts…</span>
                  <div className="postSkeleton" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
              )}
              {!loading && !waiting && !editor && data.languageMiss && (
                <div className="softEmpty">
                  <h2>
                    No posts in {languageName(data.prefs.language ?? "all")}
                  </h2>
                  <button
                    disabled={busy}
                    onClick={() => settings({ language: "all" })}
                  >
                    Show all languages
                  </button>
                </div>
              )}
              {!loading &&
                !waiting &&
                !pendingSelection?.checking &&
                !data.items.length &&
                !focusHome &&
                !data.languageMiss &&
                !error &&
                (!editor && id && !currentChannel.current ? (
                  <div className="softEmpty">
                    <h2>{active ? "No matches yet" : "Feed unavailable"}</h2>
                    <p>
                      {!active
                        ? "This link may be private or out of date."
                        : !channels.length
                          ? "Your selected platforms don’t include an available source for this feed."
                          : "No posts in the shared library match this feed and your filters yet."}
                    </p>
                    {active && feedLookup.label && (
                      <button
                        onClick={() =>
                          feedLookup.run(() => read(page, id, null, sort))
                        }
                      >
                        {feedLookup.label} · {active.config.topics[0]}
                      </button>
                    )}
                    {active && (feedLookup.status || feedLookup.hint) && (
                      <p role="status">
                        {feedLookup.status || feedLookup.hint}
                      </p>
                    )}
                    {feedLookup.entries?.slice(0, 3).map((post) => (
                      <a
                        key={post.id}
                        href={post.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {post.source} · {post.excerpt.slice(0, 100)} ↗
                      </a>
                    ))}
                    <button onClick={() => navigate("Explore")}>
                      Discover feeds with posts <ArrowRight />
                    </button>
                    {active &&
                      (channels.length ? (
                        <button onClick={() => start(active, !active.mine)}>
                          {active.blendWith
                            ? "Edit blend"
                            : active.mine
                              ? "Edit feed rules"
                              : "Remix feed rules"}
                        </button>
                      ) : (
                        <button onClick={() => preferences(true)}>
                          Choose platforms
                        </button>
                      ))}
                    {active && (
                      <button onClick={() => read(page, id, null, sort)}>
                        Check library again
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="softEmpty">
                    {!editor && collection && (
                      <>
                        {likes ? <Heart /> : <Bookmark />}
                        <h2>{likes ? "No likes yet" : "No saved posts yet"}</h2>
                      </>
                    )}
                    <p>
                      {editor
                        ? preview?.topics.length
                          ? "No matching posts for “" +
                            preview.topics.join(", ") +
                            "” in these sources."
                          : "No matches with these filters."
                        : active &&
                            !data.samples &&
                            data.handle &&
                            !data.topicProviders?.includes("YouTube") &&
                            (currentChannel.current === "YouTube" ||
                              (active.config.sources.length === 1 &&
                                active.config.sources[0] === "YouTube" &&
                                active.config.topicSearch &&
                                active.config.topics.length > 0))
                          ? "No matching YouTube videos in this view. Unfeed checks known channels only. Try a broader topic or add another source."
                          : currentChannel.current
                            ? "No matches on " +
                              currentChannel.current +
                              ". Choose All to see other platforms."
                            : similar
                              ? data.prefs.paused
                                ? "Turn on personalization to see similar posts."
                                : "No similar posts yet. Your originals are in Liked posts."
                              : likes
                                ? "Tap the heart on a post to find it here."
                                : page === "Saved"
                                  ? "Bookmark a post to read it here."
                                  : "No matching posts in the library. Try broader topics or more sources."}
                    </p>
                    {editor && preview && previewTerm && (
                      <div className="previewLookup">
                        {previewLookup.label &&
                          (!canRequest || preview.topicSearch) && (
                            <button
                              type="button"
                              disabled={previewLookup.pending || busy}
                              onClick={() =>
                                previewLookup.run(() =>
                                  read("Feed", "", preview),
                                )
                              }
                            >
                              {previewLookup.label}
                            </button>
                          )}
                        {(previewLookup.status ||
                          (canRequest &&
                            preview.topicSearch &&
                            previewLookup.hint)) && (
                          <small role="status">
                            {previewLookup.status || previewLookup.hint}
                          </small>
                        )}
                      </div>
                    )}
                    {remote && pendingSelection?.search?.continuing?.length ? (
                      <button
                        disabled={busy || extending}
                        onClick={() =>
                          read(
                            page,
                            id,
                            null,
                            sort,
                            false,
                            true,
                            false,
                            undefined,
                            "scroll",
                          )
                        }
                      >
                        {extending
                          ? "Checking…"
                          : pageError
                            ? "Retry source check"
                            : "Check next page"}
                      </button>
                    ) : null}
                    {!editor && currentChannel.current ? (
                      <button onClick={() => chooseChannel("All")}>
                        Show all sources <ArrowRight />
                      </button>
                    ) : (
                      !editor && (
                        <button
                          onClick={() =>
                            collection || similar
                              ? navigate("Home")
                              : preferences()
                          }
                        >
                          {" "}
                          {collection || similar
                            ? "Find posts"
                            : "Tune feed"}{" "}
                          <ArrowRight />
                        </button>
                      )
                    )}
                  </div>
                ))}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
