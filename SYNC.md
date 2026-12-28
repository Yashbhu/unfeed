# Shared library and sync

One PostgreSQL database holds public posts, embeddings and the import ledger. Every worker must use the same database as the reader. Keep the ledger when migrating. Independent ledgers can each spend the full allowance.

## Live Mindcase

Install `mindcaseSchema` from [the migration](scripts/mindcase-schema.ts) as schema owner. New installations use `npm run setup`. The web role gets execute access to two functions and no direct writes to posts or runs. Configure a server-only `MINDCASE_API_KEY` and set `UNFEED_LIVE_MICROS` to the same positive daily limit as the worker, at most 21200. Unset or zero disables this path. Disable `UNFEED_PAID_SYNC` separately for the scheduled worker.

The server checks verified shared posts in the selected window across the 28 Mindcase connectors. For signed-in, opted-in builds, manual refreshes and explicit Discover misses it quotes at most two topic and source pairs, prioritizing the largest gaps, earlier topics and lower cost. It checks balance and contract before claiming up to three missing rows per pair. The ledger lock protects the $0.25 cumulative testing limit, UTC daily allowance and six starts per minute. Live lookups additionally allow four starts per reader per ten minutes. The ledger stores a topic digest. A matching live job suppresses repeat live purchases for two hours, and pending reservations block repeats until reconciled.

Mindcase gets only topic words and fixed search parameters. Verified results enter the shared library. Direct adapters can fill remaining gaps. Empty and uncertain jobs keep their reservation. For a timeout with a known job ID, review the receipt before using `npm run refresh -- --recover RUN_UUID`. Never replay an ambiguous purchase.

- [x] Test offline with disposable PostgreSQL and simulated provider responses in [live-mindcase.test.ts](tests/live-mindcase.test.ts). Check all 28 quotes, cross-reader reuse, consent, source restrictions, fallback, pricing and overrun handling.

## What a reader sees

| Action | Result |
| --- | --- |
| Open a feed | Rank stored posts using the reader's settings and feedback. Missing coverage can mean an empty feed. |
| Save sources, interests or a feed | Signed-in readers request missing coverage. The feed opens with available posts. |
| Scroll | Show 20 posts at a time. Extend the ranked list in steps of 60 up to 240, or stop when matches run out. Near the end, a signed-in reader who enabled topic search can check the next free page. Guests always stay in the library. |
| Refresh | Signed-in manual refresh can check Mindcase for opted-in saved topics, then use direct adapters. Passive refresh uses direct adapters only. |
| Leave the reader open | Signed-in reading activity checks after 60 seconds, or after 15 seconds since the last check when returning to the tab. Idle and hidden tabs do no background polling. New matches are offered without moving the reading position. |
| Pause imports | Previously imported posts remain available. Details shows the most recent import per selected source. Archive marks publication dates over 30 days before the current UTC day. |

On Ranked Home, interest matches come first. The labeled Beyond your topics section offers additional posts from allowed sources. On topic only removes this section. Custom feeds, Similar, latest sorting and preview keep their own filters. Graph layout and edges are computed per 60-post block. When the list expands, the server rechecks access and the client preserves the order of retained posts.

Guests can browse and preview stored posts. The server rejects a refresh from a guest or expired session before checking sources or recording demand. For members, tapping Refresh or continuing to read Home or a visible public feed checks its eligible free sources. An explicit tap on a public feed also signals demand. Passive reads never create paid work. A single reader can add verified public posts to everyone's library. Another reader sees them on their next check if they match their settings and rank high enough. There is no transfer of a reader's personal rankings, likes or private topics. The background adapters send fixed feed addresses, a public GitHub repository discovery query, numeric Hacker News story IDs and previously verified public YouTube channel IDs. A cold check allows three seconds of upstream time. Failures leave the previous library readable. Sample-only databases stay offline.

Only the separate worker can submit a Mindcase search. The browser never receives a provider key. Browser checks still use app and database resources. Ranked responses are private and cannot be shared through a CDN. The change token covers the reader, visible feed recipes, personal feedback and settings, library changes and a 15-minute clock for time decay. Fixed date windows, saved pages and previews bypass the shortcut. The coverage stamp includes source receipts and indexed vector revisions when the vector table is available.

