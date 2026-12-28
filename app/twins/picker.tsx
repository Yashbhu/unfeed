import { useRef, useState } from "react";
import {
  Atom,
  Bike,
  BookOpen,
  Camera,
  Cat,
  Check,
  ChessKnight,
  Clapperboard,
  Coffee,
  Cpu,
  Disc3,
  Dumbbell,
  Flame,
  Gamepad2,
  Gem,
  Globe2,
  Guitar,
  Headphones,
  Heart,
  Laugh,
  Leaf,
  Music2,
  Palette,
  Pencil,
  Pizza,
  Plane,
  Plus,
  Rocket,
  Shirt,
  Shuffle,
  Sparkles,
  Tv,
  Utensils,
  Volleyball,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  clean,
  family,
  keyOf,
  kinds,
  suggestions,
  validTopic,
  type Taste,
} from "../../lib/twins";

const icons: Record<string, LucideIcon> = {
  Music: Headphones,
  Movies: Clapperboard,
  Gaming: Gamepad2,
  Books: BookOpen,
  Anime: Cat,
  Tech: Cpu,
  Travel: Plane,
  Art: Palette,
  Food: Pizza,
  Football: Volleyball,
  Fashion: Shirt,
  Chess: ChessKnight,
  "Indie rock": Disc3,
  Horror: Flame,
  AI: Sparkles,
  Cricket: Volleyball,
  Coffee,
  Manga: BookOpen,
  Fitness: Dumbbell,
  Jazz: Music2,
  Design: Gem,
  F1: Zap,
  Photography: Camera,
  Space: Rocket,
  Coding: Cpu,
  Hiking: Bike,
  "K-pop": Heart,
  "Indie games": Gamepad2,
  Poetry: Pencil,
  Cooking: Utensils,
  Science: Atom,
  Cinema: Tv,
  Guitar,
  Basketball: Globe2,
  Memes: Laugh,
  Nature: Leaf,
};
export function Picker({
  picks,
  setPicks,
  friend,
  submit,
}: {
  picks: string[];
  setPicks: (tags: string[]) => void;
  friend?: Taste;
  submit: (topics: string[]) => void;
}) {
  const [text, setText] = useState("");
  const [hint, setHint] = useState("");
  const [page, turn] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const selected = (tag: string) => picks.find((p) => keyOf(p) === keyOf(tag));
  const full = picks.length === 3;
  function add(input: string, reveal = false) {
    const topic = clean(input);
    if (!validTopic(topic))
      return setHint("Try a short interest like chess, music or sci-fi.");
    if (selected(topic)) return setHint("You picked that one already.");
    if (full) return setHint("Remove a pick to swap it for another.");
    const next = [...picks, topic];
    setPicks(next);
    setText("");
    setHint("");
    if (reveal && next.length === 3) submit(next);
  }
  function toggle(tag: string) {
    if (selected(tag)) {
      setPicks(picks.filter((t) => keyOf(tag) !== keyOf(t)));
      setHint("");
    } else add(tag);
  }
  const shown = suggestions[page];
  const sticky = picks.filter((t) => !shown.some((s) => keyOf(s) === keyOf(t)));
  const tags = [
    ...sticky,
    ...shown.filter((t) => !selected(t)).slice(0, 12 - picks.length),
  ];
  // Keep original chip positions when toggling, including a pick from a previous page.
  const visible = [
    ...sticky,
    ...shown.filter((t) => selected(t) || tags.includes(t)),
  ];
  return (
    <div className="ttPicker">
      <div className="ttPickHead">
        <h2 id="ttPick">
          Your interests <span aria-live="polite">{picks.length} / 3</span>
        </h2>
        <button
          type="button"
          className="ttQuiet"
          onClick={() => {
            turn((page + 1) % suggestions.length);
            setHint("");
          }}
        >
          <Shuffle /> Shuffle
        </button>
      </div>
      <div className="ttTags" role="group" aria-labelledby="ttPick">
        {visible.map((tag) => {
          const picked = !!selected(tag);
          const Icon = Object.hasOwn(icons, tag) ? icons[tag] : Sparkles;
          return (
            <button
              key={tag}
              type="button"
              aria-pressed={picked}
              data-wide={tag.length > 9}
              data-long={tag.length > 16}
              onClick={() => toggle(tag)}
              style={
                { "--chip": kinds[family(tag)].color } as React.CSSProperties
              }
            >
              {picked ? <Check /> : <Icon />}
              <span>{tag}</span>
            </button>
          );
        })}
      </div>
      {!full && (
        <form
          className="ttCustom"
          onSubmit={(e) => {
            e.preventDefault();
            add(text);
          }}
        >
          <input
            aria-label="Add your own interest"
            ref={field}
            type="text"
            maxLength={24}
            value={text}
            autoComplete="off"
            placeholder="Add your own interest"
            onChange={(e) => {
              setText(e.target.value);
              setHint("");
            }}
          />
          <button
            type="submit"
            aria-label="Add interest"
            disabled={!text.trim()}
          >
            <Plus />
          </button>
        </form>
      )}
      {hint && (
        <p className="ttHint" role="alert">
          {hint}
        </p>
      )}
      <button
        type="button"
        className="ttMain"
        data-ready={full}
        onClick={() => {
          if (full) return submit(picks);
          if (text.trim()) return add(text, true);
          setHint(
            picks.length === 2
              ? "Pick one more interest."
              : picks.length
                ? "Pick two more interests."
                : "Choose three interests first.",
          );
          field.current?.focus();
        }}
      >
        <Sparkles />
        {friend ? "Reveal our match" : "Make my card"}
      </button>
    </div>
  );
}
