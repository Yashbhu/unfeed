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
      ? "#232222"
      : skin === "Paper"
        ? "#f6f5f0"
        : skin === "Mixtape"
          ? tint(accent, 0.45)
          : accent;
  return [skin, accent, paper, canvas].join(":");
}
const key = "unfeed.palette.v1";
export function applyAppearance(value: string) {
  if (!/^(Butter|Carbon|Mixtape|Paper)(:#[0-9a-f]{6}){3}$/i.test(value)) return;
  const [skin, accent, paper, canvas] = value.split(":");
  const root = document.documentElement;
  root.dataset.siteSkin = skin;
  root.style.setProperty("--site-accent", accent);
  root.style.setProperty("--site-paper", paper);
  root.style.setProperty("--page-canvas", canvas);
  const bar = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (bar) bar.content = canvas;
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

// Static pages can paint the last applied palette before hydration. The script
// contains no interpolated user input, only a fixed key and a color validator.
export const paintBeforeHydration = `(function(){
function paint(){try{
var v=localStorage.getItem("${key}")||"${appearance()}";
if(!/^(Butter|Carbon|Mixtape|Paper)(:#[0-9a-f]{6}){3}$/i.test(v))return;
var p=v.split(":"),r=document.documentElement;
r.dataset.siteSkin=p[0];
r.style.setProperty("--site-accent",p[1]);
r.style.setProperty("--site-paper",p[2]);
r.style.setProperty("--page-canvas",p[3]);
var bar=document.querySelector('meta[name="theme-color"]');
if(bar)bar.content=p[3]
}catch{}}
paint();
function update(){if(!document.querySelector(".shell"))paint()}
addEventListener("pageshow",function(e){if(e.persisted)update()});
addEventListener("storage",function(e){if(e.key==="${key}")update()});
})();`;
