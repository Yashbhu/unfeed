import { useEffect, useRef, useLayoutEffect } from "react";
import { ArrowUp, ArrowRight } from "lucide-react";

export function Continue({
  next,
  limit,
  total,
  explore,
  hasMore = false,
  disabled = false,
  pending = false,
  retry = false,
  capped = false,
}: {
  next: () => void;
  limit: number;
  total: number;
  explore: () => void;
  hasMore?: boolean;
  disabled?: boolean;
  pending?: boolean;
  retry?: boolean;
  capped?: boolean;
}) {
  const bottom = useRef<HTMLDivElement>(null);
  const latest = useRef(next);
  useLayoutEffect(() => {
    latest.current = next;
  }, [next]);
  const available = total > limit || hasMore;
  useEffect(() => {
    const target = bottom.current;
    if (
      !target ||
      !available ||
      pending ||
      disabled ||
      retry ||
      !("IntersectionObserver" in window)
    )
      return;
    const stream = target.closest<HTMLElement>(".stream");
    const root =
      stream && ["auto", "scroll"].includes(getComputedStyle(stream).overflowY)
        ? stream
        : null;
    let active = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (active && entry.isIntersecting) {
          active = false;
          observer.disconnect();
          latest.current();
        }
      },
      { root, rootMargin: "0px 0px 900px 0px" },
    );
    observer.observe(target);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [limit, total, available, pending, disabled, retry]);
  return (
    <div ref={bottom} className="pageEnd">
      {available ? (
        <button disabled={pending || disabled} onClick={next}>
          {pending
            ? "Loading more…"
            : retry
              ? "Couldn’t load more · Retry"
              : "Load more"}
        </button>
      ) : (
        <>
          <b>{capped ? "End of this batch" : "All caught up."}</b>
          <button onClick={explore}>
            Discover feeds <ArrowRight />
          </button>
          <button
            onClick={(e) => {
              const stream = e.currentTarget.closest(".stream");
              const behavior = matchMedia("(prefers-reduced-motion: reduce)")
                .matches
                ? "instant"
                : "smooth";
              stream?.scrollTo({ top: 0, behavior });
              window.scrollTo({ top: 0, behavior });
            }}
          >
            Top <ArrowUp />
          </button>
        </>
      )}
    </div>
  );
}

// Keep the same visible post at the same offset when ranking changes.
export function anchorPost() {
  const stream = document.querySelector<HTMLElement>(".stream");
  if (!stream) return;
  const local = ["auto", "scroll"].includes(getComputedStyle(stream).overflowY);
  const top = local ? stream.getBoundingClientRect().top : 66;
  if ((local ? stream.scrollTop : window.scrollY) < 120) return;
  const candidates = Array.from(
    stream.querySelectorAll<HTMLElement>("[data-post]"),
  )
    .map((el) => ({ el, rect: el.getBoundingClientRect() }))
    .filter(({ rect }) => rect.bottom > top && rect.top < innerHeight);
  return () => {
    if (!stream.isConnected) return;
    for (const { el, rect } of candidates) {
      const current = el.isConnected
        ? el
        : stream.querySelector<HTMLElement>(
            `[data-post="${CSS.escape(el.dataset.post!)}"]`,
          );
      if (!current) continue;
      const delta = current.getBoundingClientRect().top - rect.top;
      if (Math.abs(delta) > 1)
        (local ? stream : window).scrollBy({ top: delta, behavior: "instant" });
      break;
    }
  };
}
