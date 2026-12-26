"use client";
import { useState } from "react";
export function DeleteNote({ id }: { id: string }) {
  const [state, set] = useState("");
  return (
    <div>
      <button
        disabled={state === "Removing…"}
        onClick={async () => {
          if (!confirm("Permanently delete this note and any attachment?"))
            return;
          set("Removing…");
          try {
            const res = await fetch("/api/feedback?id=" + id, {
              method: "DELETE",
            });
            if (!res.ok) throw Error();
            window.location.reload();
          } catch {
            set("Couldn’t remove this note. Try again.");
          }
        }}
      >
        Delete
      </button>{" "}
      <small role="status">{state}</small>
    </div>
  );
}
