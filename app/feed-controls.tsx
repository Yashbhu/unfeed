import { type ReactNode } from "react";
import { X } from "lucide-react";

// Filters open above the current reading position at any width. The reader and post media stay mounted.
export function FeedControls({
  home,
  opened,
  close,
  children,
}: {
  home: boolean;
  opened: boolean;
  close: () => void;
  children: ReactNode;
}) {
  if (!home || !opened) return <>{children}</>;
  return (
    <dialog
      className="feedOptions"
      aria-labelledby="feedOptionsTitle"
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="optionsBody">
        <div className="optionsTitle">
          <h2 id="feedOptionsTitle">Feed options</h2>
          <button aria-label="Close feed options" onClick={close}>
            <X />
          </button>
        </div>
        {children}
        <button className="primary optionsDone" onClick={close}>
          Done
        </button>
      </div>
    </dialog>
  );
}