## Shared retrieval

- [x] Search all 28 platform indexes and both archives in PostgreSQL before going upstream. A second GIN index splits paths and punctuation the same way as the reader. Removed records and unverified imports never count toward coverage. Redis holds shared post payloads only.
- [x] Refresh an operator-approved public topic list on the worker without a reader session. Set the GitHub variable `UNFEED_PUBLIC_TOPICS` to comma-separated public labels. The free job rotates through at most 30 approved labels including `UNFEED_TOPICS`, selects up to eight per run and makes up to three passes of ten claims. It shares provider quotas, host cooldowns, cursors and content receipts with signed-in readers. No guest search can start a job. The worker cannot read private profiles.
- [x] For platforms without direct public search, the worker also accepts licensed metadata exports. Set `UNFEED_PUBLIC_COLLECTION` to a reviewed public raw.githubusercontent.com JSON file pinned to a full 40-character commit. The format is an array of up to 250 objects (1 MiB total). Each object has `source` from the 28-platform registry, `public` set to true, and `record` matching that source's input schema in `lib/content.ts`. Only use exports with permission to share, verified against the original posts. Operators attest to origin. The importer checks identity, dates and links, records the content hash and revision, skips existing or removed IDs and never follows embedded links. A new revision is required for new data. Leaving this unset disables collection downloads.
- [x] Check Mindcase for missing opted-in topics before direct adapters. A scheduled worker can independently request approved public topics. Direct indexing continues after a provider failure.
- [x] Apply `topicSchema` in `scripts/topic-schema.ts` as the owner before deploying the worker. The public-topic entry point and cooldown function are restricted to the worker, the internal claim function stays owner-only, and reader access stays limited to signed-in committed selections. Run `tests/shared-retrieval.test.ts` on a disposable database to check parallel requests, reuse, source isolation and removals.

## Using the Unfeed retrieval engine

The worker and signed-in readers share the same PostgreSQL receipts, topic checks, cache, provider cooldowns and cursor validation. Only the worker can submit operator-selected words. Browser traffic can never invoke the operator interface.

Run from a trusted checkout with a configured database. Use `DATABASE_URL` for the worker and leave the restricted `UNFEED_WEB_DATABASE_URL` for the web deployment. This CLI does not load dotenv files.

```sh
npm run --silent retrieve -- --topic skincare --limit 10
npm run --silent retrieve -- --topic skincare --source Mastodon --source PeerTube --limit 10 --refresh
```

The first command reads verified posts only. The second allows one bounded free pass for selected sources with sparse recent coverage. Both return JSON with source modes, completed checks and normalized results with their original URL, provider and retrieval time. Existing verified posts can include historical Mindcase imports. Neither command can purchase data. The command needs the worker role for refresh. Keep it off public request handlers.

For an existing database, apply `scripts/youtube-feed.sql` and then `topicSchema` from `scripts/topic-schema.ts` as the schema owner. Deploy the reader before enabling the updated worker. YouTube rotation accepts independent topic-search receipts, verified collection seeds and historical paid receipts. Feed descendants cannot resubscribe a removed seed.

## Direct topic searches

Unfeed has 32 source choices. The 28 paid connector definitions are separate from four direct-only sources. Eight services support credential-free topic requests. YouTube can also check known channel feeds. Stored coverage, a working search connection and an approved paid search are different things. The source picker shows which services can look for new posts by topic on this deployment. A saved selection can remain empty.

- **Find new posts** appears for signed-in readers when connected sources are available. A fork starts with the option off. Saving topics with this option enabled can use the server budget.
- Press Enter to save interests and open Home with existing posts. A separate authenticated request checks the saved preferences and fills missing coverage. The browser checks the database for new matches during and after the search. Active entry can refresh Home or a feed the reader owns. Guests, previews, passive reads and sample databases do not start searches.
- The authenticated server sends topic words to fixed public endpoints. It excludes handles, links, long numbers, query operators and long phrases. Protected API tokens stay on the server. The shared ledger stores a normalized topic digest and a response digest. Anyone using Unfeed can see the imported public posts.
- Standalone direct searches target 25 matching posts per source and term in the past 24 hours or the reader's shorter window. Continuations target up to 100 matches in the selected window, capped at seven days. Readers share reservations. Imports with new rows have a four-hour cooldown. Empty or failed lookups have a 15-minute cooldown. See [interest lookups](INTERESTS.md) for quotas and limits.
- New Pins without publication metadata and approved archival images show discovery dates. Direct imports require a matching title or caption and a validated canonical link.
- Direct lookups fill remaining gaps. The scheduled publisher checks work independently of reader queries.

