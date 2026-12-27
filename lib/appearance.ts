import type { Theme } from "./model";

export const accents = {
  butter: "#ffef90",
  pink: "#ffc5c5",
  lilac: "#e4d5ff",
  lime: "#def39c",
  sky: "#cbe7ff",
} as const;
export const papers = {
  cream: "#fffdf5",
  white: "#ffffff",
  mint: "#effaf2",
  rose: "#fff2f2",
} as const;

// Carbon used to cache a charcoal surround even with Dark mode off.
// Normalize existing device palettes before the first paint as well as on apply.
const carbonCanvas = "#efeeec";

function tint(color: string, amount: number) {
  return (
    "#" +
    [1, 3, 5]
      .map((i) =>
        Math.round(255 + (parseInt(color.slice(i, i + 2), 16) - 255) * amount)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

// Only cache display colors on this device. Never store a profile or feed recipe here.
export function appearance(theme?: Theme) {
  const skin = theme?.skin ?? "Butter";
  const accent = theme?.tint
    ? tint(theme.tint, 0.58)
    : accents[theme?.accent ?? "butter"];
  const paper = theme?.paperTint
    ? tint(theme.paperTint, 0.22)
    : papers[theme?.paper ?? "cream"];
  const canvas =
    skin === "Carbon"
      ? carbonCanvas
      : skin === "Paper"
        ? "#f6f5f0"
        : skin === "Mixtape"
          ? tint(accent, 0.45)
          : accent;
  return [skin, accent, paper, canvas].join(":");
}
const key = "unfeed.palette.v1";
// The device's light preference must never travel with a shared feed or Studio draft.
const modeKey = "unfeed.dark.v1";
export const isDark = () => document.documentElement.dataset.mode === "pitch";
export function toggleDark() {
  const dark = !isDark();
  const root = document.documentElement;
  root.dataset.mode = dark ? "pitch" : "light";
  const bar = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (bar)
    bar.content = dark
      ? "#000000"
      : root.style.getPropertyValue("--page-canvas") || accents.butter;
  try {
    localStorage.setItem(modeKey, dark ? "1" : "0");
  } catch {
    // Still usable for the current page with storage disabled.
  }
}

export function applyAppearance(value: string) {
  if (!/^(Butter|Carbon|Mixtape|Paper)(:#[0-9a-f]{6}){3}$/i.test(value)) return;
  const [skin, accent, paper, storedCanvas] = value.split(":");
  const canvas = skin === "Carbon" ? carbonCanvas : storedCanvas;
  const root = document.documentElement;
  root.dataset.siteSkin = skin;
  root.dataset.butterAccent = String(accent === accents.butter);
  root.style.setProperty("--site-accent", accent);
  root.style.setProperty("--site-paper", paper);
  root.style.setProperty("--page-canvas", canvas);
  const bar = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (bar) bar.content = isDark() ? "#000000" : canvas;
}
export function saveAppearance(value: string) {
  try {
    if (localStorage.getItem(key) !== value) localStorage.setItem(key, value);
  } catch {}
}
export function resetAppearance() {
  try {
    localStorage.removeItem(key);
  } catch {}
}

// Run before paint on every route, including pages without the React reader.
// A mode change in another tab must not overwrite an in-progress Studio preview.
export const paintBeforeHydration = `(function(){
var r=document.documentElement;
function bar(){
var meta=document.querySelector('meta[name="theme-color"]');
if(!meta){
  meta=document.createElement("meta");
  meta.name="theme-color";
  document.head.appendChild(meta);
}
meta.content=r.dataset.mode==="pitch"?"#000000":r.style.getPropertyValue("--page-canvas")||"${accents.butter}";
}
function mode(){try{
r.dataset.mode=localStorage.getItem("${modeKey}")==="1"?"pitch":"light";
}catch{}}
function paint(){try{
var v=localStorage.getItem("${key}")||"${appearance()}";
if(!/^(Butter|Carbon|Mixtape|Paper)(:#[0-9a-f]{6}){3}$/i.test(v))return;
var p=v.split(":");
r.dataset.siteSkin=p[0];
r.dataset.butterAccent=String(p[1]==="${accents.butter}");
r.style.setProperty("--site-accent",p[1]);
r.style.setProperty("--site-paper",p[2]);
r.style.setProperty("--page-canvas",p[0]==="Carbon"?"${carbonCanvas}":p[3]);
}catch{}}
mode();paint();bar();

function update(){mode();if(!document.querySelector(".shell"))paint();bar()}
addEventListener("pageshow",function(e){if(e.persisted)update()});
addEventListener("storage",function(e){if(e.key===null||e.key==="${key}"||e.key==="${modeKey}")update()});
})();`;
