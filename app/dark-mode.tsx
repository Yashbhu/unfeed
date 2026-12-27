"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { isDark, toggleDark } from "../lib/appearance";

function subscribe(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, {
    attributeFilter: ["data-mode"],
  });
  return () => observer.disconnect();
}

export function DarkMode({ compact = false }: { compact?: boolean }) {
  const dark = useSyncExternalStore<boolean | null>(
    subscribe,
    isDark,
    () => null,
  );
  return (
    <button
      type="button"
      className={compact ? "modeIcon" : "modeSwitch"}
      role="switch"
      aria-label="Dark mode"
      aria-checked={dark ?? false}
      disabled={dark === null}
      title={dark ? "Switch to light mode" : "Switch to pitch black"}
      onClick={toggleDark}
    >
      <Moon aria-hidden />
      {compact && <Sun aria-hidden />}
      {!compact && (
        <>
          Dark mode
          <span className="modeTrack" aria-hidden />
        </>
      )}
    </button>
  );
}