Run `npm run setup` on a new database. For existing deployments, install both sets of functions using [the upgrade below](#shared-publisher-checks). Keep direct table writes disabled. The app runs without the optional credentials below. Enable a protected connector only with permission for the intended public display and storage.

| Direct source | Configuration |
| --- | --- |
| Mastodon | [Local public hashtag timelines](https://docs.joinmastodon.org/methods/timelines/#tag) on mastodon.social. Only public originals from unlocked, non-bot accounts with [indexing enabled](https://docs.joinmastodon.org/entities/Account/#indexable). No attached media, sensitive posts or content warnings. |
| PeerTube | Public, non-sensitive, published video metadata via [Sepia Search](https://joinpeertube.org/news/release-sepiasearch). Verify the video, account and channel share a host. Never crawl returned hosts. |
| Medium | Public [tag feeds](https://help.medium.com/hc/en-us/articles/214874118-Using-RSS-feeds-of-profiles-publications-and-topics). Headlines and canonical links. |
| GitHub, Hacker News | Public [repository search](https://docs.github.com/en/rest/search/search#search-repositories) and [Algolia story search](https://hn.algolia.com/api). |
| Art Institute of Chicago, Wikimedia Commons | Public-domain works and CC0 previews with source links. |
| Instagram | Approved [hashtag search](https://developers.facebook.com/docs/instagram-api/guides/hashtag-search/), IG_SEARCH_TOKEN, IG_SEARCH_USER_ID, IG_GRAPH_VERSION. Uses recent hashtagged posts. |
| Pinterest | PINTEREST_SEARCH_TOKEN with approved [partner search access](https://github.com/pinterest/pinterest-python-generated-api-client/blob/main/docs/SearchApi.md#search_partner_pins). US search, ten summaries maximum. |
| Threads | THREADS_SEARCH_TOKEN for [keyword search](https://www.postman.com/meta/threads/request/34203612-b3b2c12a-7ce6-4d86-a3c6-6d31e3b66ea1). |
| YouTube | YOUTUBE_SEARCH_KEY for [video search](https://developers.google.com/youtube/v3/docs/search/list). Without the key, opted-in topic checks use relevant channel feeds. Apply the [publisher and topic upgrade](#shared-publisher-checks) first. The general scheduled channel rotation is independent. |

The protected adapters are contract-tested with fixtures. The presence of a credential does not prove access. Failed checks leave the existing library intact.

## Source selections

1. Save a platform or topic change in Home or setup, create a feed or update an owned feed. The server rechecks saved choices, honors global platform restrictions and skips paused accounts. Guests, drafts, unrelated setting patches and scrolls cannot start a live job.
2. PostgreSQL checks verified, nonremoved posts for each selected source and topic. It reuses older imports and recognizes a joined hashtag. Without topics, any verified post on that platform counts. This shared check measures supply before private filters, deduplication and ranking. The row target is a coverage goal. It does not guarantee a number of visible posts.
3. When topic search and live purchases are enabled, check Mindcase first for up to two gaps. Recheck the shared library before direct searches. Platform-only saves without topics still use the direct adapters and approved worker list.
4. When live purchases are off, eligible gaps can produce two-hour demand markers for the worker after direct checks. The worker sees only aggregate demand and compares topic digests against its approved list.
5. A worker quotes only missing rows, checks the provider schema, then checks demand and coverage again under the ledger lock. A smaller gap reduces both the reservation and the outgoing row limit. Completed, empty and failed searches suppress repeat scheduled work for that query for at least two hours. Source-wide cooldowns and pending-job blocks also apply. The daily and cumulative caps can prevent some or all jobs. The provider may return duplicates or fewer usable rows.
6. After saving, the visible reader checks the database for late arrivals. These bounded checks authorize no imports. An empty feed fills automatically. A populated feed offers new matches without moving the current reading position.

### Rollout

- Replace the feed_sync_demand view in [grants.sql](scripts/grants.sql) as database owner before starting the new restricted worker. Its selection_v1 field prevents use of the older generic write-based view. The existing write_window table and its expiry index need no change.
- Scheduled imports use UNFEED_ROWS_PER_SOURCE (default 3) and optional UNFEED_SOURCE_LIMITS. Live imports request up to three missing rows per topic and platform.
- Choose one scheduler. For immediate wake-ups run `npm run refresh -- --watch` with a dedicated session-capable PostgreSQL connection, or enable the Compose sync profile. The listener coalesces notifications and rescans every five minutes. A transaction pool is unsuitable for LISTEN. For serverless hosting, `npm run refresh -- --scheduled` drains the same durable requests when the scheduled workflow runs. There can be a delay before the first batch.
- Run `npm run refresh -- --check` first. Check shows demand and eligible work without calling the provider. Keep paid sync disabled on an unreconciled database. A zero daily budget always prevents purchases.

## No-spend checks

Set the worker database connection to the same PostgreSQL instance as the reader. Keep the retained receipts. Disable both budgets and omit the key for offline checks.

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
- Supply a server-side MINDCASE_API_KEY, an approved UNFEED_TOPICS list, selected UNFEED_SOURCES and a positive daily reservation cap in microdollars. In Compose, rerun the migration service to install the restricted views. Plain `npm run refresh` and `--probe` are manual paid commands that bypass the demand filter. They still respect reuse, unresolved jobs and budgets.
- A reader contributes at most one vote per platform and topic across matching selections. A manual public feed refresh contributes an extra aggregate vote per feed and source for two hours. This public signal expires if the feed becomes private or is removed.
- The oldest eligible searches go first, with never-requested pairs first, then higher demand, less coverage and lower typical cost for ties. A scheduled slot can import one topic on up to six sources. Each source has its own job. Scheduled cooldowns cover the whole source, even across topics, including empty results and failures. A pending job blocks further scheduled requests for that source until reconciled. Explicit manual commands check the same cooldown for the normalized topic and source and keep their six-hour rotation slots. An optional UNFEED_REUSE_HOURS value of 6–168 raises the minimum across tiers. Scheduled gap checks use all retained verified matches. Operator-initiated manual searches keep their existing recent-coverage window. Expiry makes work eligible, without guaranteeing an import at that time.
- A transaction lock checks duplicate searches and the rolling rate, daily and cumulative limits together. An unresolved job blocks repeat purchases beyond the reuse window. Reconcile it using the original job ID as described in [LAUNCH.md](LAUNCH.md). The cumulative test cap remains $0.25. A stopped worker, full budget or unavailable source leaves existing posts readable.
- A paid source can return old or overlapping posts. Stable post IDs prevent duplicate storage. The provider may still charge for returned rows. Upstream edits and deletions are not streamed.

## Refresh frequency

These are Unfeed's defaults. A successful import is never guaranteed. The planner compares the flat fee plus three rows in the [connector catalog](lib/platforms.ts). A smaller gap changes the reservation amount without shortening the cooldown. The actual contract and the locked budget still govern each purchase.

| Typical three-row maximum | Minimum between scheduled checks per source | Example |
| --- | --- | --- |
| Direct, no Mindcase | 1 min shared, 5 min backup | Hacker News, YouTube channel uploads and five active publisher sources |
| Direct publishers | 3 min per source, up to two checks per minute while reading, 5 min backup | GitHub, Medium, Substack, News and Crypto News |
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
- [x] The hosted workflow tries eligible scheduled Mindcase jobs before direct indexing. The direct step can proceed even when Mindcase is unavailable.
- [ ] Keep the Actions secret rotated and explicitly set UNFEED_DAILY_MICROS for scheduled jobs. Its default is zero.
- [ ] For future deployment, provision an isolated login with the worker grants from scripts/grants.sql. Store its TLS-verified connection as the UNFEED_WORKER_DATABASE_URL repository secret. Never put the owner's URL in the worker.


## Shared publisher checks

For an existing installation use the schema owner connection with `DATABASE_URL` in an isolated migration environment. Leave `UNFEED_WEB_DATABASE_URL` unset there. Run `node --import tsx scripts/apply-search.ts` once before releasing the reader and worker together. This installs both publisher and topic functions in one transaction. It does not load example data or start any crawls. New setups include both sets of functions. Check that the worker has execute permission on `unfeed_publisher_window(text,timestamptz)` and check the next scheduled direct run before declaring the index live.

News cycles through NASA, Global Voices, Mongabay, The Conversation and The Public Domain Review. The direct worker skips Google News. Existing verified links can still be read. The scheduled worker needs only its restricted database login for these five feeds.

- [x] Install [publisher-schema.ts](scripts/publisher-schema.ts) via setup as schema owner before deploying the reader and the worker. New installations need the publisher function grants in grants.sql. Existing public installations with unfeed_web and unfeed_worker receive those grants in the migration. No new direct table writes are granted to the reader.
- [x] The first successful background import activates reader checks. Each minute of signed-in activity can check up to two eligible platforms, least recently checked first. Restrict to the current feed, preferences and source filter. Checks time out after 2.7 seconds. The background worker checks all five active platforms with six-second deadlines. Both use the same three-minute cooldown per platform, including failures. Each check can import up to eight News headlines from one publisher, or two items per other source. No caller triggers a paid fallback.
- [x] Validate exact upstream addresses, publisher URLs, IDs, date, body size, receipt hash and single-use tickets. PostgreSQL commits accepted posts and receipts atomically. Repeated IDs keep their existing receipt and fetch date. Removed IDs stay removed. Check public endpoint compatibility, subscriber access, retention and takedown requests before expanding coverage. The reader does not detect subsequent upstream edits or removals automatically.
- [x] Verify the above with tests/publishers.test.ts and an isolated real import. Six upstream responses yielded eleven verified posts and a repeat check made zero upstream calls. This is one observed sample. The workflow may be delayed, platforms can throttle requests and a check may produce no new posts.


## Launch coverage

- [x] The scheduled worker also checks the verified public channel list in [channels.ts](lib/channels.ts). Up to eight channels per round, two in flight, up to 15 unseen videos per subscribed channel, 30 minutes between checks. Each validated response has one zero-cost receipt. The RSS and GitHub workers choose up to eight unseen News headlines or the two newest unseen entries per other source from up to 48 verified candidates. Existing posts and removal records are skipped.
- [x] Suggested and Surprise me use evidence from recent verified directory excerpts. Search and other sorting modes still allow fetching niche feeds by name. Hidden posts, language settings and semantic similarity can make a reader’s final count different from the directory indication.
- [x] A non-strict topic can match a manually reviewed YouTube channel category. The reason is shown in Why this post. The channel label cannot satisfy required phrases, bypass exclusions or change a published recipe. Strict mode checks the post itself.
- [x] Switching feeds uses a cancellable request with a 15-second deadline on mobile browsers. Empty feeds check the library again when reopened.
- [ ] Expanding to arbitrary topics still depends on verified coverage. Live purchases require an eligible query and remaining budget.

### Shared Mindcase refresh

Idle paid warmups default to disabled. Set `UNFEED_SHARED_REFRESH` to
`enabled` to opt in. Reader requests take
priority. With no eligible requests, one approved topic per invocation can
refresh from X, Reddit and YouTube. Only entries in `UNFEED_TOPICS` matching
`open source`, `AI research` or `indie games` qualify. A shared refresh checks
the previous 24 hours of coverage and jobs for each topic and source and
requests up to three missing rows. The existing $0.25 lifetime reservation
ceiling includes earlier jobs. Set `UNFEED_PAID_SYNC` to `disabled` to stop scheduled purchases.

To measure the first 100 users, save the lifetime totals in the scheduled
worker log at launch and again after 100 additional verified users. Subtract
the starting reported USD from the ending reported USD. Check unpriced jobs
and reconcile any missing charges with the provider before dividing by 100.
Job counts are provider requests for data, not user counts. Balance and
schema checks are excluded.
