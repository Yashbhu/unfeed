import type { Post } from "./content";
import { features, fillerTerm } from "./vectors";

const genericLabel =
  /^(?:today|yesterday|january|february|march|april|may|june|july|august|september|october|november|december|open|show|new|first|update|post|video|watch|news|best|link|thread|more|learn|here|just)$/i;

// Automatic suggestions only. Readers may explicitly choose any valid topic,
// including a general label like "open" or a month.
export function suggestible(term: string) {
  const t = term.normalize("NFKC").trim().replace(/^#/, "");
  return (
    t.length <= 50 &&
    /\p{L}/u.test(t) &&
    !genericLabel.test(t) &&
    !fillerTerm(t)
  );
}

// Never turn handles, URLs, arbitrary query operators, IDs or long pasted text
// into upstream searches. Only committed, opted-in choices qualify.
export function safeKeyword(term: string) {
  const s = term.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
  if (
    !/^(?=.{2,48}$)\p{L}[\p{L}\p{M}\p{N}]*(?:[ -][\p{L}\p{M}\p{N}]+){0,4}$/u.test(
      s,
    ) ||
    /\d{4}/.test(s)
  )
    return;
  return s;
}

type Example = Pick<
  Post,
  "id" | "title" | "body" | "community" | "source" | "creator"
>;
export const tokens = (t: string) =>
  t
    .normalize("NFKC")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const clean = (s: string) => s.replace(/https?:\/\/\S+|@\w+/gu, " ");

// A compound, plural or hashtag can be a useful lexical variant of any topic.
// Only surface variants with actual matches. No topic dictionary or model call.
export function expand(terms: string[]) {
  const keys = new Set<string>();
  for (const t of terms) {
    const words = tokens(t);
    const term = words.join(" ");
    if (words.length > 1) keys.add(words.join(""));
    // Preserve word boundaries supplied in joined tags such as IndieGames
    // and ClaudeCode. Never break ordinary lowercase words by guessing.
    if (words.length === 1) {
      const separated = t
        .normalize("NFKC")
        .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2");
      const split = tokens(separated);
      if (split.length > 1 && split.every((w) => w.length >= 2))
        keys.add(split.join(" "));
    }
    if (/^[a-z ]{3,}s$/.test(term) && !/(ss|us|is)$/.test(term))
      keys.add(term.slice(0, -1));
    else if (/^[a-z ]{3,}$/.test(term) && !term.endsWith("s")) {
      if (/[^aeiou]y$/.test(term)) keys.add(term.slice(0, -1) + "ies");
      else keys.add(term + (/(?:ch|sh|x|z)$/.test(term) ? "es" : "s"));
    }
    if (/^[a-z ]{3,}ies$/.test(term)) keys.add(term.slice(0, -3) + "y");
    if (/^[a-z ]{3,}(?:ches|shes|xes|zes)$/.test(term))
      keys.add(term.slice(0, -2));
  }
  return [...keys].filter((k) => !terms.some((t) => k === t.toLowerCase()));
}
// Topic evidence comes from the content, not URL slugs or account bios.
export const withoutTags = (text: string) =>
  text.replace(/(^|[^\p{L}\p{M}\p{N}_])#[\p{L}\p{M}\p{N}_-]+/gu, "$1 ");
export function subject(text: string) {
  return (
    " " +
    tokens(
      clean(text).replace(/\bstate[-\s]+of[-\s]+the[-\s]+art\b/gi, " "),
    ).join(" ") +
    " "
  );
}
// Require every distinct word in a short window. Avoid joining unrelated
// mentions from opposite ends of a long post or bridging title and body.
export function nearbyTopic(text: string[], terms: string[]) {
  if (
    terms.length < 2 ||
    terms.length > 5 ||
    new Set(terms).size !== terms.length
  )
    return false;
  const first = terms[0];
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== first) continue;
    let next = 1;
    for (let j = i + 1; j < Math.min(text.length, i + terms.length + 3); j++) {
      if (text[j] === terms[next] && ++next === terms.length) return true;
    }
  }
  return false;
}
export function topicEvidence(
  p: Pick<Post, "title" | "body" | "community">,
  term: string,
) {
  const doc = subject([p.title, p.body, p.community].join(" "));
  return [term, ...expand([term])].some((v) => {
    const q = tokens(v).join(" ");
    return (
      !!q &&
      (doc.includes(" " + q + " ") ||
        [p.title, p.body].some((field) =>
          nearbyTopic(tokens(subject(field)), tokens(q)),
        ))
    );
  });
}
export function wordQuery(query: string) {
  const parts = tokens(query);
  const wanted = parts.map((q) => [q, ...expand([q])]);
  return (text: string) => {
    if (!query.trim()) return true;
    const words = new Set(tokens(text));
    return (
      wanted.length > 0 &&
      (wanted.every((group) => group.some((w) => words.has(w))) ||
        (parts.length > 1 && words.has(parts.join(""))))
    );
  };
}

