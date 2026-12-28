// The quiz is versioned with its links. Keep the scoring independent of the
// changing feed index so that two people opening a result see the same score.
export type Taste = { name: string; picks: string[] };
export const kinds = {
  sound: {
    title: "The Crate Digger",
    color: "#c0a5ff",
    accent: "#ffdf40",
    bio: "You go looking for one song and come back with a whole new genre. Your friends have the playlists to prove it.",
    tags: "Music|Indie rock|Hip hop|Jazz|Guitar|K-pop|Techno|Pop|Vinyl|Radiohead|Rap|Playlists|Concerts|R&B|Rock|Piano|Albums|Metal|Bollywood music",
  },
  screen: {
    title: "The Film Buff",
    color: "#ffabb8",
    accent: "#fff0ab",
    bio: "The credits roll and you’re already looking up the director’s first film. You always have a pick for movie night.",
    tags: "Movies|Anime|Horror|Cinema|Film|Films|K-drama|Sci-fi|Sitcoms|TV|Manga|Documentaries|Thrillers|Animation|Bollywood|Horror movies",
  },
  play: {
    title: "The Side Quester",
    color: "#9de0fb",
    accent: "#ff9dcd",
    bio: "You took one tiny detour and found the best part of the game. Nobody in the group chat has seen that ending yet.",
    tags: "Gaming|Chess|Football|Indie games|Cricket|F1|Sports|Basketball|Esports|Tennis|Games|Speedrunning|RPGs|Formula 1|Soccer|Badminton",
  },
  build: {
    title: "The Tinkerer",
    color: "#bef391",
    accent: "#9dddfd",
    bio: "One open tab for a tutorial, twelve for the project. You’d rather take something apart and see how it works.",
    tags: "Tech|Coding|AI|Open source|Robotics|Startups|Python|Hardware|Engineering|Gadgets|Programming|Science|Space|Physics|Linux|Math|Design systems",
  },
  art: {
    title: "The Daydreamer",
    color: "#ffb589",
    accent: "#d4b3ff",
    bio: "Your camera roll is a mood board. You notice the cover, the typeface and the tiny details everyone else scrolls past.",
    tags: "Art|Books|Photography|Fashion|Design|Poetry|Drawing|Architecture|Writing|Illustration|Dance|Painting|Fiction|Graphic design|Literature|Comics",
  },
  roam: {
    title: "The Wanderer",
    color: "#82e6d2",
    accent: "#ffcf6d",
    bio: "You save little spots on the map long before you buy a ticket. Half your best finds started with a food video.",
    tags: "Travel|Food|Fitness|Cooking|Hiking|Coffee|Cycling|Outdoors|Nature|Running|Street food|Camping|Gym|Yoga|Baking|Cars|Skating|Climbing",
  },
  wild: {
    title: "The Wildcard",
    color: "#ffda66",
    accent: "#ff99ba",
    bio: "Your tabs look like they belong to three different people. Nobody can predict what you’ll send them next.",
    tags: "",
  },
} as const;
export type Kind = keyof typeof kinds;
export function clean(value: string) {
  return value.normalize("NFKC").replace(/\s+/gu, " ").trim();
}
export const keyOf = (s: string) => clean(s).toLowerCase();
const families = new Map<string, Kind>();
for (const key of Object.keys(kinds) as Kind[]) {
  for (const tag of kinds[key].tags.split("|"))
    if (tag) families.set(keyOf(tag), key);
}
export function family(tag: string): Kind {
  const key = keyOf(tag);
  const exact = families.get(key);
  if (exact) return exact;
  for (const word of key.split(" ")) {
    const group = families.get(word);
    if (group) return group;
  }
  return "wild";
}
export function persona(picks: string[]): Kind {
  const groups = picks.map(family);
  // First pick breaks a tie. An unfamiliar word is not evidence of a genre.
  return (
    groups.find((k, i) => k !== "wild" && groups.indexOf(k) !== i) ??
    groups.find((k) => k !== "wild") ??
    "wild"
  );
}
export const suggestions = [
  [
    "Music",
    "Movies",
    "Gaming",
    "Books",
    "Anime",
    "Tech",
    "Travel",
    "Art",
    "Food",
    "Football",
    "Fashion",
    "Chess",
  ],
  [
    "Indie rock",
    "Horror",
    "AI",
    "Cricket",
    "Coffee",
    "Manga",
    "Fitness",
    "Jazz",
    "Design",
    "F1",
    "Photography",
    "Space",
  ],
  [
    "Coding",
    "Hiking",
    "K-pop",
    "Indie games",
    "Poetry",
    "Cooking",
    "Science",
    "Cinema",
    "Guitar",
    "Basketball",
    "Memes",
    "Nature",
  ],
  [
    "Concerts",
    "Albums",
    "Sitcoms",
    "Skating",
    "Painting",
    "Vinyl",
    "Cats",
    "Robotics",
    "Baking",
    "Outdoors",
    "Running",
    "RPGs",
  ],
  [
    "Open source",
    "Hip hop",
    "Cycling",
    "Yoga",
    "Skincare",
    "Makeup",
    "Esports",
    "Sci-fi",
    "Architecture",
    "Wildlife",
    "Comics",
    "Piano",
  ],
  [
    "Tennis",
    "Writing",
    "Camping",
    "Startups",
    "Thrillers",
    "Dance",
    "Rock",
    "Gadgets",
    "Gardening",
    "Formula 1",
    "Animation",
    "Crafts",
  ],
  [
    "Climbing",
    "Linux",
    "K-drama",
    "Techno",
    "Cars",
    "Dogs",
    "Physics",
    "Drawing",
    "Podcasts",
    "Surfing",
    "Sneakers",
    "DIY",
  ],
];
// Preserve the position of every pick through shuffle and custom entry.
// Only the vacant keys get replaced. The order of picks still breaks ties.
export function topicDeck(current: string[], page: string[], picks: string[]) {
  const chosen = new Map(picks.map((tag) => [keyOf(tag), tag]));
  const keys = current.map((tag) => chosen.get(keyOf(tag)));
  for (const tag of picks) {
    if (!keys.includes(tag)) keys[keys.indexOf(undefined)] = tag;
  }
  const rest = page.filter((tag) => !chosen.has(keyOf(tag)));
  let i = 0;
  return keys.map((tag) => tag ?? rest[i++]);
}

