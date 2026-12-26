# Shared library and sync

One PostgreSQL database holds public posts, embeddings and the import ledger. Every worker must use the same database as the reader. Keep the ledger when migrating. Independent ledgers can each spend the full allowance.

## What a reader sees

| Action | Result |
| --- | --- |
| Open a feed | Rank stored posts using the reader's settings and feedback. Missing coverage can mean an empty feed. |
| Save sources, interests or a feed | Signed-in readers request missing coverage. The feed opens with available posts. |
| Scroll | Show 20 posts at a time. Extend the ranked list in steps of 60 up to 240, or stop when matches run out. Scrolling alone requires no provider call. |
| Refresh | Sign in to check eligible free sources, then read the shared library. Reuse the displayed result if the private change token still matches. |
| Leave the reader open | Signed-in reading activity checks after 60 seconds, or after 15 seconds since the last check when returning to the tab. Idle and hidden tabs do no background polling. New matches are offered without moving the reading position. |
| Pause imports | Previously imported posts remain available. Details shows the most recent import per selected source. Archive marks publication dates over 30 days before the current UTC day. |

On Ranked Home, interest matches come first. The labeled Beyond your topics section offers additional posts from allowed sources. On topic only removes this section. Custom feeds, Liked topics, latest sorting and preview keep their own filters. Graph layout and edges are computed per 60-post block. When the list expands, the server rechecks access and the client preserves the order of retained posts.

Guests can browse and preview stored posts. The server rejects a refresh from a guest or expired session before checking sources or recording demand. For members, tapping Refresh or continuing to read Home or a visible public feed checks its eligible free sources. An explicit tap on a public feed also signals demand. Passive reads never create paid work. A single reader can add verified public posts to everyone's library. Another reader sees them on their next check if they match their settings and rank high enough. There is no transfer of a reader's personal rankings, likes or private topics. The background adapters send fixed feed addresses, a public GitHub repository discovery query, numeric Hacker News story IDs and previously verified public YouTube channel IDs. A cold check allows three seconds of upstream time. Failures leave the previous library readable. Sample-only databases stay offline.

Only the separate worker can submit a Mindcase search. The browser never receives a provider key. Browser checks still use app and database resources. Ranked responses are private and cannot be shared through a CDN. The change token covers the reader, visible feed recipes, personal feedback and settings, library changes and a 15-minute clock for time decay. Fixed date windows, saved pages and previews bypass the shortcut. The coverage stamp includes source receipts and indexed vector revisions when the vector table is available.

## Direct topic searches

The 28 catalog entries describe import formats. Stored coverage, a working search connection and an approved paid search are different things. The source picker shows which services can look for new posts by topic on this deployment. A saved selection can remain empty.

- **Find new posts for my topics** appears for signed-in readers in setup, Tune feed and the feed editor. New topics start with the option on. Existing private selections require enabling it. A fork starts with the option off. Changing the option does not authorize paid searches.
- A committed save or an authenticated active refresh resolves the current topics, source choices, ownership, date window and muted terms from PostgreSQL. Direct searches are scoped to the owner. Guests, previews, public visitors, passive reads and sample databases do not start searches.
- The authenticated server sends topic words to fixed public endpoints. It excludes handles, links, long numbers, query operators and long phrases. Protected API tokens stay on the server. The shared ledger stores a normalized topic digest and a response digest. Anyone using Unfeed can see the imported public posts.
- Direct coverage targets six recent matches per source and term by default. Partial hits reduce the number of new rows. Two accounts can share one reservation. The service records failures for 15 minutes and completed checks for four hours, including empty results. It checks at most two terms per source and eight pairs per request, with four requests in parallel and a shared 3.9 second upstream deadline. Each account has 12 checks per ten minutes. Limits apply across users too, at five checks per source per minute and 240 per day, or 80 for YouTube. The app limits Instagram to 30 distinct searches over seven days. Other clients can consume provider quotas independently.
- Newly discovered Pins without publication metadata show **Found** with the time first seen. They receive zero freshness credit. Other ingested results require a publication date. Direct imports require a matching title or caption and a validated canonical link. No article body scraping, browser sessions or private API endpoints.
- Saved changes produce demand for remaining gaps only. The separate paid worker still requires credentials, operator-approved topics and a positive budget. The scheduled free publisher checks work independently of reader queries.

