import { useRef, type CSSProperties, type ReactNode } from "react";
import {
  Clock3,
  Heart,
  Minus,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
  X,
} from "lucide-react";
import { sharesOf, withShare } from "../lib/mix-shares";
import { signals } from "../lib/model";
import type { Tuning } from "../lib/tuning";
import type { Source } from "../lib/platforms";
import { Brand } from "./source-picker";

export const signalStyle = [
  [Target, "Topic match", "Posts that fit your interests", "#ff85ac"],
  [Clock3, "Freshness", "Recently published posts", "#80dce8"],
  [
    Heart,
    "Personal taste",
    "Posts like the ones you’ve liked or saved",
    "#bba2fa",
  ],
  [Sparkles, "Quality", "More detail, less repetition and spam", "#ffcf59"],
  [
    TrendingUp,
    "Popularity",
    "High engagement relative to similar posts",
    "#abdc85",
  ],
] as const;

export function Fader({
  label,
  value,
  set,
  min = 0,
  max = 100,
  color = "#ffcf59",
  description,
  disabled = false,
}: {
  label: string;
  value: number;
  set: (v: number) => void;
  min?: number;
  max?: number;
  color?: string;
  description?: string;
  disabled?: boolean;
}) {
  const position = (v: number) => (100 * (v - min)) / (max - min) + "%";
  const start = min < 0 ? 0 : min;
  return (
    <input
      className="algoFader"
      type="range"
      min={min}
      max={max}
      value={value}
      style={
        {
          "--pigment": color,
          "--start": position(Math.min(start, value)),
          "--end": position(Math.max(start, value)),
        } as CSSProperties
      }
      aria-label={label}
      aria-valuetext={description}
      disabled={disabled}
      onChange={(e) => set(e.currentTarget.valueAsNumber)}
    />
  );
}

export function Dial({
  label,
  hint,
  output,
  ...options
}: Parameters<typeof Fader>[0] & { hint: ReactNode; output: string }) {
  return (
    <div className="algoDial">
      <div className="algoLine">
        <b>{label}</b>
        <output>{output}</output>
      </div>
      <p>{hint}</p>
      <Fader label={label} description={output} {...options} />
    </div>
  );
}

export function SignalMixer({
  weights,
  change,
  compact = false,
  disabled = false,
}: {
  weights: Tuning["weights"];
  change: (weights: Tuning["weights"]) => void;
  compact?: boolean;
  disabled?: boolean;
}) {
  const shares = sharesOf(weights);
  // Reuse the starting proportions throughout a drag. Rounding each frame
  // independently would lose small signals when the thumb moves back.
  const last = useRef<{
    basis: typeof weights;
    index: number;
    output: typeof weights;
  } | null>(null);
  return (
    <>
      {!compact && (
        <div className="algoStrip" aria-hidden>
          {signalStyle.map(
            ([, label, , color], i) =>
              shares[i] > 0 && (
                <span
                  key={label}
                  style={{ flex: shares[i], backgroundColor: color }}
                />
              ),
          )}
        </div>
      )}
      {signalStyle.map(([Icon, name, hint, color], i) => {
        const label = compact ? signals[i] : name;
        const share = shares[i] + "%";
        return (
          <div
            key={label}
            className="algoSignal"
            title={compact ? hint : undefined}
          >
            <span className="algoStamp" style={{ backgroundColor: color }}>
              <Icon aria-hidden />
            </span>
            <div>
              <div className="algoLine">
                <b>{label}</b>
                <output>{share}</output>
              </div>
              {!compact && <p>{hint}</p>}
              <Fader
                label={label}
                disabled={disabled}
                color={color}
                value={shares[i]}
                description={share + " of the mix"}
                set={(v) => {
                  const prior = last.current;
                  const basis =
                    prior?.index === i && prior.output === weights
                      ? prior.basis
                      : weights;
                  const output = withShare(basis, i, v);
                  last.current = { basis, index: i, output };
                  change(output);
                }}
              />
            </div>
          </div>
        );
      })}
    </>
  );
}

export function Preference({
  name,
  source,
  points,
  change,
  remove,
}: {
  name: string;
  source?: Source;
  points: number;
  change: (v: number) => void;
  remove?: () => void;
}) {
  const magnitude = Math.abs(points) || 10;
  const strength =
    magnitude <= 6 ? "Gentle" : magnitude <= 13 ? "Moderate" : "Strong";
  return (
    <div className="algoBias">
      <div className="algoLine">
        <b>
          {source && <Brand s={source} />}
          <span dir="auto">{name}</span>
        </b>
        <div className="algoChoices" role="group" aria-label={name}>
          {(["Less", "Neutral", "More"] as const).map((label, i) => (
            <button
              key={label}
              aria-label={name + " " + label.toLowerCase()}
              aria-pressed={Math.sign(points) === i - 1}
              onClick={() => change((i - 1) * magnitude)}
            >
              {i === 0 ? <Minus /> : i === 2 ? <Plus /> : null}
              {label}
            </button>
          ))}
        </div>
        {remove && (
          <button
            className="algoRemove"
            onClick={remove}
            aria-label={"Remove " + name}
          >
            <X />
          </button>
        )}
      </div>
      {!!points && (
        <div className="algoFine">
          <Fader
            label={name + " strength"}
            min={1}
            max={20}
            value={magnitude}
            description={strength + ", " + magnitude + " out of 20"}
            color={points > 0 ? "#abdc85" : "#ff85ac"}
            set={(v) => change(Math.sign(points) * v)}
          />
          <output title={(points > 0 ? "+" : "") + points + " points"}>
            {strength}
          </output>
        </div>
      )}
    </div>
  );
}

export function CreatorLimit({
  limit,
  change,
}: {
  limit: number;
  change: (n: number) => void;
}) {
  return (
    <div className="algoLimit">
      <div className="algoLine">
        <b>Posts per creator</b>
        <output>{limit === 20 ? "No limit" : limit + " of 20"}</output>
      </div>
      <p>
        {limit === 20
          ? "One creator can fill all 20 spots."
          : "Up to " +
            limit +
            " posts from the same creator in every group of 20."}
      </p>
      <div className="algoSlots" aria-hidden>
        {Array.from({ length: 20 }, (_, i) => (
          <i data-on={i < limit} key={i} />
        ))}
      </div>
      <Fader
        label="Creator limit"
        min={1}
        max={20}
        value={limit}
        color="#bba2fa"
        description={limit === 20 ? "No limit" : limit + " posts per 20"}
        set={change}
      />
      <div className="algoLine">
        <small>One per creator</small>
        <small>No limit</small>
      </div>
      {limit < 20 && <p>With too few creators, you may see fewer posts.</p>}
    </div>
  );
}
