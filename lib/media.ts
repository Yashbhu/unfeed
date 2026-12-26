import type { Source } from "./platforms";
import hosts from "./preview-hosts.json";
export type MediaKind =
  "photo" | "gallery" | "pin" | "video" | "reel" | "article" | "repository";
export type Media = { kind: MediaKind; images: string[]; alt?: string };

export function allowedImage(
  s: Source,
  candidate: unknown,
): candidate is string {
  if (
    typeof candidate !== "string" ||
    candidate.length > 2048 ||
    !candidate.startsWith("https://") ||
    /[\\\s]/.test(candidate)
  )
    return false;
  try {
    const url = new URL(candidate);
    const list = (hosts as Partial<Record<Source, string[]>>)[s];
    return (
      !url.username &&
      !url.password &&
      !url.port &&
      !url.hash &&
      !/\.(mp4|m3u8|webm|mov|svg)$/i.test(url.pathname) &&
      !!list?.some((host) =>
        host.startsWith("*.")
          ? url.hostname.endsWith(host.slice(1))
          : url.hostname === host,
      )
    );
  } catch {
    return false;
  }
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}
const list = (value: unknown): unknown[] =>
  Array.isArray(value) ? value.slice(0, 8) : [value];

// Only keep small, source-specific previews, never players, scripts or raw provider records.
export function readMedia(source: Source, raw: unknown): Media | undefined {
  const r = object(raw);
  function preview(
    kind: MediaKind,
    values: unknown[] = [],
    alt?: unknown,
  ): Media | undefined {
    const images = Array.from(
      new Set(values.filter((i): i is string => allowedImage(source, i))),
    ).slice(0, 4);
    if (!images.length && kind === "photo") return;
    return {
      kind: kind === "photo" && images.length > 1 ? "gallery" : kind,
      images,
      ...(typeof alt === "string" && alt.trim()
        ? { alt: alt.trim().slice(0, 240) }
        : {}),
    };
  }
  switch (source) {
    case "Instagram": {
      const gallery = list(r.carouselImages);
      const reel =
        r.contentFormat === "Reel" || String(r.postUrl).includes("/reel/");
      return preview(reel ? "reel" : r.type === "Video" ? "video" : "photo", [
        r.image,
        ...gallery,
      ]);
    }
    case "Pinterest":
      return preview(
        r.isVideo === true ? "video" : "pin",
        [r.image],
        r.altText,
      );
    case "TikTok":
    case "Douyin":
      return preview(r.isSlideshow === true ? "photo" : "video", [
        ...list(r.slideshowImages),
        r.thumbnail,
      ]);
    case "X": {
      const media = list(r.tweetMedia).map(object);
      return preview(
        media.some((m) => m.mediaType === "video") ? "video" : "photo",
        media.map((m) => m.imageUrl),
        media[0]?.altText,
      );
    }
    case "Reddit":
      return preview("photo", list(r.gallery));
    case "Facebook": {
      const m = object(r.media),
        video = r.contentType === "VIDEO" || m.type === "VIDEO";
      return preview(
        video ? "video" : "photo",
        [m.thumbnailUrl, ...(video ? [] : [m.url])],
        m.imageAlt,
      );
    }
    case "LinkedIn":
      return preview("photo", [r.postMediaUrl]);
    case "Threads":
    case "Lemon8":
    case "Weibo":
      return preview(
        r.videoUrl ? "video" : "photo",
        [r.image, ...list(r.images), r.thumbnail],
        r.altText,
      );
    case "Rumble":
    case "Youku":
    case "Bilibili":
    case "Pipixia":
    case "Kuaishou":
    case "Xigua":
      return preview(r.postType === "image" ? "photo" : "video", [r.thumbnail]);
    case "GitHub":
      return preview("repository");
    case "Google News":
    case "News":
    case "Crypto News":
      return preview("article");
    case "Naver":
    case "WeChat":
    case "Medium":
    case "Substack":
      return preview("article", [r.imageUrl, ...list(r.images).slice(0, 1)]);
  }
}

export function mediaAction(kind: MediaKind, source: Source) {
  switch (kind) {
    case "article":
      return source.endsWith("News") ? "Read article" : "Read on " + source;
    case "reel":
      return "Open Reel";
    case "pin":
      return "Open Pin";
    case "video":
      return "Watch on " + source;
    case "repository":
      return "View repository";
    case "gallery":
      return "Open gallery";
    default:
      return "Open on " + source;
  }
}

export const formats = [
  "Photos & pins",
  "Videos & reels",
  "Articles",
  "Text posts",
  "Repositories",
] as const;
export function formatOf(post: {
  source: Source;
  media?: Media;
}): (typeof formats)[number] {
  switch (post.media?.kind) {
    case "photo":
    case "pin":
    case "gallery":
      return "Photos & pins";
    case "reel":
    case "video":
      return "Videos & reels";
    case "article":
      return "Articles";
    case "repository":
      return "Repositories";
    default:
      return post.source === "YouTube" ? "Videos & reels" : "Text posts";
  }
}
