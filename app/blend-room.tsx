"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FriendChat, type Intent } from "./friend-chat";

type Props = {
  handle: string;
  room: string;
  suggestions: string[];
  intent?: Intent;
  consume: () => void;
  read: (count: number) => void;
  changed: (rerank?: boolean) => void;
};

export function BlendRoom({
  handle,
  room,
  suggestions,
  intent,
  consume,
  read,
  changed,
}: Props) {
  const slot = useRef<HTMLDivElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const inline = useRef<HTMLElement>(null);
  const [host] = useState(() => document.createElement("div"));
  const [fits, setFits] = useState<boolean>();
  const [open, show] = useState(false);
  const docked = !!fits && !open;

  useLayoutEffect(() => {
    const rail = slot.current!.parentElement!;
    const observer = new ResizeObserver(([entry]) => {
      setFits(
        entry.contentRect.width >= 210 && entry.contentRect.height >= 345,
      );
    });
    observer.observe(rail);
    return () => observer.disconnect();
  }, []);

  // Move the same conversation between the tuning rail and the chat
  // dialog so drafts and attachments survive both layouts.
  useLayoutEffect(() => {
    if (intent) show(true);
  }, [intent]);
  useLayoutEffect(() => {
    const container = docked ? inline.current : modal.current;
    if (!container) return;
    host.style.display = "contents";
    container.appendChild(host);
    if (open && !modal.current?.open) modal.current?.showModal();
    return () => host.remove();
  }, [docked, open, host]);

  return (
    <div className="blendAnchor" ref={slot}>
      {fits !== undefined &&
        createPortal(
          <FriendChat
            handle={handle}
            suggestions={suggestions}
            initialBlend={!!intent?.blend}
            changed={changed}
            read={read}
            reader={{
              room,
              intent: open ? intent : undefined,
              consume,
              active: docked || open,
              inline: docked,
              expand: () => show(true),
            }}
            close={docked ? undefined : () => modal.current?.close()}
          />,
          host,
        )}
      {docked && (
        <section
          className="friendsPop blendDock"
          ref={inline}
          aria-labelledby="blend-room-title"
        />
      )}
      {createPortal(
        <dialog
          className="friendsPop blendSheet"
          ref={modal}
          aria-labelledby="blend-room-title"
          onClose={() => show(false)}
          closedby="any"
        />,
        document.body,
      )}
    </div>
  );
}
