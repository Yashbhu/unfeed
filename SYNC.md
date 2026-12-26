# Shared library and sync

One PostgreSQL database holds public posts, embeddings and the import ledger. Every worker must use the same database as the reader. Keep the ledger when migrating. Independent ledgers can each spend the full allowance.

## What a reader sees

| Action | Result |
| --- | --- |
| Open a feed or save an interest | Rank stored posts using the reader's settings and feedback. Missing coverage can mean an empty feed. |
| Scroll | Reveal more of the current ranked set, 20 at a time, up to 60. |
| Refresh | Check PostgreSQL. Reuse the displayed result if the private change token still matches. |
| Leave the reader open | Active reading checks at most once every ten minutes, or on return after five minutes. Idle and hidden tabs do no background polling. New matches are offered without moving the reading position. |
| Pause imports | Previously imported posts remain available. See the last library import under Details. |

None of these actions sends a Mindcase request. There is no streaming connection. Browser checks still use app and database resources. Ranked responses are private and cannot be shared through a CDN. The change token covers the reader, visible feed recipes, personal feedback and settings, library changes and a 15-minute clock for time decay. Fixed date windows, saved pages and previews bypass the shortcut. The coverage stamp includes source receipts and indexed vector revisions when the vector table is available.

## No-spend checks

Set the worker's database connection to the reader's PostgreSQL instance. Use the same retained receipts. Keep the key off the web server. Replace any key previously pasted into chat before resuming.

```sh
# Example operator choices. Change both lists to suit the audience.
export UNFEED_TOPICS='open source,indie games'
export UNFEED_SOURCES='X,YouTube,Reddit'
export UNFEED_SOURCE_LIMITS='X=12,YouTube=13,Reddit=1'
export UNFEED_DAILY_MICROS=0
npm run refresh -- --plan
npm run refresh -- --check
```

The plan uses configured reservation amounts offline. Check reads only PostgreSQL and shows per-source demand, coverage and the selected batch. Both commands work without a key. With a zero budget no search is selected for purchase. The cost estimates use the local catalog. Every actual job checks the provider contract before reserving.

## Optional paid sync

- The web deployment has no ingestion timer. A separate worker can invoke `npm run refresh -- --scheduled` every six hours against the same PostgreSQL database. For a self-hosted Compose deployment, the opt-in `sync` profile runs once at startup and sleeps six hours between checks. Use one scheduler. Leave the profile off until spending is approved.
- Supply a worker-only MINDCASE_API_KEY, an approved UNFEED_TOPICS list, selected UNFEED_SOURCES and a positive daily reservation cap in microdollars. In Compose, rerun the migration service to install the restricted views. Plain `npm run refresh` and `--probe` are manual paid commands that bypass the demand filter. They still respect reuse, unresolved jobs and budgets.
- An app visit or interaction within the last day qualifies a reader using the existing short-lived write counter. Polling and pagination do not renew it. Saved interests, owned feeds and followed public feeds contribute at most one vote per reader, topic and eligible source. Paused readers, removed feeds and unused system collections do not contribute. The worker view returns counts by topic digest and platform. Treat these aggregates as private. Only exact normalized matches to approved search terms can be sent.
- The oldest eligible searches go first, with never-requested pairs first, then higher demand and less coverage for ties. A scheduled slot can import one topic on up to six sources. Each source has its own job. A matching receipt blocks another search for 24 hours by default, including empty results and failures. Set UNFEED_REUSE_HOURS to 6–168. Fresh verified phrase matches from other imports can also cover the requested row count. Expiry makes work eligible, without guaranteeing an import at that time.
- A transaction lock checks duplicate searches and the rolling rate, daily and cumulative limits together. An unresolved job blocks repeat purchases beyond the reuse window. Reconcile it using the original job ID as described in [LAUNCH.md](LAUNCH.md). The cumulative test cap remains $0.25. A stopped worker, full budget or unavailable source leaves existing posts readable.
- A paid source can return old or overlapping posts. Stable post IDs prevent duplicate storage. The provider may still charge for returned rows. Upstream edits and deletions are not streamed.

## Verification checklist

- [x] Competing workers, repeated slots, expiry, empty imports, unresolved charges, per-source limits and budget exhaustion with mocked provider responses.
- [x] Distinct active readers, restricted aggregate view, removals, private feedback, preference changes and conditional refresh.
- [x] Local pgvector ranking with the retained 78 posts and a zero provider budget.
- [ ] Enable paid sync only after explicit approval and reconciliation of the production ledger.
