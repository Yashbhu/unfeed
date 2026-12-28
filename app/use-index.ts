import { useState, useEffect, useMemo } from "react";
import { usePostLookup, type PostLookup } from "./use-post-lookup";
import { api } from "./client-api";
import type { Entry } from "../lib/discovery";
import type { Source } from "../lib/platforms";

export function useIndex(
  local: Entry[],
  search: string,
  samples: boolean,
  lookup?: PostLookup,
  source?: Source,
  allowEnterLookup = true,
) {
  const text = search.trim();
  const check = usePostLookup(
    text,
    samples ? undefined : lookup,
    source ? [source] : undefined,
    allowEnterLookup,
  );
  const key =
    !samples && text.length >= 2 && text.length <= 80
      ? JSON.stringify([text, source])
      : "";
  const [response, set] = useState<{
    key: string;
    entries: Entry[];
    failed?: boolean;
  }>();
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void api(
        { op: "indexSearch", term: text, source },
        controller.signal,
      ).then(
        (result) => {
          if (!controller.signal.aborted) set({ key, entries: result.entries });
        },
        () => {
          if (!controller.signal.aborted)
            set({ key, entries: [], failed: true });
        },
      );
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, text, source]);
  const current = key && response?.key === key ? response : undefined;
  const entries = useMemo(() => {
    const byId = new Map<string, Entry>();
    for (const post of [
      ...(check.entries ?? []),
      ...(current?.entries ?? []),
      ...local,
    ]) {
      if (!byId.has(post.id)) byId.set(post.id, post);
    }
    return Array.from(byId.values());
  }, [local, current, check.entries]);
  const pending = !!key && !current;
  const status = pending
    ? "Searching posts…"
    : current?.failed
      ? "Showing recent posts. Full search is unavailable."
      : "";
  return {
    entries,
    pending: pending || check.pending,
    status: check.status || status,
    check,
  };
}
