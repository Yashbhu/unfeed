import { useEffect, useRef, useState } from "react";
import { Camera, Check, LockKeyhole, Globe2, Undo2 } from "lucide-react";
import type { State } from "./home";
import { blankCard, tints, type Card } from "../lib/profile";
import { Art } from "./decals";
import type { StickerName } from "../lib/stickers";
import { Portrait, initials } from "./portrait";
import { Crop } from "./crop";
import { handleHint, handleSchema, normalizeHandle } from "../lib/handle";
import { boundedRequest } from "./bounded-request";
import { SignOut } from "./sign-out";
import { sessionChanged, viewerHeaders } from "./session";

function initial(data: State) {
  const { name, bio, tint, sticker, photo } = data.card || blankCard;
  return {
    handle: data.handle ?? "",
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
  onSaved: (saved: Pick<State, "prefs" | "card" | "handle">) => void;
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
  const [checked, setChecked] = useState<{
    value: string;
    state: "available" | "taken" | "offline";
    suggestions?: string[];
  }>();
  const candidate = draft.handle;
  const renaming = candidate !== original.handle;
  const valid = handleSchema.safeParse(candidate).success;
  const result =
    renaming && valid && checked?.value === candidate ? checked : undefined;
  const invalid = !valid || result?.state === "taken";
  useEffect(() => {
    if (!renaming || !valid || saving) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await boundedRequest(
          "/api/profile",
          {
            method: "POST",
            headers: { "Content-Type": "application/json", ...viewerHeaders() },
            body: JSON.stringify({ op: "checkHandle", handle: candidate }),
            signal: controller.signal,
          },
          7000,
        );
        if (controller.signal.aborted) return;
        if (res.status === 412 || res.status === 401) return sessionChanged();
        if (!res.ok) throw Error();
        const answer = res.data;
        if (!controller.signal.aborted)
          setChecked({
            value: candidate,
            state: answer.available ? "available" : "taken",
            suggestions: answer.suggestions,
          });
      } catch {
        if (!controller.signal.aborted)
          setChecked({ value: candidate, state: "offline" });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [candidate, renaming, valid, saving]);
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
    if (patch.handle !== undefined && patch.handle !== candidate)
      setChecked(undefined);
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
    if (busy || saving || !changed || file || stale || invalid) return;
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
          handle: candidate,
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
      if (result.code === "handle_taken") {
        setChecked({ value: candidate, state: "taken" });
        document
          .getElementById("profileHandle")
          ?.scrollIntoView({ block: "center" });
        return;
      }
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
              disabled={!changed || stale || saving || busy || invalid}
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
              <strong dir="auto">{name.trim() || candidate || handle}</strong>
              <span>@{candidate || handle}</span>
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
              {listed ? "Public" : "Unlisted"}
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
          <div className="passField handleField">
            <label htmlFor="profileHandle">Handle</label>
            <div className="handleInput">
              <span aria-hidden>@</span>
              <input
                id="profileHandle"
                maxLength={64}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={invalid}
                aria-describedby="handleStatus"
                value={candidate}
                onChange={(event) =>
                  update({ handle: normalizeHandle(event.target.value) })
                }
              />
            </div>
            <div id="handleStatus" role="status">
              {!renaming
                ? "Your unique username on Unfeed."
                : !valid
                  ? handleHint
                  : result?.state === "taken"
                    ? "That handle is taken. Try another."
                    : result?.state === "available"
                      ? "Available. If you use a password, sign in with this handle after saving."
                      : result?.state === "offline"
                        ? "We’ll check availability when you save."
                        : "Checking availability…"}
            </div>
            {!!result?.suggestions?.length && (
              <div className="handleChoices">
                {result.suggestions.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => update({ handle: value })}
                  >
                    @{value}
                  </button>
                ))}
              </div>
            )}
          </div>
          <label className="passField">
            Display name
            <input
              value={name}
              placeholder={candidate || handle}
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
              Public profile
              <small>
                Anyone in People, including guests, can see your handle, display
                name, picture, bio and shared interests. Unlisting keeps your
                published feeds public.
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
            <SignOut />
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
