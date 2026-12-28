import {
  Atom,
  Bike,
  BookOpen,
  Camera,
  Coffee,
  Cpu,
  Disc3,
  Dumbbell,
  Flame,
  Gamepad2,
  Gem,
  Globe2,
  Guitar,
  Heart,
  Laugh,
  Leaf,
  Music2,
  Pencil,
  Rocket,
  Sparkles,
  Tv,
  Utensils,
  Volleyball,
  Zap,
  Tickets,
  Cat,
  Bot,
  CakeSlice,
  Palette,
  TvMinimal,
  TentTree,
  Footprints,
  Swords,
  CodeXml,
  Headphones,
  Flower2,
  Paintbrush,
  MonitorPlay,
  Orbit,
  Landmark,
  PawPrint,
  NotebookPen,
  KeyboardMusic,
  Trophy,
  PenLine,
  Tent,
  Clapperboard,
  PartyPopper,
  Smartphone,
  Sprout,
  Film,
  Scissors,
  Mountain,
  Terminal,
  Car,
  Dog,
  Mic,
  Waves,
  Hammer,
  Droplets,
  type LucideIcon,
} from "lucide-react";
import { family, kinds, keyOf } from "../../lib/twins";
const icons: Record<string, LucideIcon> = {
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
  Concerts: Tickets,
  Albums: Disc3,
  Sitcoms: TvMinimal,
  Skating: Zap,
  Painting: Palette,
  Vinyl: Disc3,
  Cats: Cat,
  Robotics: Bot,
  Baking: CakeSlice,
  Outdoors: TentTree,
  Running: Footprints,
  RPGs: Swords,
  "Open source": CodeXml,
  "Hip hop": Headphones,
  Cycling: Bike,
  Yoga: Flower2,
  Skincare: Droplets,
  Makeup: Paintbrush,
  Esports: MonitorPlay,
  "Sci-fi": Orbit,
  Architecture: Landmark,
  Wildlife: PawPrint,
  Comics: NotebookPen,
  Piano: KeyboardMusic,
  Tennis: Trophy,
  Writing: PenLine,
  Camping: Tent,
  Startups: Rocket,
  Thrillers: Clapperboard,
  Dance: PartyPopper,
  Rock: Guitar,
  Gadgets: Smartphone,
  Gardening: Sprout,
  "Formula 1": Zap,
  Animation: Film,
  Crafts: Scissors,
  Climbing: Mountain,
  Linux: Terminal,
  "K-drama": Tv,
  Techno: Headphones,
  Cars: Car,
  Dogs: Dog,
  Physics: Atom,
  Drawing: Pencil,
  Podcasts: Mic,
  Surfing: Waves,
  Sneakers: Footprints,
  DIY: Hammer,
};

