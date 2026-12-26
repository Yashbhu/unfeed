import { useEffect, useRef, useState } from "react";
import { Minus, Plus, RotateCcw, X } from "lucide-react";
const center = { x: 0, y: 0, zoom: 1 };
const clamp = (n: number, max: number) => Math.max(-max, Math.min(n, max));
export function Crop({
  file,
  close,
}: {
  file: File;
  close: (data?: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [image, setImage] = useState<HTMLImageElement>();
  const [position, set] = useState(center);
  const [error, fail] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
    const reader = new FileReader();
    let active = true;
    const broken = () =>
      active && fail("This photo couldn’t be opened. Try another.");
    reader.onerror = broken;
    reader.onload = () => {
      const img = new Image();
      img.onerror = broken;
      img.onload = () => {
        if (!active) return;
        if (
          img.naturalWidth * img.naturalHeight > 25000000 ||
          !img.naturalWidth ||
          !img.naturalHeight
        ) {
          fail("Choose a photo up to 25 megapixels.");
          return;
        }
        setImage(img);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    return () => {
      active = false;
      reader.abort();
    };
  }, [file]);
  const ratio = image ? image.naturalWidth / image.naturalHeight : 1;
  function move(x: number, y: number, zoom = position.zoom) {
    set({
      x: clamp(x, (Math.max(1, ratio) * zoom - 1) / 2),
      y: clamp(y, (Math.max(1, 1 / ratio) * zoom - 1) / 2),
      zoom,
    });
  }
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !image) return;
    const scale =
      (384 * position.zoom) / Math.min(image.naturalHeight, image.naturalWidth);
    const w = image.naturalWidth * scale,
      h = image.naturalHeight * scale;
    ctx.clearRect(0, 0, 384, 384);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      image,
      192 + 384 * position.x - w / 2,
      192 + 384 * position.y - h / 2,
      w,
      h,
    );
  }, [image, position]);
  return (
    <dialog
      ref={dialog}
      className="cropDialog"
      aria-labelledby="crop-title"
      onCancel={() => close()}
    >
      <div className="cropHeading">
        <h2 id="crop-title">Frame your photo</h2>
        <button type="button" aria-label="Cancel crop" onClick={() => close()}>
          <X />
        </button>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <>
          <canvas
            ref={canvas}
            width={384}
            height={384}
            tabIndex={0}
            aria-label="Profile photo crop"
            aria-describedby="crop-help"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, y: e.clientY };
            }}
            onLostPointerCapture={() => (drag.current = null)}
            onPointerMove={(e) => {
              if (
                !drag.current ||
                !e.currentTarget.hasPointerCapture(e.pointerId)
              )
                return;
              const size = e.currentTarget.clientWidth;
              move(
                position.x + (e.clientX - drag.current.x) / size,
                position.y + (e.clientY - drag.current.y) / size,
              );
              drag.current = { x: e.clientX, y: e.clientY };
            }}
            onKeyDown={(e) => {
              if (
                !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
                  e.key,
                )
              )
                return;
              e.preventDefault();
              move(
                position.x +
                  0.02 *
                    (Number(e.key === "ArrowRight") -
                      Number(e.key === "ArrowLeft")),
                position.y +
                  0.02 *
                    (Number(e.key === "ArrowDown") -
                      Number(e.key === "ArrowUp")),
              );
            }}
          />
          <p id="crop-help">Drag or use the arrow keys to move.</p>
          <div className="cropZoom">
            <Minus />
            <input
              aria-label="Zoom"
              type="range"
              min="1"
              max="4"
              step=".01"
              value={position.zoom}
              onChange={(e) => {
                const zoom = Number(e.target.value);
                move(
                  (position.x * zoom) / position.zoom,
                  (position.y * zoom) / position.zoom,
                  zoom,
                );
              }}
            />
            <Plus />
          </div>
          <div className="cropHeading">
            <button type="button" onClick={() => set(center)}>
              <RotateCcw />
              Reset
            </button>
            <button
              type="button"
              className="commitCard"
              disabled={!image}
              onClick={() => {
                const canvasEl = canvas.current;
                if (!canvasEl) return;
                const data = canvasEl.toDataURL("image/webp", 0.92);
                if (
                  !/^data:image\/(webp|png);base64,/.test(data) ||
                  data.length > 350000
                )
                  return fail("Choose another photo.");
                close(data);
              }}
            >
              Use photo
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
