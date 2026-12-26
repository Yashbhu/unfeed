// Editorial labels for verified public channels, never injected into the post text.
// IDs are checked against the feed author and each individual entry.
export const channelTopics: Readonly<Record<string, readonly string[]>> = {
  UC4i_9WvfPRTuRWEaWyfKuFw: ["football", "soccer"], // TNT Sports Football
  "UCvC4D8onUfXzvjTOM-dBfEA": ["superhero", "marvel", "pop culture", "comics"], // Marvel Entertainment
  UCKy1dAqELo0zrOtPkf0eTMw: ["video games", "gaming"], // IGN
  UCi8e0iOVk1fEOogdfu4YgfA: ["film", "movies", "trailers"], // Rotten Tomatoes Trailers
  UC5kS0l76kC0xOzMPtOmSFGw: ["chess"], // Chess.com
  UCiifkYAs_bq1pt_zbNAzYGg: ["superhero", "comics", "pop culture"], // DC
  "UCG5qGWdu8nIRZqJ_GgDwQ-w": ["football", "soccer", "premier league"],
  UCWOA1ZGywLbqmigxE4Qlvuw: ["entertainment", "streaming"], // Netflix
  UCQHX6ViZmPsWiYSFAyS0a3Q: ["chess"], // GothamChess
  UCsooa4yRKGN_zEE8iknghZA: ["education"], // TED-Ed
  UCWJ2lWNubArHWmf3FIHbfcQ: ["basketball", "nba"],
  "UC6c1z7bA__85CIWZ_jpCK-Q": ["football", "soccer"], // ESPN FC
  UCpVm7bg6pXKo1Pr6k5kxG9A: ["geography", "nature"], // National Geographic
  UCsXVk37bltHxD1rDPwtNM8Q: ["science"], // Kurzgesagt
  UC6VcWc1rAoWdBCM0JxrRQ3A: ["video games", "gaming"], // Rockstar Games
};

// A tag identifies the coverage of a channel. It is weaker evidence than
// a match in a title and never satisfies a literal/required phrase.
export function channelMatch(creator: string, topics: string[]) {
  const labels = channelTopics[creator];
  if (!Array.isArray(labels)) return;
  for (const topic of topics) {
    const phrase = topic
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu)
      ?.join(" ");
    if (!phrase) continue;
    if (labels.includes(phrase)) return phrase;
    const included = labels.filter((label) =>
      (" " + phrase + " ").includes(" " + label + " "),
    );
    if (
      included.length >= 2 &&
      included.join(" ").split(" ").length >= phrase.split(" ").length * 0.6
    )
      return included.join(" · ");
  }
}