// One illustration per key, reused in the three windows on the machine.
const drawings = {
  music: (
    <>
      <path
        fill="#c6a9ff"
        d="M5 22v-5a15 15 0 0 1 30 0v5h-4v-5a11 11 0 1 0-22 0v5Z"
      />
      <rect x="2" y="18" width="10" height="16" rx="4" fill="#c6a9ff" />
      <rect x="28" y="18" width="10" height="16" rx="4" fill="#c6a9ff" />
      <path d="M12 19v14m16-14v14" strokeWidth="4" />
      <path d="M6 22v5m28-5v5" stroke="#fff" />
    </>
  ),
  movies: (
    <g transform="rotate(-8 20 20)">
      <path d="M4 11h32v24H4z" fill="#ffa0ba" />
      <path d="M4 10 36 4v7L4 17zM4 17h32v6H4z" fill="#fff9df" />
      <path d="m10 10-3 6m13-8-4 6m14-8-4 6m-15 5 4 6m6-6 4 6m6-6 4 6M10 29h14" />
    </g>
  ),
  gaming: (
    <>
      <path
        d="M10 11c6-2 13 2 19 0 6-1 9 12 9 19 0 5-5 7-9 2l-4-5H15l-5 5c-4 5-9 3-8-4 1-8 3-16 8-17Z"
        fill="#9de0fb"
      />
      <path d="M9 19h7m-3.5-3.5v7" strokeWidth="3.4" />
      <circle cx="26" cy="21" r="2.1" fill="#ff9ecc" />
      <circle cx="31" cy="16" r="2.1" fill="#ffdf3e" />
    </>
  ),
  books: (
    <g transform="rotate(-10 20 20)">
      <path d="M7 7 31 4l3 23L9 32Q4 33 4 27V12Q4 8 7 7Z" fill="#ff966e" />
      <path d="M8 25 34 22v10L9 35c-6 1-7-9-1-10Z" fill="#fff9dd" />
      <path d="M13 13l11-1M11 30l9-1m14-3-6 1" />
      <path fill="#ffda38" d="M22 24v12l4-3 4 2V23Z" />
    </g>
  ),
  anime: (
    <>
      <path
        d="m5 17 2-13 9 7q5-1 9 0l9-7 2 15c6 20-37 23-31-2Z"
        fill="#ffadcd"
      />
      <path d="M13 19v3m14-3v3m-12 4q2 4 5 0 3 4 5 0M1 22l5 1m-4 5 5-1m32-5-5 1m4 5-5-1" />
    </>
  ),
  tech: (
    <g transform="rotate(6 20 20)">
      <rect x="4" y="4" width="32" height="25" rx="5" fill="#c4abff" />
      <rect x="8" y="8" width="24" height="16" rx="3" fill="#bafea1" />
      <path d="M15 13v3m10-3v3m-8 3q3 3 6 0M14 29l-2 6h16l-2-6M9 35h22" />
    </g>
  ),
  travel: (
    <g transform="rotate(-9 20 20)">
      <path
        d="M5 9q3-2 5-1l11 5 10-8q9-4 5 5l-9 9 4 14-4 3-7-11-8 5-1 6-3 1-3-6-3-5 3-2 5 1 5-6L4 12Z"
        fill="#76e3d6"
      />
      <path d="m25 15 5-4" stroke="#fff" />
    </g>
  ),
  art: (
    <>
      <path
        d="M20 4C0 4-4 34 18 36c10 1 2-9 9-10C43 24 39 3 20 4Z"
        fill="#ffda81"
      />
      <circle cx="11" cy="19" r="3" fill="#ff839f" />
      <circle cx="19" cy="12" r="3" fill="#bba0ff" />
      <circle cx="28" cy="15" r="3" fill="#83e4e4" />
      <circle cx="16" cy="28" r="2.5" fill="#fff" />
    </>
  ),
  food: (
    <g transform="rotate(14 20 20)">
      <path d="m4 10 16 27L36 9Q19-2 4 10Z" fill="#ffdf4a" />
      <path
        d="M8 13Q0 15 4 8 21-3 36 7c5 4 0 8-4 6-8-5-17-4-24 0Z"
        fill="#ffac6a"
      />
      <circle cx="15" cy="16" r="3" fill="#ff7864" />
      <circle cx="24" cy="21" r="3" fill="#ff7864" />
      <path d="M19 25v1m6-13 1 1" />
    </g>
  ),
  football: (
    <>
      <circle cx="20" cy="20" r="17" fill="#fff9ee" />
      <path d="m20 12 8 6-3 9H15l-3-9Z" fill="#29262b" />
      <path d="M15 27l-4 7m14-7 4 7m-9-22V4m-8 14-8-2m24 2 8-2" />
      <path
        d="m4 15 3-5v9Zm32 0-3-5v9ZM16 4h8l-4 3Zm-6 29 5-1-1 3Zm20 0-5-1 1 3Z"
        fill="#181519"
      />
    </>
  ),
  fashion: (
    <g transform="rotate(8 20 20)">
      <path d="M13 4q7 9 14 0l11 7-5 9-4-2v17H11V18l-4 2-5-9Z" fill="#ff93b2" />
      <path d="M14 6q6 13 12 0" />
      <path
        fill="#fff9dd"
        d="M20 26c-13-8-3-12 0-7 3-5 13-1 0 7Z"
        strokeWidth="1.7"
      />
    </g>
  ),
  chess: (
    <>
      <path
        fill="#d5bbff"
        d="m9 8 6 3 4-8 4 8 6-4c1 7-1 10-4 13l3 11H11l4-11Q9 15 9 8Z"
      />
      <rect x="7" y="30" width="25" height="6" rx="2" fill="#b69aec" />
      <path d="M12 20h15" />
      <circle cx="19" cy="14" r="2" fill="#fff" />
    </>
  ),
};
export function TopicIcon({ tag }: { tag: string }) {
  const name = keyOf(tag);
  if (Object.hasOwn(drawings, name))
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 40 40"
        fill="none"
        stroke="#19171a"
        strokeWidth="2.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {drawings[name as keyof typeof drawings]}
      </svg>
    );
  const key = Object.keys(icons).find((k) => keyOf(k) === name);
  if (!key) {
    const initials = name
      .split(" ")
      .slice(0, 2)
      .map((word) => Array.from(word)[0])
      .join("")
      .toUpperCase();
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle
          cx="20"
          cy="20"
          r="17"
          fill={kinds[family(tag)].accent}
          stroke="#19171a"
        />
        <text
          x="20"
          y="26"
          stroke="none"
          fill="#19171a"
          fontSize="16"
          fontWeight="900"
          textAnchor="middle"
        >
          {initials}
        </text>
      </svg>
    );
  }
  const Icon = icons[key];
  return (
    <Icon
      size={40}
      aria-hidden="true"
      color="#19171a"
      fill={kinds[family(tag)].accent}
      strokeWidth={1.9}
    />
  );
}
