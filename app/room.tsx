import { createPortal } from "react-dom";
import { useRef, useLayoutEffect, type ReactNode } from "react";
export function Room({
  name,
  children,
  close,
}: {
  name: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      aria-label={name}
      className="ufRoom"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      {children}
    </dialog>,
    document.body,
  );
}
export function Eyes() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 42 34"
      width="42"
      height="34"
      className="ufEyes"
    >
      <path
        d="M1 22C1 10 11 1 24 1S41 9 41 21Q41 33 21 33T1 22Z"
        fill="#161419"
      />
      {[13, 30].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="16" rx="6.5" ry="4" fill="var(--mascot-detail)" />
          <circle cx={x + 2} cy="16" r="2.5" fill="#141414" />
        </g>
      ))}
      <path
        d="M16 25Q21 27 26 24"
        fill="none"
        stroke="var(--mascot-detail)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
