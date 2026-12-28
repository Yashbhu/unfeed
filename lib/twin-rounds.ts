import { keyOf } from "./twins";

// Each choice maps to one real interest. Never use the other player's picks
// to choose options, or their invite would give away the answers.
type Round = { question: string; choices: [topic: string, answer: string][] };
export const rounds: Round[] = [
  {
    question: "It’s 1 AM. What keeps you up?",
    choices: [
      ["Music", "A rooftop DJ set"],
      ["Movies", "A plot twist decoded"],
      ["Gaming", "One more boss fight"],
      ["Food", "Midnight street food"],

      ["Anime", "One last episode"],
      ["Tech", "A gadget teardown"],
      ["Horror", "A found footage film"],
      ["Memes", "Unhinged memes"],

      ["Space", "Black hole theories"],
      ["Indie rock", "A tiny garage gig"],
      ["Manga", "One more chapter"],
      ["Coding", "Fixing that one bug"],

      ["Books", "A murder mystery"],
      ["Jazz", "A live piano solo"],
      ["Travel", "Sleeper train tours"],
      ["Chess", "A blitz rematch"],
    ],
  },
  {
    question: "What hits the group chat?",
    choices: [
      ["Football", "A last-minute goal"],
      ["Travel", "Flights for $29"],
      ["Anime", "A wild fan theory"],
      ["Art", "A mural time-lapse"],

      ["Memes", "An inside joke"],
      ["Design", "A logo glow-up"],
      ["F1", "A photo finish"],
      ["Guitar", "An impossible riff"],

      ["K-pop", "A comeback teaser"],
      ["AI", "A talking toaster"],
      ["Cricket", "A one-handed catch"],
      ["Movies", "A trailer drop"],

      ["Cats", "A cat on a Roomba"],
      ["Fashion", "A thrift haul"],
      ["Science", "A kitchen experiment"],
      ["Indie games", "A co-op game demo"],
    ],
  },
  {
    question: "Saturday’s free. What’s the plan?",
    choices: [
      ["Photography", "A photo walk"],
      ["Cooking", "Make fresh pasta"],
      ["Tech", "Build a keyboard"],
      ["Concerts", "Catch a local band"],

      ["Cinema", "A double feature"],
      ["Basketball", "A pickup game"],
      ["Coffee", "Try a new café"],
      ["Painting", "Paint a portrait"],

      ["Hiking", "Chase a waterfall"],
      ["Chess", "Chess in the park"],
      ["Books", "Get lost in a bookstore"],
      ["Vinyl", "Dig through records"],

      ["Baking", "Bake focaccia"],
      ["Robotics", "Build a tiny robot"],
      ["Fitness", "Hit the gym"],
      ["Gaming", "Couch co-op"],
    ],
  },
];

export function roundOptions(round: number, page: number, picks: string[]) {
  const { choices } = rounds[round];
  const taken = new Set(picks.map(keyOf));
  const start = (page * 4) % choices.length;
  return choices
    .slice(start)
    .concat(choices.slice(0, start))
    .filter(([topic]) => !taken.has(keyOf(topic)))
    .slice(0, 4);
}
