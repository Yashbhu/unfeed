"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  Check,
  ImagePlus,
  Lightbulb,
  MessageCircle,
  MonitorDot,
  Send,
  Square,
  TriangleAlert,
  X,
} from "lucide-react";

const topics = [
  ["idea", "Idea", Lightbulb],
  ["issue", "Problem", TriangleAlert],
  ["other", "Other", MessageCircle],
] as const;
const max = 4000000;
const seconds = 20;
const accepts =
  "image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime";
const end = (stream: MediaStream) =>
  stream.getTracks().forEach((track) => track.stop());
function preview(file: File) {
  const image = file.type.startsWith("image/");
  return { file, image, url: URL.createObjectURL(file) };
}
type Clip = ReturnType<typeof preview>;

export function FeedbackForm({ handle }: { handle: string | null }) {
  const [topic, choose] = useState<"idea" | "issue" | "other">("idea");
  const [text, write] = useState("");
  const [contact, name] = useState("");
  const [clip, attach] = useState<Clip>();
  const [supported, support] = useState(false);
  const [status, setStatus] = useState<
    "idle" | "choosing" | "recording" | "finishing" | "sending" | "sent"
  >("idle");
  const [remaining, left] = useState(seconds);
  const [error, warn] = useState("");
  const [mediaError, flag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useRef("");
  const stop = useRef<(() => void) | null>(null);
  const alive = useRef(true);
  const idle = status === "idle";
  const busy = status === "sending";
  const edited = () => {
    id.current = "";
    warn("");
  };
  useEffect(() => {
    alive.current = true;
    support(
      !!navigator.mediaDevices?.getDisplayMedia &&
        typeof MediaRecorder !== "undefined",
    );
    const finish = () => stop.current?.();
    window.addEventListener("pagehide", finish);
    return () => {
      alive.current = false;
      window.removeEventListener("pagehide", finish);
      finish();
    };
  }, []);
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip.url);
    },
    [clip],
  );
  const add = (file: File) => {
    if (!file.size || file.size > max)
      return warn(
        "Choose a file up to 4 MB. Try trimming your video or cropping your screenshot.",
      );
    if (!accepts.split(",").includes(file.type))
      return warn("Use PNG, JPEG, WebP, MP4, MOV or WebM.");
    edited();
    flag(false);
    attach(preview(file));
  };
  useEffect(() => {
    function paste(event: ClipboardEvent) {
      const image = event.clipboardData?.files?.[0];
      if (!idle || !image?.type.startsWith("image/")) return;
      event.preventDefault();
      if (clip)
        return warn(
          "Remove the current attachment to paste another screenshot.",
        );
      add(image);
    }
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, [clip, idle]);
  async function record() {
    if (!idle || clip) return;
    warn("");
    setStatus("choosing");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 15, max: 20 },
        },
        audio: false,
      });
      if (!alive.current) {
        end(stream);
        return;
      }
      const source = stream;
      const mime = ["video/webm;codecs=vp8", "video/webm", "video/mp4"].find(
        (t) => MediaRecorder.isTypeSupported(t),
      );
      if (!mime) throw Error();
      const recorder = new MediaRecorder(source, {
        mimeType: mime,
        videoBitsPerSecond: 800000,
      });
      const chunks: Blob[] = [];
      let size = 0,
        failed = false,
        stopping = false;
      let interval: number, timeout: number;
      const clear = () => {
        window.clearTimeout(timeout);
        window.clearInterval(interval);
        end(source);
        stop.current = null;
      };
      const finish = () => {
        if (stopping) return;
        stopping = true;
        if (alive.current) setStatus("finishing");
        if (recorder.state !== "inactive") recorder.stop();
        clear();
      };
      recorder.ondataavailable = (e) => {
        size += e.data.size;
        if (size <= max) chunks.push(e.data);
        if (size >= 3500000) finish();
      };
      recorder.onerror = () => {
        failed = true;
        finish();
      };
      recorder.onstop = () => {
        clear();
        if (!alive.current) return;
        setStatus("idle");
        if (failed || !size || size > max) {
          warn(
            "Couldn’t save the clip. Record a shorter one or upload a file.",
          );
          return;
        }
        const type = mime.split(";")[0];
        add(
          new File(
            chunks,
            type === "video/mp4" ? "recording.mp4" : "recording.webm",
            { type },
          ),
        );
      };
      recorder.start(500);
      stop.current = finish;
      source
        .getVideoTracks()[0]
        .addEventListener("ended", finish, { once: true });
      const deadline = Date.now() + seconds * 1000;
      left(seconds);
      interval = window.setInterval(
        () => left(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))),
        250,
      );
      timeout = window.setTimeout(finish, seconds * 1000);
      setStatus("recording");
    } catch (e) {
      if (stream) end(stream);
      if (!alive.current) return;
      setStatus("idle");
      warn(
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "No screen shared. You can upload a clip instead."
          : "Screen recording is unavailable here. Upload a video instead.",
      );
    }
  }
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!idle) return;
    if (mediaError) return warn("Remove or replace the unreadable attachment.");
    if (!text.trim() && !clip)
      return warn("Write a note or attach a screenshot or video.");
    if (contact.trim() && !/^@?[a-zA-Z0-9_.-]{1,50}$/.test(contact.trim()))
      return warn("Use a handle without spaces, or leave it blank.");
    setStatus("sending");
    warn("");
    try {
      const body = new FormData();
      id.current ||= crypto.randomUUID();
      body.set("id", id.current);
      body.set("category", topic);
      body.set("contact", contact.trim());
      body.set("message", text.trim());
      if (clip) body.set("file", clip.file, "attachment");
      const result = await fetch("/api/feedback", {
        method: "POST",
        body,
        signal: AbortSignal.timeout(30000),
      });
      if (!result.ok) {
        const details = await result.json().catch(() => ({}));
        warn(details.error ?? "Couldn’t send. Please try again.");
        setStatus("idle");
        return;
      }
      setStatus("sent");
      write("");
      name("");
      attach(undefined);
      id.current = "";
    } catch {
      warn("Couldn’t confirm delivery. Check your connection and retry.");
      setStatus("idle");
    }
  }
  if (status === "sent")
    return (
      <section className="fbPaper fbThanks" role="status">
        <Check size={42} />
        <h2>Thanks for the note!</h2>
        <p>Your feedback reached Unfeed’s creator.</p>
        <a href="/?view=Home" className="fbSend">
          Back to feed <ArrowUpRight size={19} />
        </a>
        <button
          type="button"
          onClick={() => {
            choose("idea");
            setStatus("idle");
          }}
        >
          Send another
        </button>
      </section>
    );
  return (
    <form className="fbPaper" onSubmit={send}>
      <h2>Send feedback</h2>
      <div className="fbChoices" role="group" aria-label="Type of feedback">
        {topics.map(([key, label, Icon]) => (
          <button
            type="button"
            key={key}
            disabled={!idle}
            aria-pressed={key === topic}
            onClick={() => {
              edited();
              choose(key);
            }}
          >
            <Icon size={17} />
            {label}
          </button>
        ))}
      </div>
      <label htmlFor="note">
        {topic === "issue"
          ? "What went wrong?"
          : topic === "idea"
            ? "What would you change?"
            : "What’s on your mind?"}
      </label>
      <div className="fbNote">
        <textarea
          id="note"
          rows={4}
          maxLength={2000}
          disabled={busy}
          placeholder={
            topic === "issue"
              ? "What did you try? What happened instead?"
              : "I wish I could…"
          }
          value={text}
          onChange={(e) => {
            edited();
            write(e.target.value);
          }}
        />
        {text.length > 1600 && (
          <small>{2000 - text.length} characters left</small>
        )}
        {clip ? (
          <div className="fbPreview">
            {clip.image ? (
              <img
                src={clip.url}
                alt="Screenshot preview"
                onError={() => flag(true)}
              />
            ) : (
              <video
                controls
                playsInline
                preload="metadata"
                src={clip.url}
                onError={() => flag(true)}
              />
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                edited();
                attach(undefined);
                flag(false);
              }}
              aria-label="Remove attachment"
            >
              <X size={18} />
            </button>
            <small>
              {mediaError
                ? "Can’t preview this file. Please replace it."
                : "Check for private details before sending."}
            </small>
          </div>
        ) : status === "recording" ? (
          <button
            type="button"
            className="fbStop"
            onClick={() => stop.current?.()}
          >
            <Square size={14} fill="currentColor" />
            Stop recording · {remaining}s
          </button>
        ) : status === "choosing" || status === "finishing" ? (
          <p role="status">
            {status === "choosing"
              ? "Choose a tab or window…"
              : "Preparing your clip…"}
          </p>
        ) : (
          <div className="fbTools">
            <button
              type="button"
              disabled={!idle}
              onClick={() => input.current?.click()}
            >
              <ImagePlus size={18} />
              {supported ? "Attach file" : "Add image or video"}
            </button>
            {supported && (
              <button type="button" disabled={!idle} onClick={record}>
                <MonitorDot size={18} />
                Record screen
              </button>
            )}
          </div>
        )}
        <input
          type="file"
          hidden
          ref={input}
          accept={accepts}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) add(file);
            e.target.value = "";
          }}
        />
      </div>
      {!clip && (
        <small className="fbHint">
          Paste a screenshot or upload an image or video up to 4 MB.
          {supported
            ? " Record up to 20 seconds without audio."
            : " To record, use your device’s screen recorder."}
        </small>
      )}
      <label htmlFor="contact">
        Your handle <span>Optional</span>
      </label>
      <div className="fbContact">
        <input
          id="contact"
          autoComplete="off"
          maxLength={51}
          autoCapitalize="none"
          spellCheck={false}
          disabled={busy}
          value={contact}
          onChange={(e) => {
            edited();
            name(e.target.value);
          }}
          placeholder="@username"
        />
        {handle && contact !== "@" + handle && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              edited();
              name("@" + handle);
            }}
          >
            Use @{handle}
          </button>
        )}
      </div>
      {error && (
        <p className="fbError" role="alert">
          {error}
        </p>
      )}
      <div className="fbBottom">
        <small>
          Only Unfeed’s creator can read this. <a href="/privacy">Privacy</a>
        </small>
        <button className="fbSend" type="submit" disabled={!idle || mediaError}>
          <Send size={17} />
          {busy ? "Sending…" : "Send feedback"}
        </button>
      </div>
    </form>
  );
}
