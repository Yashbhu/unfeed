import { useEffect, useRef, useState } from "react";
import { api } from "./client-api";
import type { Entry } from "../lib/discovery";
import type { Source } from "../lib/platforms";
import { safeKeyword } from "../lib/topics";
import type { findPosts } from "../lib/find-posts";

export type PostLookup = {
  review: (term: string) => void;
  signed: boolean;
  enabled?: boolean;
  providers: Source[];
  channelsOnly: boolean;
};

type Result = Awaited<ReturnType<typeof findPosts>>;
function feedback(result: Result) {
  const count = result.entries.length;
  if (count)
    return `Found ${count} matching ${count === 1 ? "post" : "posts"}.`;
  switch (result.state) {
    case "disabled":
      return "Source searches are turned off in your preferences.";
    case "unsupported":
      return "Only library search is available for these sources.";
    case "incomplete":
      return result.checked?.length
        ? "No matches from responding sources. Some sources were unavailable."
        : "Sources didn’t respond. Try again later.";
    case "empty":
      return (
        "No matching recent posts from " + result.checked?.join(", ") + "."
      );
    default:
      return "No new checks available. Check your muted words or try again later.";
  }
}

// Only an explicit action can start a check. Effects only cancel stale work.
export function usePostLookup(
  term: string,
  options?: PostLookup,
  filter?: Source[],
  keyboard = false,
) {
  const sources =
    options?.providers.filter((s) => !filter || filter.includes(s)) ?? [];
  const key = JSON.stringify([
    term,
    filter,
    sources,
    options?.signed,
    options?.enabled,
  ]);
  const request = useRef<AbortController | null>(null);
  const [response, set] = useState<{
    key: string;
    pending?: boolean;
    message: string;
    entries?: Entry[];
  }>();
  useEffect(() => {
    set(undefined);
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [key]);
  const current = response?.key === key ? response : undefined;
  const valid = !!options && term.length <= 50 && !!safeKeyword(term);
  const direct =
    valid && options.signed && options.enabled !== false && !!sources.length;

  async function run(onHit?: () => void) {
    if (!valid || request.current) return;
    if (!direct) return options.review(term);
    const controller = new AbortController();
    request.current = controller;
    set({ key, pending: true, message: "Checking connected sources…" });
    try {
      const result: Result = await api(
        { op: "findPosts", term, sources, once: true },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      set({ key, message: feedback(result), entries: result.entries });
      if (result.entries.length) onHit?.();
    } catch (error) {
      if (!controller.signal.aborted)
        set({
          key,
          message:
            error instanceof Error
              ? error.message
              : "Couldn’t check sources. Try again.",
        });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  const enter = keyboard && direct && options.enabled === true && !current;
  const label =
    !valid || current?.pending || current?.entries
      ? undefined
      : !options.signed
        ? "Sign in to find more posts"
        : !sources.length
          ? undefined
          : !direct
            ? "Review search settings"
            : "Search sources once";
  const hint =
    !valid || current
      ? ""
      : !options.signed
        ? "No matching posts in the library. Sign in to check connected sources."
        : !sources.length
          ? "Library only. No connected search for this selection."
          : !direct
            ? "Source searches are off."
            : (enter
                ? "If the library is empty, Enter sends this search to "
                : "Sends this search once to ") +
              sources
                .map((s) =>
                  s === "YouTube" && options.channelsOnly
                    ? "YouTube channel feeds"
                    : s,
                )
                .join(", ") +
              ".";
  // Keep the existing review flow for a thin but nonempty library. One-time
  // direct checks only fill a complete miss.
  const review = valid &&
    !filter &&
    !current && {
      label: options.signed
        ? "Review topics & sources"
        : "Sign in to find more posts",
      open: () => options.review(term),
    };
  return {
    review,
    run,
    label,
    hint,
    enter,
    pending: !!current?.pending,
    status: current?.message,
    entries: current?.entries,
  };
}
