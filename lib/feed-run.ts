type Badge = { start(): void; finish(): void };
declare global {
  interface Window {
    mindcase?: Badge;
  }
}

// A single trip through the builder can issue many debounced previews.
export class FeedRun {
  private active?: Badge;
  private complete = false;

  private waiting = false;
  private deliveredPosts = 0;

  begin(badge: Badge | undefined) {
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
        if (this.deliveredPosts) this.result(false, this.deliveredPosts);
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

  result(samples: boolean, posts: number) {
    if (this.complete || samples || !(posts > 0)) return;
    if (this.waiting) this.deliveredPosts = posts;
    if (!this.active) return;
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
