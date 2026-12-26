import type { Feedback } from "./graph";
import { layoutRows } from "./graph-layout";
import { languageFilter } from "./language";
import { base, type Config, type Pref } from "./model";
import { rank, type History } from "./rank";
import { retrieve } from "./retrieve";
import { defaults, type Tuning } from "./tuning";
import { postGraph } from "./vectors";

export const defaultHome: Config = {
  ...base,
  name: "For you",
  weights: defaults.weights,
  diversity: defaults.diversity,
};

export function emptyHistory(): History {
  return {
    liked: [],
    less: [],
    negative: [],
    hidden: [],
    saved: [],
    authors: [],
    words: [],
  };
}

type Context = {
  prefs: Pref;
  history: History;
  feedback: Feedback[];
  originals: Set<string>;
  order?: "personal" | "latest" | "relevance";
  tuning?: Tuning;
  preview: boolean;
  scoresOnly?: boolean;
};

// Both paths use the same retrieval, scoring, explanations and graph layout.
// The shared path takes a published recipe, never a reader's context.
export async function computeRanking(
  c: Config,
  now: number,
  samples: boolean,
  context?: Context,
  hasIndex?: boolean,
) {
  const prefs = context?.prefs ?? { interests: [], muted: [] };
  const history = context?.history ?? emptyHistory();
  const feedback = context?.feedback ?? [];
  const tuning = context?.tuning;
  const [retrieved, language, graph] = await Promise.all([
    retrieve(
      c,
      prefs.interests,
      history,
      samples,
      feedback,
      now,
      "auto",
      tuning,
      hasIndex,
    ),
    context?.preview ? undefined : languageFilter(prefs.language),
    feedback.length ? import("./graph") : undefined,
  ]);
  const { posts, dense } = retrieved;
  const candidates = context?.originals.size
    ? posts.filter((p) => !context.originals.has(p.id))
    : posts;
  const affinity = graph?.affinityGraph(feedback, candidates, now, tuning);
  const items = rank(
    candidates,
    c,
    prefs,
    history,
    now,
    context?.order,
    affinity?.paths ?? new Map(),
    dense,
    language?.matches,
    tuning,
  );
  // The comparison view only needs scores, never edges or coordinates.
  const network = context?.scoresOnly
    ? { links: [], graph: {} }
    : postGraph(
        items.map((x) => x.post),
        dense?.vectors,
      );
  return {
    degraded: "degraded" in retrieved && retrieved.degraded === true,
    result: {
      items: context?.scoresOnly ? items : layoutRows(items, network.links),
      ...network,
      ...language?.summary(),
      signals: affinity?.topics ?? [],
      semantic: !!dense,
    },
  };
}
