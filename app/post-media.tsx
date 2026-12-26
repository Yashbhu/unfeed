import { useState, useRef, useEffect } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Play } from "lucide-react";
import type { Post } from "../lib/content";
import { allowedImage, mediaAction } from "../lib/media";

export function PostMedia({
  post,
  onOpen,
}: {
  post: Post;
  onOpen: () => void;
}) {
  const [index, select] = useState(0);
  const [failed, markFailed] = useState<string[]>([]);
  // Browsers can finish a lazy image (including an HTTP error) before hydration.
  // Recover that case as well as ordinary errors arriving after hydration.
  const current = useRef<HTMLImageElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const media = post.media;
  const images = (media?.images ?? []).filter(
    (url) => !failed.includes(url) && allowedImage(post.source, url),
  );
  const active = Math.min(index, images.length - 1);
  const url = images[active];
  useEffect(() => {
    const img = current.current;
    if (img?.complete && img.naturalWidth === 0) {
      const src = img.getAttribute("src");
      if (!src) return;
      markFailed((prev) => (prev.includes(src) ? prev : [...prev, src]));
    }
  }, [url]);
  if (!media) return null;
  const video = media.kind === "reel" || media.kind === "video";
  const action = mediaAction(media.kind, post.source);
  const step = (offset: number) =>
    select((active + offset + images.length) % images.length);
  const multi = images.length > 1;

  if (!url && (media.kind === "article" || media.kind === "repository"))
    return null;
  return (
    <div
      className="postMedia"
      data-kind={media.kind}
      onTouchStart={(e) => {
        const t = e.touches[0];
        start.current =
          multi && e.touches.length === 1
            ? { x: t.clientX, y: t.clientY }
            : null;
      }}
      onTouchCancel={() => {
        start.current = null;
      }}
      onTouchEnd={(e) => {
        if (!start.current || !multi) return;
        const t = e.changedTouches[0],
          dx = t.clientX - start.current.x,
          dy = t.clientY - start.current.y;
        start.current = null;
        if (Math.abs(dx) > 45 && Math.abs(dx) > 1.5 * Math.abs(dy))
          step(dx > 0 ? -1 : 1);
      }}
      onKeyDown={(e) => {
        if (!multi || e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          step(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}
    >
      <a
        href={post.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={action}
        onClick={onOpen}
      >
        {url && (
          <img
            ref={current}
            key={url}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            src={url}
            alt={active === 0 ? (media.alt ?? "") : ""}
            onError={() => markFailed((prev) => [...prev, url])}
          />
        )}
        {(video || !url) && (
          <span className={url ? "mediaWatch" : "mediaFallback"}>
            {video && <Play size={14} fill="currentColor" />}
            {action}
            <ArrowUpRight size={15} />
          </span>
        )}
        {multi && (
          <span className="mediaIndex" aria-live="polite">
            {active + 1} / {images.length}
          </span>
        )}
      </a>
      {multi && (
        <>
          <button
            type="button"
            aria-label="Previous photo"
            onClick={() => step(-1)}
          >
            <ChevronLeft />
          </button>
          <button type="button" aria-label="Next photo" onClick={() => step(1)}>
            <ChevronRight />
          </button>
        </>
      )}
    </div>
  );
}
