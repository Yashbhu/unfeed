import { recordEvent } from "./client-api";
import { useState } from "react";
import { Link2, Check } from "lucide-react";
import { topicInvite } from "../lib/topic-invite";

export function TopicLink({ topics }: { topics: string[] }) {
  const [copied, setCopied] = useState("");
  const [fallback, show] = useState("");
  const path = topicInvite(topics);
  if (!path) return null;
  return (
    <div className="topicInvite">
      <button
        type="button"
        aria-label="Copy topic link"
        onClick={async () => {
          const link = new URL(path, location.origin).href;
          try {
            await navigator.clipboard.writeText(link);
            setCopied(path);
            recordEvent("topic_share");
          } catch {
            show(path);
          }
        }}
      >
        {copied === path ? <Check /> : <Link2 />}
        <span role="status">
          {copied === path ? "Copied · topics only" : "Copy topic link"}
        </span>
      </button>
      {fallback === path && (
        <input
          readOnly
          aria-label="Topic link"
          value={new URL(path, location.origin).href}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  );
}
