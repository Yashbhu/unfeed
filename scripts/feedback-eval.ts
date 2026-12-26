import { affinityGraph, type Feedback } from "../lib/graph";
import { base, type Config } from "../lib/model";
import { rank, type History } from "../lib/rank";
import { retrieve } from "../lib/retrieve";
import { topicKeys } from "../lib/topics";
import type { Post } from "../lib/content";

// Reuse every multi-positive judgment as a leave-one-out recommendation task.
// The topic and held-out ids never enter the reader's history or config.
export async function feedbackEval(
  posts: Post[],
  queries: [string, number[]][],
  now: number,
) {
  const ids = new Map(posts.map((p, i) => [p.id, i + 1]));
  const c: Config = { ...base, name: "For you", weights: [38, 18, 29, 10, 5] };
  const trials = queries
    .filter(([, matches]) => matches.length > 1)
    .flatMap(([query, matches]) =>
      matches.map((seed) => ({
        query,
        seed,
        targets: matches.filter((k) => k !== seed),
      })),
    );
  const result = [];
  for (const mode of ["baseline", "hybrid"] as const) {
    const rows = [];
    for (const { query, seed, targets } of trials) {
      const post = posts[seed - 1];
      const feedback: Feedback[] = [
        { kind: "liked", data: post, updated: new Date(now) },
      ];
      const history: History = {
        liked: [post.id],
        authors: [post.creator],
        hidden: [],
        saved: [],
        words: topicKeys(post),
      };
      const pool = await retrieve(c, [], history, false, feedback, now, mode);
      const paths = affinityGraph(feedback, pool.posts, now).paths;
      const top = rank(
        pool.posts,
        c,
        { interests: [], muted: [] },
        history,
        now,
        "personal",
        paths,
        pool.dense,
      )
        .filter((r) => r.post.id !== post.id)
        .slice(0, 5)
        .map((r) => ids.get(r.post.id)!);
      const hits = top.filter((n) => targets.includes(n));
      rows.push({
        query,
        seed,
        top,
        hits: hits.length,
        crossSource: hits.some((n) => posts[n - 1].source !== post.source),
      });
    }
    result.push({
      mode,
      trials: rows.length,
      hit5: rows.filter((x) => x.hits).length,
      crossSourceHit5: rows.filter((x) => x.crossSource).length,
      rows,
    });
  }
  return result;
}
