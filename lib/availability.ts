import { channelMatch } from "./channels";
import { formatOf } from "./media";
import { tokens, expand, subject } from "./topics";
import type { Config, Pref } from "./model";
import type { Entry } from "./discovery";

const phrase = (value: string) => " " + tokens(value).join(" ") + " ";

// A positive, conservative signal for the directory, not a second ranking
// job. Search and direct links still expose feeds with no excerpt matches.
export function availability(entries: Entry[], prefs: Pref, now: number) {
  const muted = prefs.muted.map(phrase);
  const docs = entries
    .filter((p) => !prefs.platforms || prefs.platforms.includes(p.source))
    .map((p) => ({
      source: p.source,
      creator: p.creator,
      text: phrase([p.excerpt, p.community, p.author, p.creator].join(" ")),
      content: subject([p.excerpt, p.community].join(" ")),
      date: Date.parse(p.date ?? ""),
      format: formatOf({
        source: p.source,
        media: p.kind ? { kind: p.kind, images: [] } : undefined,
      }),
    }))
    .filter((p) => !muted.some((w) => w.length > 2 && p.text.includes(w)));
  return (c: Config) => {
    const terms = (
      c.strict ? c.topics : [...c.topics, ...expand(c.topics)]
    ).map(phrase);
    const required = c.required.map(phrase),
      excluded = c.exclude.map(phrase);
    const sources = new Set<string>();
    for (const p of docs) {
      if (
        sources.has(p.source) ||
        !c.sources.includes(p.source) ||
        (c.format && c.format !== p.format) ||
        (c.windowHours && !(p.date >= now - c.windowHours * 3600000)) ||
        required.some((w) => w.length <= 2 || !p.text.includes(w)) ||
        excluded.some((w) => w.length > 2 && p.text.includes(w))
      )
        continue;
      if (
        !terms.length ||
        terms.some((w) => w.length > 2 && p.content.includes(w)) ||
        (!c.strict &&
          p.source === "YouTube" &&
          channelMatch(p.creator, c.topics))
      )
        sources.add(p.source);
    }
    return [...sources];
  };
}
