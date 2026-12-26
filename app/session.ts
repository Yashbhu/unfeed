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
  document.documentElement.dataset.checking = "session";
  document
    .querySelectorAll("dialog[open]")
    .forEach((node) => (node as HTMLDialogElement).close());
  location.replace("/");
}
// Prevent stale views and in-flight actions from crossing an identity change.
export function useViewerGuard(tag?: string) {
  useLayoutEffect(() => {
    if (!tag) return;
    current = tag;
    let active = true;
    let pending: AbortController | undefined;
    const cancel = () => {
      pending?.abort();
      pending = undefined;
    };
    const root = document.documentElement;
    const shield = () => {
      root.dataset.checking = "session";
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
      if (pending) return;
      const request = new AbortController();
      pending = request;
      try {
        const res = await boundedRequest(
          "/api/session",
          {
            cache: "no-store",
            signal: request.signal,
          },
          8000,
        );
        if (!res.ok) throw Error();
        const { viewer } = res.data;
        if (!active || pending !== request) return;
        if (viewer !== tag) {
          sessionChanged();
          return;
        }
        delete root.dataset.checking;
      } catch {
        if (active && pending === request && root.dataset.checking)
          root.dataset.checking = "offline";
      } finally {
        if (pending === request) pending = undefined;
      }
    };
    const visibility = () => (document.hidden ? hide() : void check());
    const show = (event: PageTransitionEvent) => {
      if (event.persisted) {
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
      if (root.dataset.checking) void check();
    };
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
    return () => {
      active = false;
      cancel();
      clearInterval(timer);
      current = "";
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", retry);
    };
  }, [tag]);
}
