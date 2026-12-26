// One operator-triggered SQL read. No usage endpoint, scheduled process,
// account metadata, provider call or stored monitoring credentials.
import { db } from "../lib/db";

async function usage() {
  const result = await db.query(`
    select pg_database_size(current_database())::text as database_bytes,
      pg_total_relation_size('posts')::text as post_bytes,
      pg_total_relation_size(to_regclass('post_semantics'))::text as vector_bytes,
      (select count(*) from posts p where run is not null and
        not exists(select from removed where target=p.id)) as retained,
      (select count(*) from write_window where person like 'read:%'
        and started > now() - interval '1 hour') as recent_readers,
      (select max(fetched) from posts where run is not null) as last_import,
      numbackends, deadlocks, stats_reset
      from pg_stat_database where datname=current_database()
  `);
  const row = result.rows[0];
  if (!row) throw Error("Statistics unavailable");
  const mib = (bytes: string | null) => +(Number(bytes) / 1048576).toFixed(2);
  console.log(
    JSON.stringify(
      {
        measuredAt: new Date().toISOString(),
        databaseMiB: mib(row.database_bytes),
        postsMiB: mib(row.post_bytes),
        vectorIndexAndTableMiB: mib(row.vector_bytes),
        retainedPosts: Number(row.retained),
        latestImport: row.last_import,
        readerCountersActiveLastHour: Number(row.recent_readers),
        connectionsIncludingThisCheck: row.numbackends,
        deadlocksSinceReset: Number(row.deadlocks),
        statisticsReset: row.stats_reset,
      },
      null,
      2,
    ),
  );
  console.log(
    "Database statistics only. Check the Neon project Usage panel for billable compute, storage and transfer.",
  );
}
usage()
  .catch(() => {
    console.error(
      "Cannot read database statistics. Check the database connection and migrations.",
    );
    process.exitCode = 1;
  })
  .finally(() => db.end());
