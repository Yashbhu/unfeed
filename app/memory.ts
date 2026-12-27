import { useLayoutEffect } from "react";
import { z } from "zod";
import { schema, theme } from "../lib/model";
export const reader = z.object({
  opened: z.array(z.string()).max(500).default([]),
  sort: z.enum(["personal", "latest", "relevance"]).default("personal"),
  grid: z.boolean().optional(),
  styleRevision: z.uuid().optional(),
  limit: z.number().int().min(20).max(1000).default(20),
  expanded: z.array(z.string()).max(500).default([]),
  filter: z.string().default("All"),
  search: z.string().default(""),
});
export const studioDraft = z.object({
  styleRevision: z.uuid().optional(),
  theme: theme.optional(),
  advanced: z.boolean(),
});
export function layoutOverride(
  view: z.output<typeof reader>,
  prefs?: { styleRevision?: string },
) {
  return view.styleRevision === prefs?.styleRevision ? view.grid : undefined;
}
export const builder = z.object({
  initial: schema,
  advanced: z.boolean().optional(),
  fork: z.string().optional(),
  original: z.string().optional(),
  revision: z.number().optional(),
});
export function draftKey(user: string, original?: string, fork?: string) {
  return (
    "builder." +
    user +
    (original ? ".edit." + original : fork ? ".remix." + fork : "")
  );
}
export function loadView<T extends z.ZodType>(
  key: string,
  validator: T,
): z.output<T> | undefined {
  try {
    const value = validator.safeParse(
      JSON.parse(sessionStorage.getItem("unfeed.v2." + key) ?? "null"),
    );
    return value.success ? value.data : undefined;
  } catch {
    return undefined;
  }
}
export function storeView(key: string, value: unknown) {
  try {
    if (value === undefined) sessionStorage.removeItem("unfeed.v2." + key);
    else sessionStorage.setItem("unfeed.v2." + key, JSON.stringify(value));
  } catch {}
}

// Only an explicit "find more" action crosses sign-in. Never put terms in
// a URL, analytics, or an API request before the reader reviews the draft.
const lookup = z.object({
  topics: z.array(z.string().min(1).max(50)).min(1).max(8),
  expires: z.number(),
});
export function stageLookup(topics?: string[]) {
  storeView(
    "lookup",
    topics ? { topics, expires: Date.now() + 10 * 60_000 } : undefined,
  );
}
export function readLookup() {
  const next = loadView("lookup", lookup);
  if (next && next.expires > Date.now()) return next.topics;
  if (next) stageLookup();
}

const positions = z
  .object({
    offsets: z.record(z.string(), z.number().nonnegative()),
    anchor: z.object({ post: z.string(), offset: z.number() }).optional(),
  })
  .or(
    z
      .record(z.string(), z.number().nonnegative())
      .transform((offsets) => ({ offsets, anchor: undefined })),
  );
function viewport(stream: HTMLElement) {
  const local = ["auto", "scroll"].includes(getComputedStyle(stream).overflowY);
  const bar = document.querySelector(".bar")?.getBoundingClientRect();
  return {
    scroller: local ? stream : window,
    top: local
      ? stream.getBoundingClientRect().top
      : Math.max(0, bar?.bottom ?? 0),
    y: local ? stream.scrollTop : window.scrollY,
  };
}
// Use the leftmost visible story in masonry too. No list scan while scrolling.
function visiblePost(stream?: HTMLElement) {
  if (!stream) return;
  const { top, y } = viewport(stream);
  if (y < 90) return;
  const box = stream.querySelector(".entries")?.getBoundingClientRect();
  if (!box || box.top > top + 8) return;
  const node = document
    .elementFromPoint(box.left + box.width * 0.18, top + 8)
    ?.closest<HTMLElement>("[data-post]");
  if (!node?.dataset.post || !stream.contains(node)) return;
  return {
    post: node.dataset.post,
    offset: node.getBoundingClientRect().top - top,
  };
}

export function usePositions(route: string, ready: boolean) {
  useLayoutEffect(() => {
    if (!ready) return;
    const key = "offset." + route;
    const nodes: Record<string, HTMLElement> = {};
    for (const selector of [
      ".stream",
      ".space",
      ".libraryRail",
      ".feedBlock",
      ".railPanel",
      ".editor",
    ]) {
      const el = document.querySelector<HTMLElement>(selector);
      if (el) nodes[selector] = el;
    }
    const { offsets: saved, anchor } = loadView(key, positions) ?? {
      offsets: {} as Record<string, number>,
    };
    const stream = nodes[".stream"];
    // An explicit landing page fragment takes priority over a previous visit.
    const section = ["#top", "#tune", "#topics", "#explore"].includes(
      location.hash,
    )
      ? document.getElementById(location.hash.slice(1))
      : null;
    const restore = () => {
      if (section) {
        section.scrollIntoView({ behavior: "instant", block: "start" });
        return;
      }
      window.scrollTo({ top: saved.window ?? 0, behavior: "instant" });
      for (const [name, el] of Object.entries(nodes))
        el.scrollTo({ top: saved[name] ?? 0, behavior: "instant" });
      if (stream && anchor) {
        const story = stream.querySelector<HTMLElement>(
          '[data-post="' + CSS.escape(anchor.post) + '"]',
        );
        if (!story) return;
        const { scroller, top } = viewport(stream);
        const box = story.getBoundingClientRect();
        const delta = box.top - top - Math.max(-box.height + 20, anchor.offset);
        if (Math.abs(delta) > 1)
          scroller.scrollBy({ top: delta, behavior: "instant" });
      }
    };
    restore();
    // A late display font can change wrapping. Never jump back after user input.
    const stop = new AbortController();
    const frame = requestAnimationFrame(() => {
      if (!stop.signal.aborted) restore();
    });
    for (const type of ["pointerdown", "touchstart", "wheel", "keydown"])
      window.addEventListener(type, () => stop.abort(), {
        once: true,
        passive: true,
        signal: stop.signal,
      });
    if (anchor || section)
      void document.fonts.ready.then(() => {
        if (!stop.signal.aborted) restore();
      });
    const persist = () => {
      const snapshot: Record<string, number> = { window: Math.max(0, scrollY) };
      for (const [name, el] of Object.entries(nodes))
        snapshot[name] = Math.max(0, el.scrollTop);
      storeView(key, { offsets: snapshot, anchor: visiblePost(stream) });
    };
    let pending = 0;
    const onScroll = (event: Event) => {
      if (
        event.target !== document &&
        !Object.values(nodes).includes(event.target as HTMLElement)
      )
        return;
      if (!pending)
        pending = requestAnimationFrame(() => {
          pending = 0;
          persist();
        });
    };
    window.addEventListener("pagehide", persist);
    document.addEventListener("scroll", onScroll, true);
    return () => {
      if (
        pending &&
        (!stream || (stream.isConnected && stream.querySelector("[data-post]")))
      )
        persist();
      stop.abort();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(pending);
      window.removeEventListener("pagehide", persist);
      document.removeEventListener("scroll", onScroll, true);
    };
  }, [route, ready]);
}