// Public text only. Keep the original full hashtag input in the key.
const labelsByText = new Map<string, { values: string[]; expires: number }>();
export function topicKeys(p: Post) {
  const key = JSON.stringify([p.title, p.body, p.community]);
  const now = Date.now();
  const hit = labelsByText.get(key);
  if (hit && hit.expires > now) return hit.values.slice();
  const values = extractKeys(p);
  if (key.length <= 5000) {
    if (labelsByText.size >= 512)
      labelsByText.delete(labelsByText.keys().next().value!);
    labelsByText.set(key, { values: values.slice(), expires: now + 120000 });
  }
  return values;
}
function extractKeys(p: Post) {
  const score = features(p);
  const labels = new Map<string, number>();
  for (const [key, w] of score) {
    if (key.length > 45 || !tokens(key).length) continue;
    labels.set(key, w);
  }
  for (const tag of clean(p.title + " " + p.body).match(
    /#[\p{L}\p{N}_]{3,35}/gu,
  ) ?? [])
    labels.set(tag.slice(1).toLowerCase(), 4);
  if (p.community) labels.set(p.community.replace(/^r\//, "").toLowerCase(), 3);
  const best: string[] = [];
  for (const [key] of [...labels].sort((a, b) => b[1] - a[1])) {
    if (best.some((k) => k.split(" ").includes(key))) continue;
    best.push(key);
    if (best.length === 5) break;
  }
  return best.map(capitalize);
}
export function likedTopics(posts: Post[]) {
  const topics = new Set<string>();
  // Give each recent post one turn before filling the remaining slots.
  const rows = posts.slice(0, 50).map((p) => {
    const keys = topicKeys(p);
    return [
      ...keys,
      ...expand(keys),
      ...keys.flatMap(tokens).filter((w) => w.length >= 4),
    ];
  });
  for (let i = 0; i < 25; i++)
    for (const row of rows) {
      if (row[i]) topics.add(row[i].toLowerCase());
      if (topics.size >= 60) return [...topics];
    }
  return [...topics];
}

// Prefer repeated phrases, tags and communities, and avoid near-identical groups.
export function topicGroups(posts: Example[], limit = 12) {
  type Topic = {
    label: string;
    ids: Set<string>;
    creators: Set<string>;
    platforms: Set<Post["source"]>;
    salience: number;
  };
  const counts = new Map<string, Topic>();
  for (const post of posts) {
    const body = clean(post.title + " " + post.body);
    const named = new Map(
      (body.match(/[\p{L}\p{N}]+/gu) ?? [])
        .filter((t) => /^\p{Lu}/u.test(t))
        .map((t) => [t.toLowerCase(), t]),
    );
    const tags = new Set(
      (body.match(/#[\p{L}\p{N}_]{3,35}/gu) ?? []).map((t) =>
        t.slice(1).toLowerCase(),
      ),
    );
    const community = post.community.replace(/^r\//, "");
    const words = features(post);
    const text = " " + tokens(body + " " + community).join(" ") + " ";
    for (const [term, w] of words) {
      if (
        /\b(thank|thanks|people|use|ever|since|top|best|free|change|played)\b/i.test(
          term,
        ) ||
        !text.includes(" " + term + " ")
      )
        continue;
      if (term.length > 40 || !/^[\p{L}\p{N} ]+$/u.test(term)) continue;
      const tag = tags.has(term) || term === community.toLowerCase();
      const phrase = term.includes(" ");
      const label =
        term === community.toLowerCase()
          ? community
          : term
              .split(" ")
              .map((t, i) => {
                const n = named.get(t);
                return n && (n.length <= 3 || /[a-z][A-Z]/.test(n))
                  ? n
                  : i
                    ? t
                    : capitalize(t);
              })
              .join(" ");
      const c = counts.get(term) ?? {
        label,
        ids: new Set<string>(),
        creators: new Set<string>(),
        platforms: new Set<Post["source"]>(),
        salience: 0,
      };
      if (/[a-z][A-Z]|^[A-Z]{2,3}$/.test(label)) c.label = label;
      c.ids.add(post.id);
      c.creators.add(post.creator);
      c.platforms.add(post.source);
      c.salience += w * (tag ? 3 : phrase ? 2 : named.has(term) ? 1.6 : 0.7);
      counts.set(term, c);
    }
  }
  const chosen: Topic[] = [];
  const score = (c: Topic) =>
    (c.salience * (1 + 0.4 * c.platforms.size)) / Math.sqrt(c.ids.size);
  for (const topic of [...counts.values()]
    .filter((c) => c.ids.size >= 2 && c.creators.size >= 2)
    .sort((a, b) => score(b) - score(a) || a.label.localeCompare(b.label))) {
    if (
      chosen.some(
        (c) =>
          c.label.toLowerCase().replace(/s$/, "") ===
            topic.label.toLowerCase().replace(/s$/, "") ||
          [...topic.ids].filter((x) => c.ids.has(x)).length >=
            0.75 * Math.min(c.ids.size, topic.ids.size),
      )
    )
      continue;
    chosen.push(topic);
    if (chosen.length === limit) break;
  }
  return chosen;
}
export function discoverTopics(posts: Example[], limit = 12) {
  return topicGroups(posts, limit).map((c) => ({
    label: c.label,
    total: c.ids.size,
    platforms: [...c.platforms].sort(),
  }));
}
