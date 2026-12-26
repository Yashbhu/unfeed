// Called only from verify-graph, which copies verified posts into a disposable schema.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { service } from "../lib/service";
import type { State } from "../app/home";

async function main() {
  assert.equal(process.env.TEST_GRAPH_DB, "1");
  assert.match(
    (await db.query("select current_schema() n")).rows[0].n,
    /^unfeed_graph_/,
  );
  const moment = Date.now();
  Date.now = () => moment;
  const read = () =>
    service(randomUUID(), { op: "read", home: true }) as Promise<State>;
  const first = await read();
  assert.ok(!first.samples && first.items.length > 0);
  let queries = 0;
  db.query = new Proxy(db.query, {
    apply(fn, receiver, args) {
      queries++;
      return Reflect.apply(fn, receiver, args);
    },
  });
  const n = 40,
    parallel = 8;
  for (const mode of ["off", "on"]) {
    process.env.UNFEED_RANK_CACHE = mode;
    const times: number[] = [];
    const before = queries;
    const start = performance.now();
    for (let i = 0; i < n; i += parallel) {
      const views = await Promise.all(
        Array.from({ length: parallel }, async () => {
          const t = performance.now();
          const view = await read();
          times.push(performance.now() - t);
          return view;
        }),
      );
      for (const view of views) {
        assert.deepEqual(view.items, first.items);
        assert.deepEqual(view.links, first.links);
      }
    }
    times.sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        cache: mode,
        readers: n,
        parallel,
        items: first.items.length,
        queries: queries - before,
        medianMs: +times[n / 2 - 1].toFixed(1),
        p95Ms: +times[Math.ceil(n * 0.95) - 1].toFixed(1),
        totalMs: Math.round(performance.now() - start),
      }),
    );
  }
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.end());
