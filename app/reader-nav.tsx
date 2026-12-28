import { DarkMode } from "./dark-mode";
import { NavbarPins } from "./decals";
import type { Theme } from "../lib/model";
import { SignOut } from "./sign-out";
import { PeekingPlanet } from "./planets";
import { Portrait } from "./portrait";
import type { Card } from "../lib/profile";
import { useEffect, useRef } from "react";
import { prepareGraph } from "./graph-loader";
import {
  MessageSquarePlus,
  ArrowLeft,
  Bookmark,
  Compass,
  House,
  Layers,
  Menu,
  Network,
  Palette,
  Plus,
  ChartNoAxesColumn,
  SlidersHorizontal,
  UserRound,
  Users,
  Blend,
  X,
  ArrowUpRight,
  Heart,
} from "lucide-react";

// On a cold visit the server has already sent posts, but the event handlers
// may still be loading. Only advertise an active control once it can open.
export function graphTrigger(ready: boolean) {
  return {
    disabled: !ready,
    onPointerEnter: prepareGraph,
    onFocus: prepareGraph,
    onPointerDown: prepareGraph,
  };
}

const destinations = [
  ["Home", "Home", House],
  ["Explore", "Discover", Compass],
  ["Create", "Create", Plus],
  ["Saved", "Saved", Bookmark],
  ["My feeds", "Library", Layers],
] as const;
export function ReaderNav({
  pins,
  friends,
  openFriends,
  page,
  canBack,
  origin,
  editing,
  ready,
  interactive = true,
  handle,
  card,
  go,
  create,
  preferences,
  focus,
  advanced,
  graph,
}: {
  pins?: Theme["decals"];
  friends: React.ReactNode;
  openFriends?: () => void;
  page: string;
  canBack: boolean;
  origin?: string;
  editing: boolean;
  ready: boolean;
  interactive?: boolean;
  card?: Card | null;
  handle?: string | null;
  go: (page: string) => void;
  create: () => void;
  advanced?: () => void;
  preferences: () => void;
  focus?: React.ReactNode;
  graph: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const preloadGraph =
    !editing && ["Home", "Feed", "Saved", "Liked", "Similar"].includes(page);
  useEffect(() => {
    if (!interactive || !ready || !preloadGraph) return;
    const net = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    if (net?.saveData || net?.effectiveType?.includes("2g")) return;
    const warm = () => {
      if (!document.hidden) prepareGraph();
    };
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(warm);
      return () => cancelIdleCallback(id);
    }
    const timer = setTimeout(warm, 800);
    return () => clearTimeout(timer);
  }, [interactive, ready, preloadGraph]);
  // Signed-in readers are redirected from / to their feed. The wordmark
  // always opens the landing page, including in a new tab.
  const landing = ready && !handle ? "/" : "/?view=Discover";
  const selected = editing
    ? "Create"
    : page === "Feed" &&
        origin &&
        ["My feeds", "Explore", "Saved"].includes(origin)
      ? origin
      : page === "Liked"
        ? "Saved"
        : page === "Similar" || page === "Feed"
          ? "Home"
          : page;
  const detail =
    ["Feed", "People", "Profile", "Studio", "Liked", "Similar"].includes(
      page,
    ) && !editing;
  const back = () => (canBack ? history.back() : go("Home"));
  const visit = (name: string) => () => go(name);
  const rows = [
    ["Tune feed", SlidersHorizontal, preferences],
    ["Your algorithm", ChartNoAxesColumn, advanced ?? preferences],
    ["Studio", Palette, visit("Studio")],
    [
      editing || page === "Saved" || page === "Liked"
        ? "Post connections"
        : "Your graph",
      Network,
      graph,
    ],
    ["Liked posts", Heart, visit("Liked")],
    ["Curators", Users, visit("People")],
  ] as const;
  return (
    <>
      {detail && (
        <button
          className="readerBack"
          aria-label={canBack ? "Back" : "Back to home"}
          onClick={back}
        >
          <ArrowLeft />
        </button>
      )}
      <a href={landing} className="word">
        unfeed.
      </a>
      <NavbarPins items={pins} />
      {focus}
      <nav aria-label="Main">
        {destinations.map(([route, label, Icon]) => (
          <button
            key={route}
            className={
              route + " tabItem" + (selected === route ? " current" : "")
            }
            aria-current={selected === route ? "page" : undefined}
            disabled={route === "Create" && (!ready || editing)}
            aria-label={route === "Create" ? "Create feed" : label}
            onClick={route === "Create" ? create : visit(route)}
          >
            <Icon aria-hidden />
            {label}
          </button>
        ))}
      </nav>
      <button
        className="primary make"
        aria-label="Create feed"
        title="Make a feed"
        disabled={!ready || editing}
        onClick={create}
      >
        <Plus aria-hidden />
        <span>New feed</span>
      </button>
      <button
        className="navGraph"
        {...graphTrigger(ready && interactive)}
        aria-label="Open graph"
        title={
          editing || page === "Saved" || page === "Liked"
            ? "Explore post connections"
            : "Explore your graph"
        }
        aria-haspopup="dialog"
        onClick={graph}
      >
        <PeekingPlanet />
        <span>Graph</span>
      </button>
      <button
        className="navStudio"
        aria-label="Studio"
        title="Studio"
        aria-current={!editing && page === "Studio" ? "page" : undefined}
        onClick={visit("Studio")}
      >
        <Palette aria-hidden />
      </button>
      {handle && friends}
      {!handle && ready && (
        <button className="signin" onClick={visit("Login")}>
          Sign in
        </button>
      )}
      <button
        className="openMenu"
        disabled={!ready || !interactive}
        title="Menu"
        aria-label="Menu"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        {handle ? <Portrait card={card} handle={handle} /> : <Menu />}
      </button>
      <dialog
        ref={dialog}
        className="appMenu"
        aria-label="Menu"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div>
          <div className="menuTitle">
            Menu
            <button
              aria-label="Close menu"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          <div className="menuDestinations">
            {destinations
              .filter(([route]) => route === "Saved" || route === "My feeds")
              .map(([route, label, Icon]) => (
                <button
                  key={route}
                  onClick={() => {
                    dialog.current?.close();
                    go(route);
                  }}
                >
                  <Icon />
                  {route === "My feeds" ? "My feeds" : label}
                </button>
              ))}
          </div>
          {!handle && focus && (
            <button
              className="focusSignIn"
              onClick={() => {
                dialog.current?.close();
                go("Login");
              }}
            >
              <UserRound />
              Sign in
            </button>
          )}
          <button
            onClick={() => {
              dialog.current?.close();
              go("Profile");
            }}
          >
            <UserRound />
            {handle ? "Profile · @" + handle : "Guest profile"}
          </button>
          {openFriends && (handle || !focus) && (
            <button
              onClick={() => {
                dialog.current?.close();
                openFriends();
              }}
            >
              <Users /> {handle ? "Friends & chats" : "Sign in to find friends"}
            </button>
          )}
          <DarkMode />
          {rows.map(([label, Icon, action]) => (
            <button
              key={label}
              className={Icon === Palette ? "menuStudio" : undefined}
              disabled={Icon === Network && !(ready && interactive)}
              onClick={() => {
                dialog.current?.close();
                action();
              }}
            >
              <Icon />
              {label}
            </button>
          ))}
          <a className="menuFeedback" href="/twins">
            <Blend /> Scrollmates
          </a>
          <a
            className="menuFeedback"
            href="/feedback"
            target="_blank"
            rel="noopener"
            onClick={() => dialog.current?.close()}
          >
            <MessageSquarePlus /> Send feedback <ArrowUpRight aria-hidden />
          </a>
          {handle && <SignOut />}
          <div className="menuFoot">
            <a href={landing} onClick={() => dialog.current?.close()}>
              About Unfeed <ArrowUpRight />
            </a>
            <a href="/privacy">Privacy</a>
          </div>
        </div>
      </dialog>
    </>
  );
}
