// The quiz is versioned with its links. Keep the scoring independent of the
// changing feed index so that two people opening a result see the same score.
export type Taste = { name: string; picks: string[]; v?: 2; rivals?: string[] };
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
// V1 links keep the original categories. A V2 card is an order-independent
// mix. Related picks can earn partial credit, unknown terms only exact credit.
export const mixLimit = 8;
export const mixTopic = (s: unknown): s is string => label(s, 32);
export function mixPicks(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length >= 3 &&
    value.length <= mixLimit &&
    value.every(mixTopic) &&
    new Set(value.map(keyOf)).size === value.length
  );
}
const lanes: [string, Kind, string][] = [
  [
    "Music",
    "sound",
    kinds.sound.tags +
      "|DJ|Soundtrack|Songwriting|Synths|Gigs|Record collecting",
  ],
  [
    "Film",
    "screen",
    kinds.screen.tags +
      "|Movie|Horror films|Movie reviews|Filmmaking|Movie trailers",
  ],
  [
    "Games",
    "play",
    "Gaming|Chess|Indie games|Esports|Games|Indie game|Puzzle game|Game design|Speedrunning|RPGs|Minecraft|Roblox|Fortnite|Nintendo|Pokémon|PlayStation|Xbox|Steam|Video games",
  ],
  [
    "Sport",
    "play",
    "Football|Cricket|F1|Sports|Basketball|Tennis|Formula 1|Soccer|Badminton|Skating|Surfing|NBA|Premier league|Basketball highlights|Baseball|Golf|Racing|MMA",
  ],
  [
    "Tech",
    "build",
    kinds.build.tags +
      "|Software|Developers|Web dev|JavaScript|TypeScript|Programming|Rust|LLMs|Machine learning|AI agents|Self hosting|Keyboards|Computers|Smartphones|Android|iPhone",
  ],
  [
    "Science",
    "build",
    "Science|Space|Physics|Math|Biology|Astronomy|NASA|Chemistry|Astronauts|Neuroscience|Climate",
  ],
  [
    "Art",
    "art",
    kinds.art.tags +
      "|Crafts|DIY|Artists|Ceramics|Pottery|Graphic design|Sculpture|Watercolor|Sewing|Typography|Digital art|Street photography",
  ],
  [
    "Books",
    "art",
    "Books|Writing|Poetry|Fiction|Literature|Comics|Reading|Novels|Authors|Book reviews",
  ],
  [
    "Style",
    "art",
    "Fashion|Sneakers|Skincare|Makeup|Beauty|Haircare|Streetwear|Thrifting|Nails|Perfume|Style|Outfits|Cosmetics",
  ],
  [
    "Travel",
    "roam",
    kinds.roam.tags + "|Backpacking|Road trips|Hotels|Tourism",
  ],
  [
    "Nature",
    "roam",
    "Wildlife|Pets|Dogs|Cats|Nature|Gardening|Birds|Animals|Plants|Cat|Dog|Aquariums|Birding",
  ],
  [
    "Food",
    "roam",
    "Cooking|Food|Street food|Coffee|Baking|Restaurants|Recipes|Pizza|Pasta|Tea|Espresso|Cuisine|Sushi|Bread",
  ],
  [
    "Fitness",
    "roam",
    "Fitness|Running|Cycling|Gym|Yoga|Climbing|Workouts|Pilates|Lifting|Marathon",
  ],
  [
    "Culture",
    "wild",
    "Memes|Podcasts|Comedy|Standup|Internet culture|History|Language|Philosophy|Stand-up|Humor",
  ],
];
const domains = new Map<string, { label: string; kind: Kind; term: string }>();
for (const [label, kind, words] of lanes)
  for (const term of words.split("|"))
    domains.set(keyOf(term), { label, kind, term });
export const knownTerms = [...domains.values()]
  .map((d) => d.term)
  .sort((a, b) => b.length - a.length);