Run `npm run setup` on a new database. Existing deployments can install only the idempotent `topicSchema` export from `scripts/topic-schema.ts` as schema owner. It grants the web role permission to execute two bounded functions. Keep direct table writes disabled. The app runs without the optional credentials below. Enable a protected connector only with permission for the intended public display and storage.

| Direct source | Configuration |
| --- | --- |
| Google News, Medium | Public search RSS and [tag feeds](https://help.medium.com/hc/en-us/articles/214874118-Using-RSS-feeds-of-profiles-publications-and-topics). Headlines and canonical links. |
| GitHub, Hacker News | Public [repository search](https://docs.github.com/en/rest/search/search#search-repositories) and [Algolia story search](https://hn.algolia.com/api). |
| Instagram | Approved [hashtag search](https://developers.facebook.com/docs/instagram-api/guides/hashtag-search/), IG_SEARCH_TOKEN, IG_SEARCH_USER_ID, IG_GRAPH_VERSION. Uses recent hashtagged posts. |
| Pinterest | PINTEREST_SEARCH_TOKEN with approved [partner search access](https://github.com/pinterest/pinterest-python-generated-api-client/blob/main/docs/SearchApi.md#search_partner_pins). US search, ten summaries maximum. |
| Threads | THREADS_SEARCH_TOKEN for [keyword search](https://www.postman.com/meta/threads/request/34203612-b3b2c12a-7ce6-4d86-a3c6-6d31e3b66ea1). |
| YouTube | YOUTUBE_SEARCH_KEY for [video search](https://developers.google.com/youtube/v3/docs/search/list). Existing channel Atom imports continue without it. |

The protected adapters are contract-tested with fixtures. The presence of a credential does not prove access. Failed checks leave the existing library intact.

## Source selections

1. Save a platform or topic change in Home or setup, save a new feed, change its platforms or topics, or follow a feed. For a signed-in account, the server reads committed choices, honors global platform restrictions, and skips paused accounts. Guests, drafts, name changes, scrolls and unrelated saves cannot trigger a purchase. Saving topics without a platform list checks only sources already represented in the library. Explicitly selecting all includes empty sources.
2. PostgreSQL checks verified, nonremoved posts for each selected source and topic. It reuses older imports and recognizes a joined hashtag. Without topics, any verified post on that platform counts. This shared check measures supply before private filters, deduplication and ranking. The row target is a coverage goal. It does not guarantee a number of visible posts.
3. With direct topic search on, check the selected search services for matching posts. Other selections try the shared free adapters first for Hacker News, YouTube and the six publisher sources. Recheck coverage after those calls. Hacker News and all six publisher sources stay direct only. The existing YouTube search connector can cover missing topics beyond known channels.
4. Missing pairs get two-hour markers in write_window. The key includes the account, scope, source and normalized topic digest. Repeat saves within 15 minutes reuse the marker. PostgreSQL sends one empty notification on unfeed_selection for a batch of new markers. The worker sees only the aggregate view. It rechecks current choices and compares digests to its approved list. Unknown topics remain library-only. A source without a topic uses the first approved label as a single starter search. Choose that label deliberately.
5. A worker quotes only missing rows, checks the provider schema, then checks demand and coverage again under the ledger lock. A smaller gap reduces both the reservation and the outgoing row limit. Completed, empty and failed searches suppress repeat scheduled work for that query for at least two hours. Source-wide cooldowns and pending-job blocks also apply. The daily and cumulative caps can prevent some or all jobs. The provider may return duplicates or fewer usable rows.
6. After saving, the visible reader checks the database up to five times over 135 seconds. These checks authorize no imports. An empty feed fills automatically. A populated feed offers new matches without moving the reading position. Normal activity checks continue after this short window.

### Rollout

- Replace the feed_sync_demand view in [grants.sql](scripts/grants.sql) as database owner before starting the new restricted worker. Its selection_v1 field prevents use of the older generic write-based view. The existing write_window table and its expiry index need no change.
- Set the same UNFEED_ROWS_PER_SOURCE (default 3) and optional UNFEED_SOURCE_LIMITS on the reader and worker. The hosted workflow uses three. The paid key, approved labels and spending cap belong only on the worker.
- Choose one scheduler. For immediate wake-ups run `npm run refresh -- --watch` with a dedicated session-capable PostgreSQL connection, or enable the Compose sync profile. The listener coalesces notifications and rescans every five minutes. A transaction pool is unsuitable for LISTEN. For serverless hosting, `npm run refresh -- --scheduled` drains the same durable requests when the scheduled workflow runs. There can be a delay before the first batch.
- Run `npm run refresh -- --check` first. Check shows demand and eligible work without calling the provider. Keep paid sync disabled on an unreconciled database. A zero daily budget always prevents purchases.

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

- The web deployment has no ingestion timer. A separate worker can invoke `npm run refresh -- --scheduled` every five minutes against the same PostgreSQL database. The opt-in Compose `sync` profile uses the notification listener. Use one scheduler. Leave the profile off until spending is approved.
- Supply a worker-only MINDCASE_API_KEY, an approved UNFEED_TOPICS list, selected UNFEED_SOURCES and a positive daily reservation cap in microdollars. In Compose, rerun the migration service to install the restricted views. Plain `npm run refresh` and `--probe` are manual paid commands that bypass the demand filter. They still respect reuse, unresolved jobs and budgets.
- A reader contributes at most one vote per platform and topic across matching selections. A manual public feed refresh contributes an extra aggregate vote per feed and source for two hours. This public signal expires if the feed becomes private or is removed.
- The oldest eligible searches go first, with never-requested pairs first, then higher demand, less coverage and lower typical cost for ties. A scheduled slot can import one topic on up to six sources. Each source has its own job. Scheduled cooldowns cover the whole source, even across topics, including empty results and failures. A pending job blocks further scheduled requests for that source until reconciled. Explicit manual commands check the same cooldown for the normalized topic and source and keep their six-hour rotation slots. An optional UNFEED_REUSE_HOURS value of 6–168 raises the minimum across tiers. Scheduled gap checks use all retained verified matches. Operator-initiated manual searches keep their existing recent-coverage window. Expiry makes work eligible, without guaranteeing an import at that time.
- A transaction lock checks duplicate searches and the rolling rate, daily and cumulative limits together. An unresolved job blocks repeat purchases beyond the reuse window. Reconcile it using the original job ID as described in [LAUNCH.md](LAUNCH.md). The cumulative test cap remains $0.25. A stopped worker, full budget or unavailable source leaves existing posts readable.
- A paid source can return old or overlapping posts. Stable post IDs prevent duplicate storage. The provider may still charge for returned rows. Upstream edits and deletions are not streamed.

## Refresh frequency

These are Unfeed's defaults. A successful import is never guaranteed. The planner compares the flat fee plus three rows in the [connector catalog](lib/platforms.ts). A smaller gap changes the reservation amount without shortening the cooldown. The actual contract and the locked budget still govern each purchase.

| Typical three-row maximum | Minimum between scheduled checks per source | Example |
| --- | --- | --- |
| Direct, no Mindcase | 1 min shared, 5 min backup | Hacker News, YouTube channel uploads and six publisher sources |
| Direct publishers | 3 min per source, up to two checks per minute while reading, 5 min backup | GitHub, Medium, Substack, Google News, News and Crypto News |
| Up to $0.002 | 5 min | YouTube topic search |
| Up to $0.005 | 10 min | X, Substack |
| Up to $0.010 | 20 min | Instagram |
| Up to $0.016 | 6 h | Reddit |
| Up to $0.030 | 12 h | Telegram |
| Above $0.030 | 24 h | Weibo |

The current demand view excludes legacy guest activity and uses member-refresh signals. For existing hosted databases, apply [shared-refresh.sql](scripts/shared-refresh.sql) and [youtube-feed.sql](scripts/youtube-feed.sql) as schema owner and replace the feed_sync_demand view from [grants.sql](scripts/grants.sql). Both the web and worker roles need EXECUTE on unfeed_claim_hn, unfeed_finish_hn, unfeed_claim_videos and unfeed_finish_video. Keep direct writes to posts and runs disabled on the web role. The database hands out a single-use ticket valid for one minute. Each ticket allows one zero-cost receipt with at most two Hacker News discussions or one video for the assigned channel. The server checks the upstream identity and the database checks the permitted fields and URL. A failed or abandoned ticket still counts toward the one-minute window. Only the worker builds new dense embeddings and generated collections. Fresh posts are available for regular retrieval immediately after commit.

## Verification checklist

- [x] Simulated contracts for all 21 eligible scheduled searches and direct sources. Checked notification delivery, concurrent workers, partial coverage during a schema check, cancellation, unrelated saves and zero-budget blocking in isolated PostgreSQL.

- [x] Simultaneous readers, single-use tickets across database connections, rejected links, paid source spacing, public demand expiry conditions and free source outage fallback in isolated PostgreSQL tests.
- [x] Competing workers, repeated slots, expiry, empty imports, unresolved charges, per-source limits and budget exhaustion with mocked provider responses.
- [x] Distinct active readers, restricted aggregate view, removals, private feedback, preference changes and conditional refresh.
- [x] Local pgvector ranking with the retained 78 posts and a zero provider budget.
- [ ] Enable paid sync only after explicit approval and reconciliation of the production ledger.

## Fast change checks

The database owner applies [graph-revision.sql](scripts/graph-revision.sql) once after schema and vector setup. Local setup and embedding scripts do this automatically. On existing Neon installations run only that statement as the owner in the dedicated Unfeed schema, then restart or deploy the reader. No application credential change is needed. The web role reads one revision row. Only a database trigger may update that row on behalf of an importer.

A statement changing posts, import runs, removals or indexed vectors replaces the revision inside the writing transaction. Rollback restores the old value. Warm readers reuse only the small public coverage summary for a matching revision, with fresh visibility and reader checks. The first reader on a new instance or after a write rebuilds that summary. Concurrent cold readers can each do that work. A new deployment against an unmigrated database falls back to computing the full digest on each read. Keep all triggers enabled while the optimized reader is serving requests.

## Day-one hosted imports

[Shared library](.github/workflows/library.yml) requests a run on the default branch every five minutes even when paid sync is off. GitHub can delay scheduled work. These are eligibility windows shared across all readers, not promised delivery times. The workflow has read-only repository permissions. Only the two ingestion steps receive the restricted PostgreSQL connection. The worker role can access public posts, embeddings, receipts, removal IDs, aggregate demand and generated collections. It cannot read individual preferences, reactions, accounts or private algorithms.

- [x] Run the [official Hacker News API](https://github.com/HackerNews/API) adapter without Mindcase credentials. Share one rolling one-minute window with the reader. Inspect the first 20 top-story IDs, then request at most two previously unseen items. Retain only valid public discussions up to seven days old. Do not fetch linked sites. Write the receipt and posts atomically. Rejected IDs may be checked on a later run. Successful imports do not continuously refresh scores or detect subsequent upstream deletions. Local removals still apply.
- [x] Check [YouTube channel feeds](https://developers.google.com/youtube/v3/guides/push_notifications) from completed public imports for reader-initiated checks. Each shared window rotates up to three channels, least recently checked first, from up to 300 channels. Wait at least five minutes per channel. Twenty-three channels take eight successful rounds to scan. Each channel ticket accepts the newest unseen public video up to seven days old. Duplicate IDs preserve the existing record. An upload check cannot discover a new channel. Missing metrics are not displayed. Limit XML bodies to 512 KiB and reject redirects, DTDs and mismatched channel or video IDs.
- [x] The direct job has its own zero-cost ledger entries. Embedding failures can be repaired by rerunning the job. Neither an empty slot nor a failure initiates a paid fallback.
- [x] Scheduled paid sync excludes Hacker News and the six direct publisher sources. YouTube search remains a separate opt-in paid operation. Spend only on the remaining row target after matching existing coverage. A provider can still return duplicate or older rows. Explicit manual searches keep their original limits.
- [ ] Paid sync stays off until an operator adds a rotated MINDCASE_API_KEY as a GitHub Actions secret, sets UNFEED_TOPICS to reviewed comma-separated topics, sets UNFEED_DAILY_MICROS to an approved positive amount, and sets UNFEED_PAID_SYNC to enabled. The cumulative $0.25 testing cap still applies across all runs. No personal text is submitted automatically. Do not run a second scheduler.
- [ ] For future deployment, provision an isolated login with the worker grants from scripts/grants.sql. Store its TLS-verified connection as the UNFEED_WORKER_DATABASE_URL repository secret. Never put the owner's URL in the worker.


## Shared publisher checks

- [x] Install [publisher-schema.ts](scripts/publisher-schema.ts) via setup as schema owner before deploying the reader and the worker. New installations need the two function grants in grants.sql. Existing public installations with unfeed_web and unfeed_worker receive those grants in the migration. No new direct table writes are granted to the reader.
- [x] The first successful background import activates reader checks. Each minute of signed-in activity can check up to two eligible platforms, least recently checked first. Restrict to the current feed, preferences and source filter. Checks time out after 2.7 seconds. The background worker checks all six eligible platforms with six-second deadlines. Both use the same three-minute cooldown per platform, including failures. The first successful check can import at most two recent posts per source and later checks use the same limit. No caller triggers a paid fallback.
- [x] Validate exact upstream addresses, publisher URLs, IDs, date, body size, receipt hash and single-use tickets. PostgreSQL commits accepted posts and receipts atomically. Repeated IDs keep their existing receipt and fetch date. Removed IDs stay removed. Check public endpoint compatibility, subscriber access, retention and takedown requests before expanding coverage. The reader does not detect subsequent upstream edits or removals automatically.
- [x] Verify the above with tests/publishers.test.ts and an isolated real import. Six upstream responses yielded eleven verified posts and a repeat check made zero upstream calls. This is one observed sample. The workflow may be delayed, platforms can throttle requests and a check may produce no new posts.


## Launch coverage

- [x] The scheduled worker also checks the verified public channel list in [channels.ts](lib/channels.ts). Up to eight channels per round, two in flight, four unseen videos per channel, 30 minutes between checks. Each validated response has one zero-cost receipt. The RSS and GitHub workers choose the two newest unseen entries from up to 48 verified candidates. Existing posts and removal records are skipped.
- [x] Suggested and Surprise me use evidence from recent verified directory excerpts. Search and other sorting modes still allow fetching niche feeds by name. Hidden posts, language settings and semantic similarity can make a reader’s final count different from the directory indication.
- [x] A non-strict topic can match a manually reviewed YouTube channel category. The reason is shown in Why this post. The channel label cannot satisfy required phrases, bypass exclusions or change a published recipe. Strict mode checks the post itself.
- [x] Switching feeds uses a cancellable request with a 15-second deadline on mobile browsers. Empty feeds check the library again when reopened.
- [ ] Expanding to arbitrary topics still depends on verified coverage. There is no paid fallback when a query has no results.
