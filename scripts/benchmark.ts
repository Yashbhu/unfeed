import { feedbackEval } from "./feedback-eval";
import { db } from "../lib/db";
import { base } from "../lib/model";
import { modelId } from "../lib/encoder";
import { clearQueries, retrieve } from "../lib/retrieve";
import { rank, type History } from "../lib/rank";
import { postGraph } from "../lib/vectors";
import judgments from "./judgments.json";
import { writeFileSync } from "node:fs";
const at = "2026-12-26T00:00:00Z",
  now = Date.parse(at);
const blank: History = {
  liked: [],
  hidden: [],
  saved: [],
  authors: [],
  words: [],
};
const modes = ["baseline", "hybrid"] as const;
type Mode = (typeof modes)[number];
const round = (n: number) => Math.round(n * 1000) / 1000;
const mean = (xs: number[]) => round(xs.reduce((a, b) => a + b, 0) / xs.length);
const quantile = (xs: number[], q: number) =>
  round(xs.slice().sort((a, b) => a - b)[Math.ceil(xs.length * q) - 1]);
async function benchmark() {
  const fingerprint = (
    await db.query(
      `select count(*)::int as total,md5(string_agg(p.id,',' order by p.id)) as ids,
 md5(string_agg(p.data::text,',' order by p.id)) as body, count(s.post)::int as indexed
 from posts p left join post_semantics s on s.post=p.id and s.model=$1 join runs r on p.run=r.id and r.provider='mindcase' and r.status='completed' and r.job is not null where not exists(select from removed where target=p.id)`,
      [modelId],
    )
  ).rows[0];
  if (
    fingerprint.total !== 78 ||
    fingerprint.ids !== judgments.corpus ||
    fingerprint.body !== "2dfae73284b68a515ac8aa87e03b36a6" ||
    fingerprint.indexed !== 78
  )
    throw Error("Expected the frozen 78 verified and embedded posts");
  const rows = (
    await db.query(
      "select id,source,data from posts where run is not null and not exists(select from removed where target=id) order by id",
    )
  ).rows;
  if (rows.length !== 78) throw Error("Unexpected extra posts");
  const ids = new Map(rows.map((r, i) => [r.id, i + 1]));
  const queries = judgments.test as [string, number[]][];
  const runs = { baseline: [] as number[], hybrid: [] as number[] },
    warm = structuredClone(runs);
  const answers: Record<Mode, number[][]> = { baseline: [], hybrid: [] };
  async function run(mode: Mode, topic: string) {
    const c = { ...base, name: topic, topics: [topic] };
    const { posts, dense } = await retrieve(c, [], blank, false, [], now, mode);
    const items = rank(
      posts,
      c,
      { interests: [], muted: [] },
      blank,
      now,
      "personal",
      new Map(),
      dense,
    );
    postGraph(
      items.map((r) => r.post),
      dense?.vectors,
    );
    return items.slice(0, 5).map((x) => ids.get(x.post.id)!);
  }
  const startup = performance.now();
  await run("hybrid", "indie games");
  const startupMs = round(performance.now() - startup);
  await run("baseline", "indie games");
  for (let round = 0; round < 8; round++) {
    if (round === 4) for (const [topic] of queries) await run("hybrid", topic);
    for (let i = 0; i < queries.length; i++) {
      for (const mode of (i + round) % 2 ? [...modes].reverse() : modes) {
        if (round < 4) clearQueries();
        const start = performance.now();
        const chosen = await run(mode, queries[i][0]);
        (round < 4 ? runs : warm)[mode].push(performance.now() - start);
        if (round === 0) answers[mode].push(chosen);
        else if (String(answers[mode][i]) !== String(chosen))
          throw Error("Non-repeatable ranking");
      }
    }
  }
  const gain = (i: number) => 1 / Math.log2(i + 2);
  const cases = queries.map(([query, truth], i) => {
    const score = (mode: Mode) => {
      const top = answers[mode][i];
      const hits = top.filter((n) => truth.includes(n));
      return {
        top,
        hits: hits.length,
        precision: round(hits.length / 5),
        recall: truth.length ? round(hits.length / truth.length) : null,
        ndcg: truth.length
          ? round(
              top.reduce(
                (v, n, j) => v + (truth.includes(n) ? gain(j) : 0),
                0,
              ) / truth.slice(0, 5).reduce((v, _, j) => v + gain(j), 0),
            )
          : null,
        sources: new Set(top.map((n) => rows[n - 1].source)).size,
      };
    };
    return {
      query,
      positives: truth.length,
      baseline: score("baseline"),
      hybrid: score("hybrid"),
    };
  });
  const summary = modes.map((mode) => {
    const judged = cases.filter((x) => x.positives);
    return {
      mode,
      ndcg5: mean(judged.map((x) => x[mode].ndcg!)),
      precision5: mean(judged.map((x) => x[mode].precision)),
      recall5: mean(judged.map((x) => x[mode].recall!)),
      queriesWithHit: judged.filter((x) => x[mode].hits).length,
      emptyCorrect: cases.filter((x) => !x.positives && !x[mode].top.length)
        .length,
      sources: mean(judged.map((x) => x[mode].sources)),
      p50ms: quantile(runs[mode], 0.5),
      p95ms: quantile(runs[mode], 0.95),
      cachedP50ms: quantile(warm[mode], 0.5),
      cachedP95ms: quantile(warm[mode], 0.95),
    };
  });
  const feedback = await feedbackEval(
    rows.map((r) => r.data),
    queries,
    now,
  );
  console.table(summary);
  console.table(
    cases.map((x) => [
      x.query,
      x.baseline.hits,
      x.hybrid.hits,
      x.hybrid.top.join(","),
    ]),
  );
  writeFileSync(
    "benchmark-results.json",
    JSON.stringify(
      { fingerprint, modelId, at, startupMs, summary, cases, feedback },
      null,
      2,
    ) + "\n",
  );
}
benchmark()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.end());
