import { postQuality, lowSignal, passesQuality } from "./post-quality";
import { relatedTerms } from "./topic-context";
import { channelMatch } from "./channels";
import { compileRule, type Tuning } from "./tuning";
import { formatOf } from "./media";
import { freshness } from "./freshness";
import type { Features } from "./retrieve";
import type { Affinities } from "./graph";
import type { Post } from "./content";
import type { Config, Pref } from "./model";
import { tokens, expand, subject, nearbyTopic, withoutTags } from "./topics";
export { expand, likedTopics, topicKeys } from "./topics";
const compact = (t: string) => " " + tokens(t).join(" ") + " ";
export type History = {
  liked: string[];
  opened?: string[];
  less?: string[];
  negative?: string[];
  hidden: string[];
  saved: string[];
  authors: string[];
  words: string[];
};
export function rank(
  posts: Post[],
  c: Config,
  p: Pref,
  h: History,
  now: number,
  mode: "personal" | "latest" | "relevance" = "personal",
  paths?: Affinities,
  dense?: Features,
  matchesLanguage?: (post: Post) => boolean,
  tuning?: Tuning,
  options: { discovery?: boolean; take?: number } = {},
) {
  if (mode !== "personal")
    c = {
      ...c,
      diversity: 0,
      weights: mode === "latest" ? [0, 100, 0, 0, 0] : [70, 30, 0, 0, 0],
    };
  if (mode !== "personal") tuning = undefined;
  if (tuning)
    c = { ...c, weights: tuning.weights, diversity: tuning.diversity };
  const custom = compileRule(tuning?.rule ?? "");

  // Normalize each reader term once, including terms used by custom rules.
  const normalized = new Map<string, string>();
  const matches = (text: string, list: string[]) =>
    list.filter((value) => {
      let phrase = normalized.get(value);
      if (phrase === undefined) {
        phrase = compact(value);
        normalized.set(value, phrase);
      }
      return phrase.length > 2 && text.includes(phrase);
    });
  const excludes = [...p.muted, ...c.exclude];
  const hidden = new Set(h.hidden);
  const personal = mode === "personal" && !p.paused && c.weights[2] > 0;
  const eligiblePosts = posts.flatMap((post) => {
    const text = compact(
      [post.title, post.body, post.author, post.creator, post.community].join(
        " ",
      ),
    );
    if (
      lowSignal(post.source, post.title + " " + post.body) ||
      !c.sources.includes(post.source) ||
      (c.format && formatOf(post) !== c.format) ||
      hidden.has(post.id) ||
      matches(text, excludes).length
    )
      return [];
    if (c.windowHours && now - Date.parse(post.date) > c.windowHours * 36e5)
      return [];
    if (matches(text, c.required).length !== c.required.length) return [];
    return [{ post, text }];
  });
  const contextual = c.strict
    ? new Map<string, string[]>()
    : relatedTerms(
        eligiblePosts.map((x) => x.post),
        c.topics,
      );
  const variants = c.topics.map(
    (t) =>
      [
        t,
        c.strict ? [] : [...expand([t]), ...(contextual.get(t) ?? [])],
      ] as const,
  );
  const related = [...new Set(variants.flatMap(([, v]) => v))];
  const phrases = variants
    .map(([t, aliases]) => ({
      t,
      words: [t, ...aliases]
        .map(tokens)
        .filter((w) => w.length >= 2 && w.length <= 5),
    }))
    .filter((v) => v.words.length);
  const candidates = eligiblePosts.flatMap(({ post, text }) => {
    const content = subject([post.title, post.body, post.community].join(" "));
    const hits = matches(content, c.topics),
      neighbors = matches(content, related);
    const fields =
      !c.strict && phrases.length
        ? [tokens(subject(post.title)), tokens(subject(post.body))]
        : [];
    const proximity = fields.length
      ? phrases
          .filter(
            ({ t, words }) =>
              !hits.includes(t) &&
              words.some((phrase) =>
                fields.some((field) => nearbyTopic(field, phrase)),
              ),
          )
          .map((v) => v.t)
      : [];
    const linkedTerms = variants
      .filter(
        ([t, aliases]) =>
          !hits.includes(t) && aliases.some((a) => neighbors.includes(a)),
      )
      .map(([t]) => t);
    const channelTopic =
      !c.strict &&
      post.source === "YouTube" &&
      !hits.length &&
      !neighbors.length
        ? channelMatch(post.creator, c.topics)
        : undefined;
    let semantic = c.strict ? undefined : dense?.topics.get(post.id);
    if (
      semantic &&
      !hits.includes(semantic.topic) &&
      semantic.cosine <
        ((tuning?.similarity ?? 50) -
          (tokens(semantic.topic).length === 1 ? 0 : 5)) /
          100
    )
      semantic = undefined;
    const matchesMeaning =
      semantic &&
      semantic.cosine >=
        ((tuning?.similarity ?? 50) -
          (tokens(semantic.topic).length === 1 ? 0 : 5)) /
          100;
    const discovery =
      !!c.topics.length &&
      !hits.length &&
      (c.strict ||
        (!proximity.length &&
          !neighbors.length &&
          !channelTopic &&
          !matchesMeaning));
    if (discovery) {
      if (!options.discovery || c.strict || mode !== "personal") return [];
      // Do not attribute weak semantic similarity to a matched interest.
      semantic = undefined;
    }
    // A publisher category alone is weaker evidence than the same phrase
    // in a headline or caption. Keep it eligible for sparse searches.
    const tagOnly =
      hits.length > 0 &&
      (post.title.includes("#") || post.body.includes("#")) &&
      !matches(
        subject(
          withoutTags(post.title + " " + post.body) + " " + post.community,
        ),
        hits,
      ).length;
    const prominent =
      !tagOnly &&
      hits.length > 0 &&
      matches(
        compact(
          [post.title, post.body.slice(0, 170), post.community].join(" "),
        ),
        hits,
      ).length > 0;
    const reply = post.source === "X" && /^\s*@\w+/.test(post.body);
    const signal = postQuality(post.title, post.body);
    // Resolve eligibility before the language list, normalization and top-k.
    if (
      p.qualityOnly &&
      !passesQuality(post.title + " " + post.body, signal, {
        tagOnly,
        discovery,
        media: !!post.media || post.source === "YouTube",
        weakMatch:
          !!c.topics.length &&
          !hits.length &&
          !proximity.length &&
          !neighbors.length &&
          !matchesMeaning,
      })
    )
      return [];
    if (matchesLanguage && !matchesLanguage(post)) return [];
    const evidence = personal ? (paths?.get(post.id) ?? []) : [];
    const learned = evidence.filter((e) => !e.topic.startsWith("creator:"));
    const authorEdge = evidence.find((e) => e.topic.startsWith("creator:"));
    const interests = personal ? matches(content, p.interests) : [];
    const author =
      personal &&
      (paths
        ? (authorEdge?.strength ?? 0) > 0
        : h.authors.includes(post.creator));
    const down =
      personal &&
      (paths
        ? evidence.some((e) => e.strength < 0)
        : !!(
            h.negative?.includes(post.creator) ||
            matches(text, h.negative ?? []).length
          ));
    const legacy = personal && !paths ? matches(text, h.words) : [];
    const mean =
      learned.reduce((total, e) => total + e.strength, 0) /
      Math.max(1, learned.length);
    const gain =
      p.influence === "strong" ? 1.65 : p.influence === "light" ? 0.5 : 1;
    const taste = personal ? dense?.taste.get(post.id) : undefined;
    const adjustment = paths
      ? gain *
        (0.5 * mean +
          0.25 * (authorEdge?.strength ?? 0) +
          (taste?.strength ?? 0))
      : (author ? 0.22 : 0) + 0.06 * legacy.length - (down ? 0.38 : 0);
    const affinity = Math.max(
      0,
      Math.min(1, 0.5 + Math.min(0.25, 0.15 * interests.length) + adjustment),
    );
    const raw = Math.log1p(
      post.likes + 2 * post.comments + post.shares * 3 + post.views * 0.002,
    );
    const words = tokens(
      (post.title || post.body).replace(/https?:\/\/\S+/g, ""),
    );
    const unique = new Set(words);
    const { quality, detail, repetitive, linked, promo, spam } = signal;
    const hours = Math.max(0, (now - Date.parse(post.date)) / 36e5);
    const lexical = !c.topics.length
      ? reply
        ? 0.2
        : 0.5
      : tagOnly
        ? 0.36
        : hits.length
          ? Math.max(
              0.4,
              Math.min(1, 0.8 + 0.1 * hits.length) -
                (prominent ? 0 : 0.28) -
                (reply ? 0.18 : 0),
            )
          : proximity.length
            ? 0.68
            : neighbors.length || channelTopic
              ? 0.42
              : 0;
    const meaning = semantic
      ? Math.min(1, Math.max(0, (semantic.cosine - 0.25) / 0.5))
      : 0;
    const relevance = !semantic
      ? lexical
      : lexical
        ? 0.6 * lexical + 0.4 * meaning
        : 0.82 * meaning;
    return [
      {
        post,
        ...(discovery ? { discovery: true } : {}),
        adjustments: {
          rule: 0,
          source: tuning?.sourceBias[post.source] ?? 0,
          topics:
            !tuning || p.paused
              ? 0
              : Math.max(
                  -25,
                  Math.min(
                    25,
                    tuning.topics.reduce(
                      (n, t) =>
                        n + (matches(text, [t.label]).length ? t.points : 0),
                      0,
                    ),
                  ),
                ),
          exploration:
            personal &&
            tuning &&
            (h.authors.length || p.interests.length) &&
            !down &&
            !author &&
            !interests.length &&
            !evidence.length &&
            !taste
              ? tuning.explore
              : 0,
        },
        ...(proximity.length ? { proximity } : {}),
        linkedTerms,
        topicSpot: undefined as string | undefined,
        matchedTopics: discovery
          ? []
          : variants
              .filter(
                ([t, aliases]) =>
                  hits.includes(t) ||
                  proximity.includes(t) ||
                  (channelTopic &&
                    channelMatch(post.creator, [t]) !== undefined) ||
                  (matchesMeaning && semantic?.topic === t) ||
                  aliases.some((a) => neighbors.includes(a)),
              )
              .map(([t]) => t),
        semantic,
        taste,
        hits,
        neighbors,
        ...(channelTopic ? { channelTopic } : {}),
        interests,
        author,
        down,
        prominent,
        ...(tagOnly ? { tagOnly: true } : {}),
        reply,
        linked,
        spam,
        promo,
        repetitive,
        detail,
        learned: paths ? learned.map((e) => e.topic) : legacy,
        evidence,
        cohort:
          (discovery ? "discover:" : "") +
          post.source +
          ":" +
          (hours < 24
            ? "day"
            : hours < 72
              ? "threeDays"
              : hours < 168
                ? "week"
                : "older"),
        unique,
        raw,
        values: [
          relevance,
          post.dateBasis === "discovered" ? 0 : freshness(hours),
          affinity,
          quality,
          0,
        ],
      },
    ];
  });
  const sum = c.weights.reduce((a, b) => a + b, 0);
  const pools = new Map<string, number[]>();
  for (const { cohort, raw } of candidates) {
    const a = pools.get(cohort) ?? [];
    a.push(raw);
    pools.set(cohort, a);
  }
  // A tied group [start,end) has midrank (start+end)/2. One sort per
  // source/age bucket replaces two linear scans for every post in it.
  const midranks = new Map<string, Map<number, number>>();
  for (const [cohort, values] of pools) {
    if (values.length < 30) continue;
    values.sort((a, b) => a - b);
    const scores = new Map<number, number>();
    for (let start = 0; start < values.length;) {
      let end = start + 1;
      while (end < values.length && values[end] === values[start]) end++;
      scores.set(values[start], (start + end) / (2 * values.length));
      start = end;
    }
    midranks.set(cohort, scores);
  }
  const items = candidates
    .map((x) => {
      const pool = pools.get(x.cohort)!;
      x.values[4] = midranks.get(x.cohort)?.get(x.raw) ?? 0.5;
      x.adjustments.rule = custom(x.values);
      const parts = x.values.map((v, i) => (100 * v * c.weights[i]) / sum);
      return {
        ...x,
        sparseEngagement: pool.length < 30,
        parts,
        score:
          parts.reduce((a, b) => a + b, 0) +
          Object.values(x.adjustments).reduce((a, b) => a + b, 0),
        penalty: 0,
        sourcePenalty: 0,
      };
    })
    .sort(
      (a, b) =>
        Number(!!a.discovery) - Number(!!b.discovery) ||
        (mode === "latest" ? b.post.date.localeCompare(a.post.date) : 0) ||
        b.score - a.score ||
        b.post.date.localeCompare(a.post.date) ||
        a.post.id.localeCompare(b.post.id),
    );
  const chosen: typeof items = [];
  const visual = (x: (typeof items)[number]) =>
    x.matchedTopics.length > 0 &&
    !!x.post.media?.images?.length &&
    formatOf(x.post) === "Photos & pins";
  // Give one relevant visual a visible slot after topic coverage. Never
  // introduce outside content or interfere with a reader's explicit ordering.
  let showVisual =
    mode === "personal" &&
    c.topics.length > 0 &&
    c.diversity > 0 &&
    items.some(visual);

  // Cover every supported choice early, retaining the ordinary scoring order
  // within each round. Never override explicit chronology or eligibility.
  const uncovered = new Set(
    mode === "personal" && c.topics.length > 1 ? c.topics : [],
  );

  // The selected prefix only grows. Check each pair once for duplicates,
  // retaining just the last four penalties in original summation order.
  const compared = new Map<
    (typeof items)[number],
    { count: number; recent: number[]; duplicate: boolean }
  >();
  const take = options.take ?? 60;
  while (items.length && chosen.length < take) {
    // Balance the early, visible positions as well as the full page.
    // Only count platforms still competing for this position. A substantial
    // relevance advantage can outweigh the penalty, even on a first page.
    const page = chosen.slice(Math.floor(chosen.length / 20) * 20);
    const recentSources = new Map<string, number>();
    for (const { post } of chosen.slice(-4))
      recentSources.set(post.source, 1 + (recentSources.get(post.source) ?? 0));
    const pageCreators = new Map<string, number>();
    for (const { post } of page)
      pageCreators.set(post.creator, 1 + (pageCreators.get(post.creator) ?? 0));
    const countsByCreator = new Map<string, number>();
    const creator = (p: Post) => p.source + ":" + (p.creator || p.author);
    if (tuning && tuning.creatorLimit < 20)
      for (const { post } of page)
        countsByCreator.set(
          creator(post),
          (countsByCreator.get(creator(post)) ?? 0) + 1,
        );
    const eligible = (x: (typeof items)[number]) =>
      !tuning ||
      !countsByCreator.size ||
      (countsByCreator.get(creator(x.post)) ?? 0) < tuning.creatorLimit;
    const available = new Set(
      items.filter(eligible).map((item) => item.post.source),
    );
    const counts = new Map(
      [...available].map((source) => [
        source,
        page.filter((b) => b.post.source === source).length,
      ]),
    );
    const floor = Math.min(...counts.values());
    const visualSlot = showVisual && chosen.length >= 1 && !uncovered.size;
    let covering = false;
    let best = -Infinity,
      index = -1;
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      // Sorted by unpenalized score, with only non-negative costs.
      // A tie cannot displace an earlier winner. Deferred pairs are checked
      // against the growing prefix the next time this item competes.
      if (index >= 0 && items[index].discovery !== a.discovery) break;
      if (
        mode !== "latest" &&
        (covering || (!uncovered.size && !visualSlot)) &&
        a.score <= best
      )
        break;
      const fresh = visualSlot
        ? visual(a)
        : a.matchedTopics.some((t) => uncovered.has(t));
      if (covering && !fresh) continue;
      if (!eligible(a)) continue;
      let state = compared.get(a);
      if (!state) {
        state = { count: 0, recent: [], duplicate: false };
        compared.set(a, state);
      }
      if (state.duplicate) continue;
      while (state.count < chosen.length) {
        const j = state.count++;
        const b = chosen[j];
        const [small, large] =
          a.unique.size < b.unique.size
            ? [a.unique, b.unique]
            : [b.unique, a.unique];
        let shared = 0;
        for (const term of small) if (large.has(term)) shared++;
        const similarity =
          shared / Math.max(1, small.size + large.size - shared);
        if (similarity > 0.86 && shared >= 3) {
          state.duplicate = true;
          break;
        }
        if (state.recent.length === 4) state.recent.shift();
        state.recent.push(
          (a.post.creator === b.post.creator ? 17 : 0) + similarity * 8,
        );
      }
      if (state.duplicate) continue;
      let penalty = 0;
      for (const cost of state.recent) penalty += cost;
      const seen = counts.get(a.post.source) ?? 0;
      const repeated = recentSources.get(a.post.source) ?? 0;
      const sourceCost =
        available.size > 1
          ? Math.min(24, repeated * 5 + (seen - floor) * 9) +
            (seen >= 12 ? 55 : 0)
          : repeated * 5;
      a.sourcePenalty = (sourceCost * c.diversity) / 100;
      penalty += sourceCost;
      if ((pageCreators.get(a.post.creator) ?? 0) >= 2) penalty += 55;
      a.penalty = (penalty * c.diversity) / 100;
      if (
        mode === "latest" ||
        (fresh && !covering) ||
        a.score - a.penalty > best
      ) {
        covering = fresh;
        best = a.score - a.penalty;
        index = i;
        if (mode === "latest") break;
      }
    }
    if (index < 0) break;
    const winner = items.splice(index, 1)[0];
    if (covering)
      winner.topicSpot = visualSlot
        ? winner.matchedTopics[0]
        : winner.matchedTopics.find((t) => uncovered.has(t));
    if (visualSlot || visual(winner)) showVisual = false;
    if (!covering) uncovered.clear();
    for (const t of winner.matchedTopics) uncovered.delete(t);
    chosen.push(winner);
  }
  return chosen.map(({ unique, raw, values, ...rest }) => rest);
}
export type Ranked = ReturnType<typeof rank>[number] & {
  xyz?: import("./graph-layout").Coordinates;
  postKey?: string;
};
