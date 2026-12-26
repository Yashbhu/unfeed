import { db } from "../lib/db";
import { sources } from "../lib/content";
import { service } from "../lib/service";
import { schema } from "../lib/model";
import type { Ranked } from "../lib/rank";
async function evaluate() {
  const counts = await db.query(
    "select p.source,count(*)::int n from posts p join runs r on r.id=p.run where r.status='completed' and r.job is not null group by p.source",
  );
  console.table(counts.rows);
  if (
    !counts.rows.length ||
    counts.rows.some((r) => !sources.includes(r.source) || r.n < 3)
  )
    throw Error(
      "Need at least three verified live posts per source. Sample data excluded.",
    );
  const catalog = (
    await db.query(
      "select config from algorithms where owner='system' and public and catalog_rank is not null order by catalog_rank",
    )
  ).rows;
  if (!catalog.length) throw Error("No indexed feeds");
  for (const c of catalog.map((row) => schema.parse(row.config)))
    for (const order of ["personal", "latest", "relevance"] as const) {
      const result = await service("quality-check", {
        op: "read",
        preview: c,
        order,
      });
      if (!("items" in result) || result.samples)
        throw Error("Refusing sample data");
      const top = result.items.slice(0, 10) as Ranked[];
      const relevant = top.filter((r) => r.hits.length || r.neighbors.length);
      console.log(c.name, order, {
        coverage: top.length,
        topicMatches: relevant.length,
        creators: new Set(top.map((r) => r.post.creator)).size,
        sources: new Set(top.map((r) => r.post.source)).size,
      });
      console.table(
        top.map((r) => ({
          url: r.post.url,
          ageHours: Math.round(
            (Date.now() - Date.parse(r.post.date)) / 3600000,
          ),
          score: (r.score - r.penalty).toFixed(1),
          topic: r.hits.join(","),
        })),
      );
      if (
        new Set(top.map((r) => r.post.id)).size !== top.length ||
        top.some(
          (r) =>
            !Number.isFinite(r.score) || !c.sources.includes(r.post.source),
        ) ||
        (c.strict && relevant.length !== top.length)
      )
        throw Error("Ranking invariants failed");
    }
}
evaluate()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.end());
