import { resetAppearance } from "../lib/appearance";
import { boundedRequest } from "./bounded-request";
import { useLayoutEffect } from "react";
let current = "";
const key = "unfeed.session.changed";
export function viewerHeaders(): Record<string, string> {
  return current ? { "X-Unfeed-Viewer": current } : {};
}
export function announceSession() {
  try {
    localStorage.setItem(key, crypto.randomUUID());
  } catch {}
}
export function sessionChanged() {
  resetAppearance();
  document.documentElement.dataset.checking = "session";
  document
    .querySelectorAll("dialog[open]")
    .forEach((node) => (node as HTMLDialogElement).close());
  location.replace("/");
}
// Prevent stale views and in-flight actions from crossing an identity change.
export function useViewerGuard(tag?: string) {
  useLayoutEffect(() => (tag ? watchViewer(tag) : undefined), [tag]);
}

export function watchViewer(tag: string) {
  current = tag;
  let active = true;
  let pending: AbortController | undefined;
  const cover = document.querySelector<HTMLDialogElement>("#viewerCheck")!;
  const manual = cover.querySelector("button")!;
  const preventDismiss = (event: Event) => event.preventDefault();
  let attempt = 0;
  let wake: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => {
    clearTimeout(wake);
    pending?.abort();
    pending = undefined;
  };
  const root = document.documentElement;
  const shield = () => {
    root.dataset.checking = "session";
    if (!cover.open) cover.showModal();
  };
  const hide = () => {
    cancel();
    shield();
  };
  const check = async () => {
    if (document.hidden) {
      hide();
      return;
    }
    // Focus and visibilitychange can arrive together on one tab switch.
    // Share that check, but never reuse one across a session change.
    if (pending || !active) return;
    clearTimeout(wake);
    const request = new AbortController();
    pending = request;
    try {
      const res = await boundedRequest(
        "/api/session",
        {
          cache: "no-store",
          signal: request.signal,
        },
        5000,
      );
      if (!res.ok) throw Error();
      const { viewer } = res.data;
      if (!active || pending !== request) return;
      if (typeof viewer !== "string" && viewer !== null) throw Error();
      if (viewer !== tag) {
        sessionChanged();
        return;
      }
      attempt = 0;
      delete root.dataset.checking;
      if (cover.open) cover.close();
    } catch {
      if (active && pending === request && root.dataset.checking) {
        root.dataset.checking = "offline";
        // Never leave a restored tab waiting for another focus or online event.
        const delay = Math.min(30000, 1000 * 2 ** Math.min(attempt++, 5));
        wake = setTimeout(check, delay);
      }
    } finally {
      if (pending === request) pending = undefined;
    }
  };
  const visibility = () => (document.hidden ? hide() : void check());
  const show = (event: PageTransitionEvent) => {
    if (event.persisted || root.dataset.checking) {
      shield();
      void check();
    }
  };
  const storage = (e: StorageEvent) => {
    if (e.key === key) {
      hide();
      void check();
    }
  };
  const retry = () => {
    if (root.dataset.checking && !pending) {
      shield();
      void check();
    }
  };
  cover.addEventListener("cancel", preventDismiss);
  manual.addEventListener("click", retry);
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("storage", storage);
  window.addEventListener("pagehide", hide);
  window.addEventListener("pageshow", show);
  window.addEventListener("focus", check);
  window.addEventListener("online", retry);
  // Also covers OAuth completion in another tab, outside this JS context.
  const timer = setInterval(() => {
    if (!document.hidden) void check();
  }, 120000);
  if (document.hidden) hide();
  else if (root.dataset.checking) retry();
  return () => {
    active = false;
    cancel();
    clearInterval(timer);
    current = "";
    cover.removeEventListener("cancel", preventDismiss);
    manual.removeEventListener("click", retry);
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("pagehide", hide);
    window.removeEventListener("pageshow", show);
    window.removeEventListener("storage", storage);
    window.removeEventListener("focus", check);
    window.removeEventListener("online", retry);
  };
}
