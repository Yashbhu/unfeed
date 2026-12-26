import { viewerHeaders, sessionChanged } from "./session";
import { useRef, useState } from "react";
import { ImagePlus, Pencil, X } from "lucide-react";
import { coverPresets, coverUrl, type Algo, type Config } from "../lib/model";

// Keep the existing 5 MiB picker while staying below the Vercel request limit.
async function coverBody(image: File): Promise<Blob> {
  if (image.size <= 4 * 1024 * 1024) return image;
  const bitmap = await createImageBitmap(image);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 768 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No image context");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.92),
    );
    if (!blob || blob.size > 4 * 1024 * 1024) throw new Error("Invalid cover");
    return blob;
  } finally {
    bitmap.close();
  }
}
export function FeedIdentity({
  config,
  compact = false,
  change,
  uploading,
  setUploading,
}: {
  config: Config;
  compact?: boolean;
  change: (patch: Partial<Config>) => void;
  uploading: boolean;
  setUploading: (v: boolean) => void;
}) {
  const [expanded, expand] = useState(!compact);
  const file = useRef<HTMLInputElement>(null);
  const [error, fail] = useState("");
  async function upload(image: File) {
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(image.type) ||
      image.size > 5 * 1024 * 1024
    )
      return fail("Use a JPEG, PNG or WebP under 5 MB.");
    fail("");
    setUploading(true);
    try {
      const photo = await coverBody(image).catch(() => null);
      if (!photo)
        return fail("Couldn't resize this image. Try one under 4 MB.");
      const res = await fetch("/api/covers", {
        method: "POST",
        headers: { "Content-Type": photo.type, ...viewerHeaders() },
        body: photo,
        signal: AbortSignal.timeout(30000),
      });
      if (res.status === 412) sessionChanged();
      if (res.status === 413) return fail("Choose a smaller image.");
      const body = await res.json();
      if (!res.ok) return fail(body.error || "Couldn't upload this photo.");
      change({ cover: body.id });
    } catch {
      fail("Upload failed. Check your connection and retry.");
    } finally {
      setUploading(false);
    }
  }
  return (
    <div className="feedIdentity">
      <div className="nameRow">
        {compact && (
          <button
            type="button"
            className="editCover"
            title="Change cover"
            aria-label="Change cover"
            aria-expanded={expanded}
            disabled={uploading}
            onClick={() => expand(!expanded)}
          >
            <img src={coverUrl(config)} alt="" />
            <Pencil aria-hidden="true" />
          </button>
        )}
        <label>
          <span className="feedNameLabel">
            Feed name
            {config.name.length >= 40 && (
              <span aria-hidden="true">{config.name.length} / 55</span>
            )}
          </span>
          <input
            aria-invalid={!config.name.trim() || config.name.trim().length > 55}
            aria-describedby={
              compact && (!config.name.trim() || config.name.trim().length > 55)
                ? "ruleIssue"
                : undefined
            }
            value={config.name}
            maxLength={55}
            required
            onChange={(e) => change({ name: e.target.value })}
          />
        </label>
      </div>
      {expanded && (
        <div className="coverPicker">
          <div className="coverPreview">
            <img src={coverUrl(config)} alt="Feed cover preview" />
            <input
              type="file"
              ref={file}
              aria-label="Upload cover image"
              hidden
              disabled={uploading}
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const img = e.target.files?.[0];
                e.target.value = "";
                if (img) void upload(img);
              }}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => file.current?.click()}
            >
              <ImagePlus />
              {uploading
                ? "Uploading…"
                : config.cover
                  ? "Replace photo"
                  : "Upload photo"}
            </button>
          </div>
          <div
            role="group"
            aria-label="Built-in covers"
            className="coverChoices"
          >
            {coverPresets.map((art) => (
              <button
                key={art}
                type="button"
                disabled={uploading}
                aria-label={"Cover " + (art + 1)}
                aria-pressed={!config.cover && config.art === art}
                onClick={() => {
                  fail("");
                  change({ art, cover: undefined });
                }}
              >
                <img src={coverUrl({ art })} alt="" />
              </button>
            ))}
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function RenameFeed({
  feed,
  save,
  close,
  busy,
  error,
}: {
  feed: Algo;
  save: (config: Config) => void;
  close: () => void;
  busy: boolean;
  error: string;
}) {
  const [c, set] = useState(feed.config);
  const [uploading, upload] = useState(false);
  return (
    <dialog
      className="identityDialog"
      aria-labelledby="renameTitle"
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={close}
    >
      <header>
        <h2 id="renameTitle">Name &amp; cover</h2>
        <button onClick={close} aria-label="Close">
          <X />
        </button>
      </header>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (c.name.trim() && !busy && !uploading) save(c);
        }}
      >
        <FeedIdentity
          config={c}
          change={(patch) => set((v) => ({ ...v, ...patch }))}
          uploading={uploading}
          setUploading={upload}
        />
        <p>
          {feed.public ? "Public feed" : "Private feed"} · Your link and ranking
          rules stay the same.
        </p>
        {error && <p role="alert">{error}</p>}
        <button
          className="primary"
          disabled={busy || uploading || !c.name.trim()}
        >
          Save changes
        </button>
      </form>
    </dialog>
  );
}
