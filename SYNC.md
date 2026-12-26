# Shared library and sync

One PostgreSQL database holds public posts, embeddings and the import ledger. Every worker must use the same database as the reader. Keep the ledger when migrating. Independent ledgers can each spend the full allowance.

## What a reader sees

| Action | Result |
| --- | --- |
| Open a feed or save an interest | Rank stored posts using the reader's settings and feedback. Missing coverage can mean an empty feed. |
| Scroll | Reveal more of the current ranked set, 20 at a time, up to 60. |
| Refresh | Check eligible free sources, then read the shared library. Reuse the displayed result if the private change token still matches. |
| Leave the reader open | Active reading checks at most once every ten minutes, or on return after five minutes. Idle and hidden tabs do no background polling. New matches are offered without moving the reading position. |
| Pause imports | Previously imported posts remain available. See the last library import under Details. |

Only tapping Refresh on Home or a visible public feed with Hacker News selected can fetch new stories directly. A single reader can add verified public posts to everyone's library. Another reader sees them on their next check if they match their settings and rank high enough. There is no transfer of a reader's personal rankings, likes or private topics. The free adapter sends only a fixed top-story request and numeric IDs. A cold check allows three seconds of upstream time. Failures leave the previous library readable. Sample-only databases stay offline.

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

- The web deployment has no ingestion timer. A separate worker can invoke `npm run refresh -- --scheduled` hourly against the same PostgreSQL database. For a self-hosted Compose deployment, the opt-in `sync` profile runs once at startup and sleeps one hour between checks. Use one scheduler. Leave the profile off until spending is approved.
- Supply a worker-only MINDCASE_API_KEY, an approved UNFEED_TOPICS list, selected UNFEED_SOURCES and a positive daily reservation cap in microdollars. In Compose, rerun the migration service to install the restricted views. Plain `npm run refresh` and `--probe` are manual paid commands that bypass the demand filter. They still respect reuse, unresolved jobs and budgets.
- An app visit or interaction within the last day qualifies a reader using the existing short-lived write counter. Polling and pagination do not renew it. Saved interests, owned feeds and followed public feeds contribute at most one vote per reader, topic and eligible source. A deliberate public feed refresh contributes one additional anonymous signal per eligible paid source and feed for two hours, regardless of how many people tap. This stores only a public feed ID and a source. It expires automatically and is ignored immediately if the feed becomes private or is removed. Paused readers do not add demand. The worker view returns counts by topic digest and platform. Treat these aggregates as private. Only exact normalized matches to approved search terms can be sent.
- The oldest eligible searches go first, with never-requested pairs first, then higher demand, less coverage and lower typical cost for ties. A scheduled slot can import one topic on up to six sources. Each source has its own job. Scheduled cooldowns cover the whole source, even across topics, including empty results and failures. A pending job blocks further scheduled requests for that source until reconciled. Explicit manual commands check the same cooldown for the normalized topic and source and keep their six-hour rotation slots. An optional UNFEED_REUSE_HOURS value of 6–168 raises the minimum across tiers. Fresh verified phrase matches from other imports can also cover the requested row count. Expiry makes work eligible, without guaranteeing an import at that time.
- A transaction lock checks duplicate searches and the rolling rate, daily and cumulative limits together. An unresolved job blocks repeat purchases beyond the reuse window. Reconcile it using the original job ID as described in [LAUNCH.md](LAUNCH.md). The cumulative test cap remains $0.25. A stopped worker, full budget or unavailable source leaves existing posts readable.
- A paid source can return old or overlapping posts. Stable post IDs prevent duplicate storage. The provider may still charge for returned rows. Upstream edits and deletions are not streamed.

## Refresh frequency

These are Unfeed's defaults. A successful import is never guaranteed. The planner compares the flat fee plus three rows in the [connector catalog](lib/platforms.ts). A smaller gap changes the reservation amount without shortening the cooldown. The actual contract and the locked budget still govern each purchase.

| Typical three-row maximum | Minimum between scheduled checks per source | Example |
| --- | --- | --- |
| Direct, no Mindcase | 5 min on demand, hourly backup | Hacker News |
| Up to $0.002 | 1 h | YouTube |
| Up to $0.005 | 2 h | X, Substack |
| Up to $0.010 | 4 h | Instagram |
| Up to $0.016 | 6 h | Reddit |
| Up to $0.030 | 12 h | Telegram |
| Above $0.030 | 24 h | Weibo |

