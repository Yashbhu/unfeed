"use client";
import { useEffect } from "react";
import { ArrowRight } from "lucide-react";
import { recordEvent } from "../client-api";
import { topicInvite } from "../../lib/topic-invite";

export function MakeVersion({ subjects }: { subjects: string[] }) {
  useEffect(() => {
    function visible() {
      if (document.visibilityState !== "visible") return;
      recordEvent("picks_visit");
      document.removeEventListener("visibilitychange", visible);
    }
    document.addEventListener("visibilitychange", visible);
    visible();
    return () => document.removeEventListener("visibilitychange", visible);
  }, []);
  const invitation = topicInvite(subjects);
  const href =
    "/?view=Discover&via=picks" +
    (invitation?.slice(invitation.indexOf("#")) ?? "");
  return (
    <div className="pickedEnd">
      <p>
        {subjects.length
          ? "Start with " + subjects.join(", ") + " or change the topics."
          : "Choose a topic for your own daily picks."}
      </p>
      <a href={href} onClick={() => recordEvent("picks_start")}>
        Make my version <ArrowRight aria-hidden />
      </a>
    </div>
  );
}
