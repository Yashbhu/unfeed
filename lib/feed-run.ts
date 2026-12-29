import type { Pref } from "./model";
import { sources } from "./platforms";

type Badge = { start(): void; finish(): void };
declare global {
  interface Window {
    mindcase?: Badge;
  }
}

export type BuildOutcome = "build_empty" | "build_matches";

// A single trip through the builder can issue many debounced previews.
export class FeedRun {
  private active?: Badge;
  private complete = false;

  private waiting = false;
  private delivered = false;
  private outcome?: "pending" | BuildOutcome;

  constructor(private readonly observe?: (event: BuildOutcome) => void) {}

  begin(badge: Badge | undefined) {
    this.outcome ??= "pending";
    if (this.waiting || this.active || this.complete) return;
    // A fast reader can submit before the deferred script loads. Keep
    // only this explicit run in memory, never a pageview or a retry.
    if (!badge) {
      const script =
        typeof document !== "undefined" &&
        document.getElementById("mindcase-badge");
      if (!script) return;
      this.waiting = true;
      const stop = () => {
        this.waiting = false;
        clearTimeout(timer);
        script.removeEventListener("load", ready);
        script.removeEventListener("error", stop);
      };
      const ready = () => {
        stop();
        if (!window.mindcase) return;
        this.begin(window.mindcase);
        if (this.delivered) this.finish();
      };
      const timer = setTimeout(stop, 15000);
      script.addEventListener("load", ready);
      script.addEventListener("error", stop);
      return;
    }
    try {
      badge.start();
      this.active = badge;
    } catch {
      // A blocked badge must never block the reader.
    }
  }

  // A preview must show posts. A saved algorithm is itself a usable result
  // once the reader has loaded the submitted rules from the server.
  result(
    samples: boolean,
    posts: number,
    kind: "preview" | "saved" = "preview",
  ) {
    if (
      !this.outcome ||
      this.complete ||
      samples ||
      !Number.isInteger(posts) ||
      posts < 0
    )
      return;
    // A settled empty build is usage even if the badge is blocked. A retry
    // can still deliver posts. Neither outcome needs a per-keystroke event.
    if (
      this.outcome === "pending" ||
      (this.outcome === "build_empty" && posts > 0)
    ) {
      this.outcome = posts ? "build_matches" : "build_empty";
      this.observe?.(this.outcome);
    }
    if (posts || kind === "saved") this.finish();
  }

  private finish() {
    this.delivered = true;
    if (!this.active || this.complete) return;
    this.complete = true;
    try {
      this.active.finish();
    } catch {
      // Never retry a possibly delivered event.
    }
  }
}

export function differentSelection(
  next: readonly string[],
  prior: readonly string[],
) {
  const normalize = (values: readonly string[]) =>
    JSON.stringify(
      [...new Set(values.map((s) => s.trim().toLowerCase()))].sort(),
    );
  return normalize(next) !== normalize(prior);
}

type Selection = Pick<Pref, "interests" | "platforms" | "paused">;

// Both onboarding and Tune submit partial updates. Omitted sources retain
// the reader's selection. Saving unrelated settings isn't feed generation.
export function generatesFeed(previous: Selection, patch: Partial<Selection>) {
  if (!patch.interests?.length || (patch.paused ?? previous.paused))
    return false;
  return (
    differentSelection(patch.interests, previous.interests) ||
    (patch.platforms !== undefined &&
      differentSelection(patch.platforms, previous.platforms ?? sources))
  );
}
