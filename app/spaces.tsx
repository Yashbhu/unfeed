import { DarkMode } from "./dark-mode";
import { accents, papers } from "../lib/appearance";
import { Portrait } from "./portrait";
import { ProfileEditor } from "./profile-editor";
import { api } from "./client-api";
import { announceSession } from "./session";
import { LayoutControls } from "./board";
import { Mascot, Tray } from "./decals";
import { useState, useEffect } from "react";
import { loadView, storeView } from "./memory";
import { z } from "zod";
import type { State } from "./home";
import { original, character, type Theme, type Pref } from "../lib/model";
import {
  ArrowRight,
  Check,
  RotateCcw,
  LayoutTemplate,
  Sticker as StickerIcon,
  Smile,
  Palette,
  Pipette,
  Eye,
  EyeOff,
} from "lucide-react";
type Actions = {
  data: State;
  act: (body: object, msg?: string) => void;
  settings: (
    patch: Omit<Partial<Pref>, "theme"> & { theme?: Theme | null },
    msg?: string,
  ) => Promise<void>;
  busy: boolean;
  go: (page: string, id?: string) => void;
};
export function Login({
  register = false,
  clerk,
  google,
  failed,
}: {
  register?: boolean;
  clerk: boolean;
  google: boolean;
  failed: boolean;
}) {
  const [showPassword, reveal] = useState(false);
  const signup = register,
    [adopt, takeLibrary] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(
      failed ? "Sign-in didn’t finish. Try again or continue as a guest." : "",
    );
  useEffect(() => {
    // Returning from an external provider via browser Back must unlock the form.
    function unlock() {
      wait(false);
    }
    window.addEventListener("pageshow", unlock);
    return () => window.removeEventListener("pageshow", unlock);
  }, []);
  async function signIn(provider: "google" | "clerk") {
    wait(true);
    fail("");
    try {
      const response = await fetch("/auth/" + provider, {
        method: "POST",
        body: new URLSearchParams({ adopt: adopt ? "on" : "off" }),
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw Error();
      location.assign((await response.json()).url);
    } catch {
      wait(false);
      fail(
        "Couldn’t open " +
          (provider === "google" ? "Google" : "Clerk") +
          ". Try again or sign in with a password.",
      );
    }
  }
  return (
    <form
      aria-busy={busy}
      className="space login"
      onSubmit={async (e) => {
        e.preventDefault();
        wait(true);
        fail("");
        const fields = new FormData(e.currentTarget);
        try {
          await api({
            op: signup ? "register" : "login",
            handle: fields.get("handle"),
            password: fields.get("password"),
            adopt: signup && adopt,
          });
          announceSession();
          location.replace(signup ? "/?view=Setup" : "/?view=Home");
        } catch (e) {
          fail((e as Error).message);
          wait(false);
        }
      }}
    >
      <h1>{signup ? "Join Unfeed" : "Welcome back"}</h1>
      <p>
        {signup || google || clerk
          ? "New profiles are public in People. You can unlist yours in Profile. Saved posts stay private."
          : "Your feeds, saved posts and preferences go with you."}
      </p>
      {(google || clerk) && (
        <div className="providerChoices">
          {google && (
            <button
              type="button"
              className="googleSignIn"
              disabled={busy}
              onClick={() => signIn("google")}
            >
              <img
                width={216}
                height={48}
                alt="Sign in with Google"
                src="/google-sign-in.svg"
              />
            </button>
          )}
          {clerk && (
            <button
              className="otherSignIn"
              type="button"
              disabled={busy}
              onClick={() => signIn("clerk")}
            >
              Continue with Clerk <ArrowRight />
            </button>
          )}
          <small>Each sign-in method has its own library.</small>
          <label>
            <input
              type="checkbox"
              name="adopt"
              checked={adopt}
              onChange={(e) => takeLibrary(e.target.checked)}
            />
            Keep my guest library if I’m creating an account
          </label>
          <span className="passwordLabel">or use a password</span>
        </div>
      )}
      {error && (
        <p role="alert" className="problem">
          {error}
        </p>
      )}
      <label>
        Handle
        <input
          name="handle"
          pattern="[A-Za-z0-9_]{3,24}"
          title="3–24 letters, numbers or underscores"
          autoCapitalize="none"
          spellCheck={false}
          required
          autoComplete="username"
          placeholder={signup ? "3–24 letters, digits or _" : "Your handle"}
        />
      </label>
      <div className="passwordField">
        <label htmlFor="accountSecret">Password</label>
        <div>
          <input
            id="accountSecret"
            name="password"
            type={showPassword ? "text" : "password"}
            minLength={12}
            maxLength={128}
            required
            autoComplete={signup ? "new-password" : "current-password"}
            placeholder={signup ? "At least 12 characters" : "Your password"}
          />
          <button
            type="button"
            disabled={busy}
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => reveal(!showPassword)}
          >
            {showPassword ? <EyeOff /> : <Eye />}
          </button>
        </div>
      </div>
      {signup && !google && !clerk && (
        <label>
          <input
            type="checkbox"
            name="adopt"
            checked={adopt}
            onChange={(e) => takeLibrary(e.target.checked)}
          />{" "}
          Keep my guest library and preferences
        </label>
      )}
      <button className="primary" disabled={busy}>
        {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
        <ArrowRight />
      </button>
      <a className="authSwitch" href={signup ? "/?view=Login" : "/?view=Join"}>
        {signup ? "Already registered? Sign in" : "Create an account"}
      </a>
      <a href="/?view=Setup">Continue as a guest</a>
    </form>
  );
}
const terms = (text: string) =>
  text
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
export function Character({
  value,
  change,
}: {
  value: NonNullable<Theme["character"]>;
  change: (value: NonNullable<Theme["character"]>) => void;
}) {
  return (
    <div className="buddyPicker" role="group" aria-label="Choose mascot">
      {character.options.map((v) => (
        <button key={v} aria-pressed={v === value} onClick={() => change(v)}>
          <span className="buddyArt">
            {v === "Off" ? <span /> : <Mascot look={v} mini />}
          </span>
          <span>
            {v === "Phones" ? "Headphones" : v === "Off" ? "No mascot" : v}
            {v === value && <Check />}
          </span>
        </button>
      ))}
    </div>
  );
}
const skins = [
  { skin: "Butter", accent: "butter", paper: "cream" },
  { skin: "Mixtape", accent: "lilac", paper: "rose" },
  { skin: "Paper", accent: "butter", paper: "white" },
  { skin: "Carbon", accent: "butter", paper: "white" },
] as const;
const panels = ["Style", "Mascot", "Layout", "Stickers"] as const;
const panelIcons = [Palette, Smile, LayoutTemplate, StickerIcon];
export function Studio({
  data,
  settings,
  busy,
  browse,
  preview: set,
  advanced,
  t,
  dirty,
  reset,
}: Actions & {
  browse: () => void;
  advanced: () => void;
  t: Theme;
  preview: (theme: Theme) => void;
  dirty: boolean;
  reset: () => void;
}) {
  const storageKey =
    "studioSection." + JSON.stringify(data.storageHandle ?? data.handle);
  const [panel, change] = useState<(typeof panels)[number]>("Style");
  useEffect(
    () => change(loadView(storageKey, z.enum(panels)) ?? "Style"),
    [storageKey],
  );
  function choices<K extends "density" | "type" | "layout">(
    key: K,
    label: string,
    options: [Theme[K], string][],
  ) {
    return (
      <fieldset className="studioChoices">
        <legend>{label}</legend>
        <div>
          {options.map(([value, name]) => (
            <button
              key={value}
              aria-pressed={(t[key] ?? "none") === value}
              onClick={() =>
                set({
                  ...t,
                  [key]: value,
                  ...(key === "layout"
                    ? {
                        canvas: undefined,
                        panels: t.panels
                          ? {
                              ...t.panels,
                              library: value === "wide" ? 14 : 19,
                              tools: value === "wide" ? 19 : 25,
                            }
                          : undefined,
                      }
                    : {}),
                })
              }
            >
              {name}
            </button>
          ))}
        </div>
      </fieldset>
    );
  }
  function palette(
    key: "accent" | "paper",
    label: string,
    colors: Record<string, string>,
  ) {
    const custom = key === "paper" ? t.paperTint : t.tint;
    const customLabel =
      key === "paper" ? "Custom page surface color" : "Custom accent";
    return (
      <fieldset className="pigment" data-palette={key}>
        <legend>{label}</legend>
        <div>
          {Object.entries(colors).map(([value, color]) => {
            const picked = t[key] === value && !custom;
            return (
              <button
                key={value}
                title={value}
                aria-label={label + " " + value}
                aria-pressed={picked}
                style={{ background: color }}
                onClick={() =>
                  set({
                    ...t,
                    [key]: value,
                    ...(key === "accent"
                      ? { tint: undefined }
                      : { paperTint: undefined }),
                  })
                }
              >
                {picked && <Check />}
              </button>
            );
          })}
          <label
            className="tintPicker"
            title={customLabel}
            style={
              custom
                ? {
                    background:
                      "color-mix(in srgb, " +
                      custom +
                      (key === "paper" ? " 22%" : " 58%") +
                      ", white)",
                    outline: "2px solid var(--ink)",
                    outlineOffset: 1,
                  }
                : undefined
            }
          >
            <Pipette />
            <input
              type="color"
              aria-label={customLabel}
              value={
                custom ??
                (key === "paper" ? papers[t.paper] : accents[t.accent])
              }
              onChange={(e) =>
                set({
                  ...t,
                  [key === "paper" ? "paperTint" : "tint"]: e.target.value,
                })
              }
            />
          </label>
        </div>
      </fieldset>
    );
  }
  return (
    <div className="space studioPanel" id="studioControls" tabIndex={-1}>
      <div className="studioBar">
        <div className="studioHead">
          <h1>Studio</h1>
          <button
            className="jumpPreview"
            aria-label="Preview style"
            title="Preview style"
            onClick={() => {
              const target = document.getElementById("readerPreview");
              target?.scrollIntoView({ block: "start" });
              target?.focus({ preventScroll: true });
            }}
          >
            <Eye aria-hidden />
            {!dirty && <span>Preview</span>}
          </button>

          {dirty && (
            <>
              <button
                className="undoStyle"
                title="Discard changes"
                aria-label="Discard changes"
                disabled={busy}
                onClick={reset}
              >
                <RotateCcw />
              </button>
              <button
                className="primary"
                title="Apply across Unfeed"
                disabled={busy}
                onClick={() =>
                  settings({ theme: t }, "Theme applied across Unfeed")
                }
              >
                {busy ? "Saving…" : "Apply"}
              </button>
            </>
          )}
        </div>
        <div className="studioTabs" role="group" aria-label="Customize Unfeed">
          {panels.map((name, i) => {
            const Icon = panelIcons[i];
            return (
              <button
                key={name}
                aria-pressed={panel === name}
                onClick={() => {
                  change(name);
                  document.querySelector(".studioPanel")?.scrollTo(0, 0);
                  if (window.matchMedia("(max-width:740px)").matches)
                    window.scrollTo({ top: 0, behavior: "instant" });
                  storeView(storageKey, name);
                }}
              >
                <Icon />
                {name}
              </button>
            );
          })}
        </div>
      </div>
      <div className="tuneSection" hidden={panel !== "Style"}>
        <DarkMode />
        <div className="lookTiles">
          {skins.map((l) => (
            <button
              key={l.skin}
              aria-pressed={(t.skin ?? "Butter") === l.skin}
              data-look={l.skin}
              onClick={() =>
                set({ ...t, ...l, tint: undefined, paperTint: undefined })
              }
            >
              <span>{l.skin}</span>
              <i className="styleMini" aria-hidden>
                <i />
                <i />
                <i />
              </i>
              {(t.skin ?? "Butter") === l.skin && <Check />}
            </button>
          ))}
        </div>
        {palette("accent", "Accent", accents)}
        {palette("paper", "Page surfaces", papers)}
        {choices("type", "Post font", [
          ["sans", "Sans"],
          ["serif", "Serif"],
        ])}
        {choices("density", "Spacing", [
          ["airy", "Airy"],
          ["compact", "Compact"],
        ])}
        <div className="styleReset">
          <button
            onClick={() =>
              set({
                ...original,
                decals: t.decals,
                character: t.character,
                mascot: t.mascot,
              })
            }
          >
            Reset style
          </button>
        </div>
      </div>
      <div className="tuneSection" hidden={panel !== "Layout"}>
        {t.canvas ? (
          <button onClick={() => set({ ...t, canvas: undefined })}>
            Restore standard layout
          </button>
        ) : (
          <>
            {choices("layout", "Feed layout", [
              ["classic", "List"],
              ["wide", "Wide"],
              ["masonry", "Grid"],
            ])}
            <LayoutControls theme={t} change={set} />
          </>
        )}
        <button className="advancedOpen" onClick={advanced}>
          Advanced layout ↗
        </button>
      </div>
      <div className="tuneSection" hidden={panel !== "Mascot"}>
        <Character
          value={t.mascot ? (t.character ?? "Peek") : "Off"}
          change={(character) =>
            set({ ...t, character, mascot: character !== "Off" })
          }
        />
        {t.mascot && (
          <label className="mascotScale">
            Mascot height <span>{t.mascotHeight ?? 310}px</span>
            <input
              type="range"
              aria-label="Mascot height"
              min={120}
              max={420}
              value={t.mascotHeight ?? 310}
              onChange={(e) =>
                set({ ...t, mascotHeight: Number(e.target.value) })
              }
            />
          </label>
        )}
      </div>
      <div className="tuneSection" hidden={panel !== "Stickers"}>
        <Tray t={t} set={set} owned={data.prefs.stickers} browse={browse} />
      </div>
    </div>
  );
}
export function People({
  data,
  act,
  go,
  findFriends,
}: Actions & { findFriends?: () => void }) {
  const interests = data.prefs.publicTopics ?? [];
  const score = (tags: string[]) =>
    tags.filter((t) =>
      interests.some((i) => i.toLowerCase() === t.toLowerCase()),
    ).length;
  const people = [...data.people].sort(
    (a, b) => score(b.topics) - score(a.topics),
  );
  return (
    <div className="space">
      <h1>People</h1>
      <p>
        {people.length
          ? "Find curators by the interests they chose to share."
          : "No other profiles listed yet."}{" "}
        {data.handle && <a href="/?view=Profile">Manage your visibility ↗</a>}
      </p>
      {data.handle && findFriends && (
        <button className="primary" onClick={findFriends}>
          Find friends & chat
        </button>
      )}
      {people.map((p) => (
        <section key={p.handle} className="person">
          <div className="curatorIdentity">
            <Portrait card={p.card} handle={p.handle} />
            <div>
              {p.card?.name && <strong>{p.card.name}</strong>}
              <span>@{p.handle}</span>
            </div>
          </div>
          {p.card?.bio && <p>{p.card.bio}</p>}
          <p>{p.topics.join(" · ")}</p>
          {p.mode !== "block" &&
            data.algos
              .filter((a) => a.public && a.curator === p.handle)
              .map((a) => (
                <button key={a.id} onClick={() => go("Feed", a.id)}>
                  {a.config.name} ↗
                </button>
              ))}
          <div className="tools">
            {p.mode !== "block" && (
              <button
                onClick={() =>
                  act({
                    op: "connect",
                    handle: p.handle,
                    mode: p.mode === "follow" ? "off" : "follow",
                  })
                }
              >
                {p.mode === "follow" ? "Unfollow" : "Follow"}
              </button>
            )}
            <button
              onClick={() => {
                if (
                  p.mode !== "block" &&
                  data.handle &&
                  !confirm(
                    "Block @" +
                      p.handle +
                      "? If you’re friends, this deletes the chat and blend for both of you.",
                  )
                )
                  return;
                act({
                  op: "connect",
                  handle: p.handle,
                  mode: p.mode === "block" ? "off" : "block",
                });
              }}
            >
              {p.mode === "block" ? "Unblock" : "Block"}
            </button>
            <button
              onClick={() => {
                const reason = prompt("What should we review?");
                if (reason)
                  act(
                    { op: "report", id: "@" + p.handle, reason },
                    "Report received",
                  );
              }}
            >
              Report
            </button>
          </div>
        </section>
      ))}
    </div>
  );
}
export function Profile({
  data,
  settings,
  go,
  busy,
  onSaved,
}: Actions & {
  onSaved: (values: Pick<State, "prefs" | "card" | "handle">) => void;
}) {
  return (
    <div className="space profilePage">
      {!data.handle && (
        <div className="profileTitle">
          <h1>Guest profile</h1>
          <a className="privacyLink" href="/privacy">
            Privacy
          </a>
        </div>
      )}
      {!data.handle ? (
        <>
          <p>
            Guest data stays tied to this browser. Create an account to take it
            with you.
          </p>
          <div className="tools">
            <button className="primary" onClick={() => go("Join")}>
              Create account
            </button>
            <button onClick={() => go("Login")}>Sign in</button>
          </div>
        </>
      ) : (
        <ProfileEditor
          data={data}
          handle={data.handle}
          onSaved={onSaved}
          busy={busy}
        />
      )}
      <div className="profileExtras">
        <h3>Your feeds</h3>
        {data.algos
          .filter((a) => a.mine && a.public)
          .map((a) => (
            <a className="profileFeed" key={a.id} href={"/?feed=" + a.id}>
              {a.config.name} ↗
            </a>
          ))}
        <button onClick={() => go("My feeds")}>View my library</button>
        <h3>Personalization</h3>
        <p>{data.prefs.interests.join(" · ") || "No preferred topics yet"}</p>
        <div className="tools">
          <button onClick={() => go("Setup")}>Edit interests</button>
          <button
            onClick={() =>
              settings({ paused: !data.prefs.paused }, "Preferences saved")
            }
          >
            {data.prefs.paused ? "Resume" : "Pause"} personalization
          </button>
        </div>
      </div>
    </div>
  );
}
