import { useEffect, useRef } from "react";
import { ArrowUp, ArrowRight } from "lucide-react";

export function Continue({
  next,
  limit,
  total,
  explore,
}: {
  next: () => void;
  limit: number;
  total: number;
  explore: () => void;
}) {
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = bottom.current;
    if (!target || limit >= total || !("IntersectionObserver" in window))
      return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          next();
        }
      },
      { rootMargin: "0px 0px 500px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [limit, total]);
  return (
    <div ref={bottom} className="pageEnd">
      {total > limit ? (
        <button onClick={next}>Load more</button>
      ) : (
        <>
          <b>All caught up.</b>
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
  const local = getComputedStyle(stream).overflowY === "auto";
  const top = local ? stream.getBoundingClientRect().top : 66;
  if ((local ? stream.scrollTop : window.scrollY) < 120) return;
  const candidates = Array.from(
    stream.querySelectorAll<HTMLElement>("[data-post]"),
  )
    .map((el) => ({ el, y: el.getBoundingClientRect().top }))
    .filter(({ y }) => y >= top - 60 && y < innerHeight);
  return () => {
    const anchor = candidates.find(({ el }) => el.isConnected);
    if (!anchor) return;
    const delta = anchor.el.getBoundingClientRect().top - anchor.y;
    if (Math.abs(delta) > 1)
      (local ? stream : window).scrollBy({ top: delta, behavior: "instant" });
  };
}
