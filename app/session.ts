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
    let active = true,
      seq = 0;
    const root = document.documentElement;
    const shield = () => {
      root.dataset.checking = "session";
    };
    const hide = () => {
      seq++;
      shield();
    };
    const check = async () => {
      const n = ++seq;
      if (document.hidden) {
        shield();
        return;
      }
      try {
        const res = await fetch("/api/session", {
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw Error();
        const { viewer } = await res.json();
        if (!active || seq !== n) return;
        if (viewer !== tag) {
          sessionChanged();
          return;
        }
        delete root.dataset.checking;
      } catch {
        if (active && seq === n && root.dataset.checking)
          root.dataset.checking = "offline";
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
        shield();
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
