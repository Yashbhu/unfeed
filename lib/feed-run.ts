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

  begin(badge: Badge | undefined) {
    if (!badge || this.active || this.complete) return;
    try {
      badge.start();
      this.active = badge;
    } catch {
      // A blocked badge must never block the reader.
    }
  }

  result(samples: boolean, posts: number) {
    if (!this.active || this.complete || samples || !(posts > 0)) return;
    this.complete = true;
    try {
      this.active.finish();
    } catch {
      // Never retry a possibly delivered event.
    }
  }
}