For existing hosted databases, apply [shared-refresh.sql](scripts/shared-refresh.sql) as schema owner and replace the feed_sync_demand view from [grants.sql](scripts/grants.sql). Both the web and worker roles need EXECUTE on unfeed_claim_hn and unfeed_finish_hn. Keep direct writes to posts and runs disabled on the web role. The database hands out a single-use ticket valid for one minute. Only a zero-cost Hacker News receipt and up to two canonical discussions can be committed. The server checks the upstream identity and the database checks the permitted fields and URL. A failed or abandoned ticket still counts toward the five-minute window. Only the worker builds new dense embeddings and generated collections. Fresh posts are available for regular retrieval immediately after commit.

## Verification checklist

- [x] Simultaneous readers, single-use tickets across database connections, rejected links, paid source spacing, public demand expiry conditions and free source outage fallback in isolated PostgreSQL tests.
- [x] Competing workers, repeated slots, expiry, empty imports, unresolved charges, per-source limits and budget exhaustion with mocked provider responses.
- [x] Distinct active readers, restricted aggregate view, removals, private feedback, preference changes and conditional refresh.
- [x] Local pgvector ranking with the retained 78 posts and a zero provider budget.
- [ ] Enable paid sync only after explicit approval and reconciliation of the production ledger.

## Fast change checks

The database owner applies [graph-revision.sql](scripts/graph-revision.sql) once after schema and vector setup. Local setup and embedding scripts do this automatically. On existing Neon installations run only that statement as the owner in the dedicated Unfeed schema, then restart or deploy the reader. No application credential change is needed. The web role reads one revision row. Only a database trigger may update that row on behalf of an importer.

A statement changing posts, import runs, removals or indexed vectors replaces the revision inside the writing transaction. Rollback restores the old value. Warm readers reuse only the small public coverage summary for a matching revision, with fresh visibility and reader checks. The first reader on a new instance or after a write rebuilds that summary. Concurrent cold readers can each do that work. A new deployment against an unmigrated database falls back to computing the full digest on each read. Keep all triggers enabled while the optimized reader is serving requests.

## Day-one hosted imports

[Shared library](.github/workflows/library.yml) runs on the default branch at minute 23 of each hour UTC, subject to GitHub scheduling delays. The workflow has read-only repository permissions. Only the two ingestion steps receive the restricted PostgreSQL connection. The worker role can access public posts, embeddings, receipts, removal IDs, aggregate demand and generated collections. It cannot read individual preferences, reactions, accounts or private algorithms.

- [x] Run the [official Hacker News API](https://github.com/HackerNews/API) adapter without Mindcase credentials. Share one rolling five-minute window with the refresh button. Inspect the first 20 top-story IDs, then request at most two previously unseen items. Retain only valid public discussions up to seven days old. Do not fetch linked sites. Write the receipt and posts atomically. Rejected IDs may be checked on a later run. Successful imports do not continuously refresh scores or detect subsequent upstream deletions. Local removals still apply.
- [x] The direct job has its own zero-cost ledger entries. Embedding failures can be repaired by rerunning the job. Neither an empty slot nor a failure initiates a paid fallback.
- [x] All other configured sources are eligible for demand-driven paid sync. Spend only on the remaining row target after matching existing coverage. A provider can still return duplicate or older rows. Explicit manual searches keep their original limits.
- [ ] Paid sync stays off until an operator adds a rotated MINDCASE_API_KEY as a GitHub Actions secret, sets UNFEED_TOPICS to reviewed comma-separated topics, sets UNFEED_DAILY_MICROS to an approved positive amount, and sets UNFEED_PAID_SYNC to enabled. The cumulative $0.25 testing cap still applies across all runs. No personal text is submitted automatically. Do not run a second scheduler.
- [ ] For future deployment, provision an isolated login with the worker grants from scripts/grants.sql. Store its TLS-verified connection as the UNFEED_WORKER_DATABASE_URL repository secret. Never put the owner's URL in the worker.
