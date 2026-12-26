"use client";
import { useState, useEffect } from "react";

export function OwnerLogin({
  enabled,
  denied,
}: {
  enabled: boolean;
  denied: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function verify() {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/auth/google", {
        method: "POST",
        body: new URLSearchParams({ inbox: "on" }),
      });
      if (!res.ok) throw Error();
      window.location.assign((await res.json()).url);
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }
  return (
    <main className="fbPage fbInbox">
      <header className="fbTop">
        <a href="/" className="fbBrand">
          unfeed.
        </a>
        <a href="/feedback">Send feedback</a>
      </header>
      <div className="fbPaper fbLogin">
        <h1>Private inbox</h1>
        {enabled ? (
          <>
            <p>
              Only Unfeed’s owner can read feedback. Verify your Google account
              to continue.
            </p>
            <button type="button" disabled={busy} onClick={verify}>
              <img
                src="/google-sign-in.svg"
                width="180"
                height="40"
                alt="Sign in with Google"
              />
            </button>
            <span role="status">
              {busy
                ? "Opening Google…"
                : failed
                  ? "Couldn’t reach Google. Please try again."
                  : denied
                    ? "We couldn’t verify access for this account."
                    : ""}
            </span>
          </>
        ) : (
          <p>Inbox access is unavailable here.</p>
        )}
      </div>
    </main>
  );
}

export function SignOut({ expires }: { expires: number }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    function hide() {
      document.body.style.visibility = "hidden";
    }
    const timer = setTimeout(
      () => {
        hide();
        window.location.reload();
      },
      Math.max(0, expires - Date.now()),
    );
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
    };
  }, [expires]);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const res = await fetch("/api/feedback/logout", { method: "POST" });
          if (!res.ok) throw Error();
          window.location.replace("/feedback/inbox");
        } catch {
          setFailed(true);
          setBusy(false);
        }
      }}
    >
      {failed ? "Retry lock" : busy ? "Locking…" : "Lock inbox"}
    </button>
  );
}