export function lane(topic: string) {
  const key = keyOf(topic);
  const parts = key.split(/[\s-]+/);
  return domains.get(key) ?? parts.map((p) => domains.get(p)).find(Boolean);
}
export function mixProfile(picks: string[]) {
  const buckets = new Map<
    string,
    { label: string; kind: Kind; terms: string[]; color: string }
  >();
  for (const term of picks) {
    const hit = lane(term);
    const label = hit?.label ?? term;
    const kind = hit?.kind ?? "wild";
    const group = buckets.get(keyOf(label)) ?? {
      label,
      kind,
      terms: [] as string[],
      color: kinds[kind].color,
    };
    group.terms.push(term);
    buckets.set(keyOf(label), group);
  }
  const groups = [...buckets.values()].sort(
    (a, b) =>
      b.terms.length - a.terms.length ||
      (keyOf(a.label) < keyOf(b.label) ? -1 : 1),
  );
  const top = groups[0];
  const title =
    groups.length === 1
      ? top.label + " deep dive"
      : groups
          .slice(0, 3)
          .map((g) => g.label)
          .join(" + ");
  return { groups, title, kind: top.kind, color: top.color };
}
export function cardIdentity(taste: Taste) {
  const kind = persona(taste.picks);
  if (taste.v === 2) return mixProfile(taste.picks);
  return { ...kinds[kind], kind };
}
export function match(a: string[], b: string[], modern = false) {
  const group = (s: string) =>
    modern ? lane(s)?.label : family(s) === "wild" ? undefined : family(s);
  const other = new Map(b.map((t) => [keyOf(t), t]));
  const pairs = a.map((left) => {
    const right = other.get(keyOf(left)) ?? "";
    if (right) other.delete(keyOf(left));
    return { left, right, points: right ? 2 : 0 };
  });
  for (const pair of pairs) {
    const label = group(pair.left);
    if (pair.points || !label) continue;
    const right = [...other.values()].find((t) => group(t) === label);
    if (right) {
      other.delete(keyOf(right));
      Object.assign(pair, { right, points: 1 });
    }
  }
  const rest = [...other.values()];
  for (const pair of pairs) if (!pair.right) pair.right = rest.shift() ?? "";
  for (const right of rest) pairs.push({ left: "", right, points: 0 });
  return {
    score: Math.round(
      (pairs.reduce((sum, p) => sum + p.points, 0) * 100) /
        (a.length + b.length),
    ),
    pairs,
  };
}

// Only the private URL fragment carries nicknames and unchosen alternatives.
// A two-person result does not need the challenge replay data.
export function invite(...profiles: Taste[]) {
  const v2 = profiles.some((p) => p.v === 2);
  const rows = profiles.map(({ name, picks, rivals }) =>
    v2
      ? profiles.length === 1 && rivals?.some(Boolean)
        ? [name, picks, rivals]
        : [name, picks]
      : [name, ...picks],
  );
  const bytes = new TextEncoder().encode(JSON.stringify(rows));
  return (
    (v2 ? "#v2=" : "#v1=") +
    btoa(String.fromCharCode(...bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "")
  );
}
export function parseInvite(hash: string): Taste[] | null {
  if (!hash) return [];
  const modern = hash.startsWith("#v2=");
  if (
    !(
      modern ? /^#v2=[a-zA-Z0-9_-]{1,2600}$/ : /^#v1=[a-zA-Z0-9_-]{1,1024}$/
    ).test(hash)
  )
    return null;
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
      if (!Array.isArray(row) || !validName(row[0])) return null;
      const [name, ...rest] = row;
      if (!modern) {
        if (!validPicks(rest)) return null;
        out.push({ name, picks: rest });
        continue;
      }
      const [picks, rivals] = rest;
      if (!mixPicks(picks) || rest.length > 2) return null;
      if (
        rivals !== undefined &&
        (rows.length !== 1 ||
          !Array.isArray(rivals) ||
          rivals.length !== picks.length ||
          !rivals.every(
            (r, i) => r === "" || (mixTopic(r) && keyOf(r) !== keyOf(picks[i])),
          ))
      )
        return null;
      out.push({ v: 2, name, picks, ...(rivals ? { rivals } : {}) });
    }
    return out;
  } catch {
    return null;
  }
}
