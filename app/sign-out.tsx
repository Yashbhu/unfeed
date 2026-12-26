import { LogOut } from "lucide-react";
import { useState } from "react";
import { api } from "./client-api";
import { announceSession, sessionChanged } from "./session";

export function SignOut({ icon = true }: { icon?: boolean }) {
  const [status, setStatus] = useState<"idle" | "pending" | "failed">("idle");

  async function logout() {
    if (status === "pending") return;
    setStatus("pending");
    try {
      await api({ op: "logout" });
      announceSession();
      sessionChanged();
    } catch {
      setStatus("failed");
    }
  }

  return (
    <button
      type="button"
      className="signOut"
      onClick={logout}
      disabled={status === "pending"}
      aria-live="polite"
      title={
        status === "failed"
          ? "Couldn’t sign out. Check your connection and retry."
          : undefined
      }
    >
      {icon && <LogOut aria-hidden />}
      {status === "pending"
        ? "Signing out…"
        : status === "failed"
          ? "Retry sign out"
          : "Sign out"}
    </button>
  );
}
