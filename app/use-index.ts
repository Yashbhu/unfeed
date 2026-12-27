import { useState, useEffect, useMemo } from "react";
import { api } from "./client-api";
import type { Entry } from "../lib/discovery";
import type { Source } from "../lib/platforms";

export function useIndex(
  local: Entry[],
  search: string,
  samples: boolean,
  source?: Source,
) {
  const text = search.trim();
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
    if (!current?.entries.length) return local;
    const ids = new Set(current.entries.map((p) => p.id));
    return [...current.entries, ...local.filter((p) => !ids.has(p.id))];
  }, [local, current]);
  const pending = !!key && !current;
  const status = pending
    ? "Searching all indexed posts…"
    : current?.failed
      ? "Showing recent posts. Full search is unavailable."
      : "";
  return { entries, pending, status };
}