// Continue from the last unpinned suggestion. Jumping 12 at a time skips
// the end of each page when one or more buttons are occupied by picks.
const catalogue = suggestions.flat();
export function nextTopics(keys: string[], picks: string[]) {
  const pinned = new Set(picks.map(keyOf));
  const remaining = catalogue.filter((tag) => !pinned.has(keyOf(tag)));
  const last = keys
    .slice()
    .reverse()
    .find((tag) => remaining.includes(tag));
  const start = last ? remaining.indexOf(last) + 1 : 0;
  return topicDeck(
    keys,
    remaining.slice(start).concat(remaining.slice(0, start)),
    picks,
  );
}

function label(value: unknown, limit: number) {
  return (
    typeof value === "string" &&
    value.length <= limit &&
    clean(value) === value &&
    /[\p{L}\p{N}]/u.test(value) &&
    /^[\p{L}\p{N}\p{M} &'’+.#_!-]+$/u.test(value)
  );
}
export const validTopic = (s: unknown) => label(s, 24);
export const validName = (s: unknown) => s === "" || label(s, 16);
export function validPicks(picks: unknown): picks is string[] {
  return (
    Array.isArray(picks) &&
    picks.length === 3 &&
    picks.every(validTopic) &&
    new Set(picks.map(keyOf)).size === 3
  );
}
export function match(a: string[], b: string[]) {
  // Reserve every exact match before pairing related topics, one to one.
  const other = new Map(b.map((t) => [keyOf(t), t]));
  const pairs = a.map((left) => {
    const right = other.get(keyOf(left)) ?? "";
    if (right) other.delete(keyOf(left));
    return { left, right, points: right ? 2 : 0 };
  });
  for (const pair of pairs) {
    if (pair.points || family(pair.left) === "wild") continue;
    const right = [...other.values()].find(
      (t) => family(t) === family(pair.left),
    );
    if (right) {
      other.delete(keyOf(right));
      Object.assign(pair, { right, points: 1 });
    }
  }
  for (const pair of pairs)
    if (!pair.right) {
      const [k, v] = [...other][0];
      pair.right = v;
      other.delete(k);
    }
  return {
    score: Math.round((pairs.reduce((sum, p) => sum + p.points, 0) * 100) / 6),
    pairs,
  };
}

// Keep the card in a fragment, outside HTTP requests, logs and social previews.
// The payload is intentionally readable by anyone who receives the link.
export function invite(...profiles: Taste[]) {
  const bytes = new TextEncoder().encode(
    JSON.stringify(profiles.map(({ name, picks }) => [name, ...picks])),
  );
  return (
    "#v1=" +
    btoa(String.fromCharCode(...bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "")
  );
}
export function parseInvite(hash: string): Taste[] | null {
  if (!hash) return [];
  if (!/^#v1=[a-zA-Z0-9_-]{1,1024}$/.test(hash)) return null;
  try {
    const raw = atob(hash.slice(4).replaceAll("-", "+").replaceAll("_", "/"));
    const rows = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        Uint8Array.from(raw, (c) => c.charCodeAt(0)),
      ),
    );
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > 2) return null;
    const out: Taste[] = [];
    for (const row of rows) {
      if (!Array.isArray(row)) return null;
      const [name, ...picks] = row;
      if (!validName(name) || !validPicks(picks)) return null;
      out.push({ name, picks });
    }
    return out;
  } catch {
    return null;
  }
}
