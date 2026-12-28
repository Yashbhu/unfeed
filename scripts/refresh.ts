import { sharedRefresh, reportUsage } from "../lib/shared-refresh";
import { selectionTarget } from "../lib/source-selection";
import { db } from "../lib/db";
import { approvedTopics, scheduledBatch, sourceLimits } from "../lib/sync-plan";
import {
  refresh,
  cost,
  workerSources,
  batches,
  startsPerMinute,
  availableMicros,
} from "../lib/worker";
async function run(args = process.argv.slice(2)) {
  const { MINDCASE_API_KEY: key, UNFEED_TOPICS: topics } = process.env;

  const scheduled = args.includes("--scheduled") || args.includes("--check");
  // Direct topic checks and the free worker run first. Only remaining,
  // authorized gaps get a demand marker, even for mixed paid/free sources.
  const selected = workerSources(process.env.UNFEED_SOURCES);
  if (args[0] === "--recover" && args.length === 2 && key)
    return refresh(key, "", "", 0, args[1]);
  const probe = args.includes("--probe");
  const rows = probe
    ? 1
    : scheduled
      ? selectionTarget()
      : Number(
          process.env.UNFEED_ROWS_PER_SOURCE?.trim() ||
            (selected.length > 6 ? 3 : 15),
        );
  const limits = sourceLimits(probe ? "" : process.env.UNFEED_SOURCE_LIMITS);
  const plans = batches(selected, rows).map((plan) => ({
    ...plan,
    micros: plan.sources.reduce(
      (total, s) => total + cost(s, limits[s] ?? rows),
      0,
    ),
  }));
  if (args.length === 1 && args[0] === "--plan") {
    console.log(
      "Offline maximum reservations · one eligible batch per five-minute slot",
    );
    for (const [i, p] of plans.entries())
      console.log(
        i + 1,
        p.sources.map((s) => s + " × " + (limits[s] ?? rows)).join(", "),
        "$" + (p.micros / 1e6).toFixed(5),
      );
    console.log(
      "Full rotation",
      "$" + (plans.reduce((total, p) => total + p.micros, 0) / 1e6).toFixed(5),
    );
    return;
  }
  if (
    args.length > 1 ||
    (args.length && !["--scheduled", "--probe", "--check"].includes(args[0]))
  )
    throw Error("Invalid refresh arguments");
  if (!topics) throw Error("Set UNFEED_TOPICS before running");
  const list = approvedTopics(topics);
  if (args.includes("--scheduled") || args.includes("--check")) {
    const cycle = "scheduled" + Math.floor(Date.now() / 300000);
    const remaining = await availableMicros();
    if (!remaining && args.includes("--scheduled")) {
      console.log("Mindcase paused. No remaining reservation budget.");
      return;
    }
    const { jobs, batch, used } = await scheduledBatch(
      list.flatMap((topic) =>
        selected.map((source) => ({
          topic,
          source,
          rows: limits[source] ?? rows,
        })),
      ),
      cycle,
      startsPerMinute,
      ({ source, rows }) =>
        cost(source, rows) <= remaining ||
        (args.includes("--check") && !remaining),
    );
    if (args.includes("--check")) {
      let funds = remaining;
      console.table(
        jobs.map((j) => {
          const job = batch.find(
            (v) => v.source === j.source && v.topic === j.topic,
          );
          const micros = cost(j.source, job?.rows ?? j.rows);
          const selected = !!job && micros <= funds;
          if (selected) funds -= micros;
          return {
            ...j,
            selected,
            rowsRequested: selected ? job!.rows : 0,
            micros,
          };
        }),
      );
      console.log(
        "Maximum under current caps",
        "$" + ((remaining - funds) / 1e6).toFixed(5),
      );
      console.log(
        used ? "Slot already used" : "Maximum before budget checks",
        "$" +
          (
            batch.reduce((sum, j) => sum + cost(j.source, j.rows), 0) / 1e6
          ).toFixed(5),
      );
      return;
    }
    if (!batch.length) {
      if (!used && process.env.UNFEED_SHARED_REFRESH === "enabled")
        return sharedRefresh(key, list, selected, rows, limits);
      console.log(
        used ? "Slot already used" : "No outstanding reader requests",
      );
      return;
    }
    if (!key) throw Error("Set MINDCASE_API_KEY before running");
    return refresh(
      key,
      batch[0].topic,
      cycle,
      rows,
      undefined,
      batch.map((j) => j.source),
      limits,
      { starter: list[0] },
    );
  }
  if (!key) throw Error("Set MINDCASE_API_KEY before running");
  // Count prior slots only. A retry within this slot addresses the same
  // sources even when some of the jobs have already finished.
  const slot = Math.floor(Date.now() / 21600000);
  const prefix = probe ? "probe" : "cycle";
  const round =
    plans.length === 1
      ? 0
      : (
          await db.query(
            "select count(distinct substring(slot from '^([a-z]+[0-9]+)'))::int n from runs where slot like $1 and created<to_timestamp($2) and source=any($3::text[])",
            [
              prefix + "%",
              slot * 21600,
              selected.filter((s) => !["X", "Reddit", "YouTube"].includes(s)),
            ],
          )
        ).rows[0].n;
  const plan = plans[round % plans.length];
  const topic = list[probe ? 0 : slot % list.length];
  await refresh(
    key,
    topic,
    prefix + slot,
    rows,
    undefined,
    plan.sources,
    limits,
  );
}
// Dedicated PostgreSQL session for self-hosted workers. A notification carries
// no user data. Coalesce bursts and rescan on a timer for missed notifications,
// restarts and batches that had to wait for another slot.
async function watch() {
  if (
    !process.env.MINDCASE_API_KEY ||
    !process.env.UNFEED_TOPICS ||
    !(Number(process.env.UNFEED_DAILY_MICROS) > 0)
  )
    throw Error(
      "Sync paused. Missing worker credentials, approved topics or positive budget.",
    );
  const listener = await db.connect();
  let dirty = true;
  let wake: (() => void) | undefined;
  let disconnected = false;
  listener.on("notification", () => {
    dirty = true;
    wake?.();
  });
  listener.on("error", () => {
    disconnected = true;
    wake?.();
  });
  try {
    await listener.query("LISTEN unfeed_selection");
    while (!disconnected) {
      if (!dirty)
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 300000);
          wake = () => {
            clearTimeout(timer);
            resolve();
          };
        });
      wake = undefined;
      if (disconnected) break;
      await new Promise((resolve) => setTimeout(resolve, 1000));
      dirty = false;
      try {
        await run(["--scheduled"]);
      } catch {
        console.warn("Check the sync ledger before the next slot.");
      }
    }
    throw Error("Lost selection listener");
  } finally {
    listener.release(true);
  }
}
(process.argv.length === 3 && process.argv[2] === "--watch" ? watch() : run())
  .then(async () => {
    if (process.argv.includes("--scheduled")) await reportUsage();
  })
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.end());
