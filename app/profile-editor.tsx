import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  LockKeyhole,
  Globe2,
  LogOut,
  Undo2,
} from "lucide-react";
import type { State } from "./home";
import { blankCard, tints, type Card } from "../lib/profile";
import { Art } from "./decals";
import type { StickerName } from "../lib/stickers";
import { Portrait, initials } from "./portrait";
import { Crop } from "./crop";
import { api } from "./client-api";
import { announceSession, sessionChanged, viewerHeaders } from "./session";

function initial(data: State) {
  const { name, bio, tint, sticker, photo } = data.card || blankCard;
  return {
    name,
    bio,
    tint,
    sticker,
    photo,
    listed: !!data.prefs.listed,
    hideSuggestions: !!data.prefs.hideSuggestions,
    topics: (data.prefs.publicTopics || []).join(", "),
    preview: "",
    revision: data.card?.revision ?? null,
  };
}
type Draft = ReturnType<typeof initial>;
export function ProfileEditor({
  data,
  handle,
  onSaved,
  busy,
}: {
  data: State;
  handle: string;
  busy: boolean;
  onSaved: (saved: Pick<State, "prefs" | "card">) => void;
}) {
  const [original, base] = useState(() => initial(data));
  const [draft, set] = useState(original);
  const [file, crop] = useState<File>();
  const [saving, wait] = useState(false);
  const [error, fail] = useState("");
  const [saved, done] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const warning = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) warning.current?.scrollIntoView({ block: "center" });
  }, [error]);
  const changed = JSON.stringify(draft) !== JSON.stringify(original);
  const stale = original.revision !== (data.card?.revision ?? null);
  useEffect(() => {
    if (!changed && stale) {
      const clean = initial(data);
      base(clean);
      set(clean);
      done(false);
    }
  }, [changed, stale, data]);
  function update(patch: Partial<Draft>) {
    set((old) => ({ ...old, ...patch }));
    fail("");
    done(false);
  }
  const {
    name,
    bio,
    tint,
    sticker,
    photo,
    listed,
    topics,
    preview,
    hideSuggestions,
  } = draft;
  const tags = Array.from(
    new Set(
      topics
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  );
  const hasPhoto = !!(photo || preview);
  function choose(sticker: Card["sticker"]) {
    update({ photo: null, sticker, preview: "" });
  }
  function reset() {
    const next = initial(data);
    base(next);
    set(next);
    fail("");
    done(false);
  }
  async function save() {
    if (busy || saving || !changed || file || stale) return;
    if (tags.length > 12 || tags.some((t) => t.length > 50))
      return fail("Choose up to 12 interests, each 50 characters or less.");
    wait(true);
    fail("");
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...viewerHeaders() },
        body: JSON.stringify({
          revision: original.revision,
          details: { name, bio: bio.replace(/[\n\r\t]+/g, " "), tint, sticker },
          listed,
          hideSuggestions,
          publicTopics: tags,
          photo: preview ? preview.split(",")[1] : photo ? "keep" : "remove",
        }),
        signal: AbortSignal.timeout(20000),
      });
      if (res.status === 412 || res.status === 401) {
        sessionChanged();
        return;
      }
      const result = await res.json();
      if (!res.ok) return fail(result.error || "Couldn’t save your profile.");
      const next = initial({ ...data, ...result });
      base(next);
      set(next);
      onSaved(result);
      done(true);
    } catch {
      fail("Couldn’t save. Check your connection and retry.");
    } finally {
      wait(false);
    }
  }
  async function logout() {
    wait(true);
    try {
      await api({ op: "logout" });
      announceSession();
      location.replace("/");
    } catch {
      wait(false);
      fail("Couldn’t sign out. Check your connection and retry.");
    }
  }
  return (
    <>
      <form
        className="profileForm"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={saving || busy}>
          <div className="profileTitle">
            <h1>Your profile</h1>
            <button
              className="commitCard"
              type="submit"
              disabled={!changed || stale || saving || busy}
            >
              {saved ? (
                <>
                  <Check /> Saved
                </>
              ) : saving ? (
                "Saving…"
              ) : (
                "Save profile"
              )}
            </button>
          </div>
          <div className="pass" style={{ backgroundColor: tints[tint] }}>
            <button
              type="button"
              className="takePhoto"
              aria-label="Choose profile photo"
              onClick={() => picker.current?.click()}
            >
              <Portrait handle={handle} card={draft} preview={preview} />
              <i>
                <Camera />
              </i>
            </button>
            <div className="passText">
              <strong dir="auto">{name.trim() || handle}</strong>
              <span>@{handle}</span>
              {bio.trim() && <p dir="auto">{bio}</p>}
            </div>
            <div className="stub" aria-hidden>
              <span>unfeed.</span>
            </div>
          </div>
          <input
            hidden
            type="file"
            accept="image/png,image/jpeg,image/webp"
            ref={picker}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              if (
                file.size > 5 * 1024 * 1024 ||
                !["image/jpeg", "image/png", "image/webp"].includes(file.type)
              )
                return fail("Choose a JPG, PNG or WebP under 5 MB.");
              fail("");
              crop(file);
            }}
          />
          <div className="pictureOptions">
            <button type="button" onClick={() => picker.current?.click()}>
              {hasPhoto ? "Change photo" : "Upload photo"}
            </button>
            {hasPhoto && (
              <button type="button" onClick={() => choose(null)}>
                Remove photo
              </button>
            )}
            <span className="audience">
              {listed ? <Globe2 /> : <LockKeyhole />}
              {listed ? "Listed" : "Only you"}
            </span>
          </div>
          <div
            className="faceOptions"
            role="group"
            aria-label="Choose an avatar"
          >
            <button
              type="button"
              aria-label="Use initials"
              aria-pressed={!sticker && !hasPhoto}
              onClick={() => choose(null)}
            >
              {initials(name || handle)}
            </button>
            {(
              [
                "Headphones",
                "Skater",
                "Cat nap",
                "Ghost",
                "Cherries",
                "Mixtape",
                "Butterfly",
                "Lucky eight",
                "Flower",
              ] satisfies StickerName[]
            ).map((k) => (
              <button
                key={k}
                type="button"
                aria-label={k + " avatar"}
                title={k}
                aria-pressed={k === sticker}
                onClick={() => choose(k)}
              >
                <Art kind={k} />
              </button>
            ))}
          </div>
          <div className="colorOptions" role="group" aria-label="Profile color">
            <strong>Card color</strong>
            {(Object.keys(tints) as Card["tint"][]).map((color) => (
              <button
                key={color}
                type="button"
                aria-label={color}
                title={color}
                aria-pressed={color === tint}
                style={{ backgroundColor: tints[color] }}
                onClick={() => update({ tint: color })}
              >
                {color === tint && <Check />}
              </button>
            ))}
          </div>
          <label className="passField">
            Display name
            <input
              value={name}
              placeholder={handle}
              autoComplete="nickname"
              maxLength={40}
              onChange={(e) => update({ name: e.target.value })}
            />
          </label>
          <label className="passField">
            Bio <small>{bio.length}/160</small>
            <textarea
              rows={2}
              maxLength={160}
              placeholder="What’s in your corner of the internet?"
              value={bio}
              onChange={(e) => update({ bio: e.target.value })}
            />
          </label>
          <label className="passField">
            Shared interests
            <input
              value={topics}
              placeholder="Separate topics with commas"
              maxLength={630}
              onChange={(e) => update({ topics: e.target.value })}
            />
          </label>
          <label className="passSwitch">
            <input
              type="checkbox"
              checked={listed}
              onChange={(e) => update({ listed: e.target.checked })}
            />
            <span>
              List me in People
              <small>
                Show your name, picture, bio and shared interests in People and
                Friends. Guests can see listed profiles.
              </small>
            </span>
          </label>
          <label className="passSwitch">
            <input
              type="checkbox"
              checked={hideSuggestions}
              onChange={(e) => update({ hideSuggestions: e.target.checked })}
            />
            <span>
              Hide me from friend suggestions
              <small>Your handle and published feeds stay public.</small>
            </span>
          </label>
          {(error || stale) && (
            <p ref={warning} role="alert">
              {stale
                ? "Your profile changed in another tab. Reset to see the latest version."
                : error}
            </p>
          )}
          <div className="profileActions">
            <a className="privacyLink" href="/privacy">
              Privacy
            </a>
            {changed && (
              <button type="button" onClick={reset}>
                <Undo2 />
                Reset
              </button>
            )}
            {saved && (
              <span role="status">
                <Check /> Saved
              </span>
            )}
            <button type="button" onClick={logout}>
              <LogOut />
              Sign out
            </button>
          </div>
        </fieldset>
      </form>
      {file && (
        <Crop
          file={file}
          close={(value) => {
            if (value) update({ sticker: null, preview: value, photo: null });
            crop(undefined);
          }}
        />
      )}
    </>
  );
}
