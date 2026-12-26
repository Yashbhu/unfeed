# Serving Unfeed posts

## Request flow

1. The importer owns paid calls. Every reader uses the same retained PostgreSQL library. Opening, sorting, paging and reacting make zero provider requests.
2. Resolve the session and consume its read or preview allowance in one statement. Keep the viewer guard. Every API response remains private and uncached by intermediaries.
3. Read the allowed feeds, preferences, feedback fingerprint and corpus version. Return an unchanged marker when eligible. See [sync](SYNC.md) for the transactional revision and fallback digest.
4. For a neutral reader, share the public recipe's computation within a warm process. Concurrent misses share one promise. Entries expire at the next 15-minute boundary or miss on a changed key. Keep 32 entries and 6 MiB at most by serialized size. Never cache private rankings, drafts, sessions or full responses across readers.
5. For personal feeds, load scoped feedback and combine full-text matches, recent posts, creator history, topic vectors and nearest neighbors in one PostgreSQL statement. Union IDs before transferring JSON. Check visibility and embedding versions before reuse. Out-of-channel feedback can contribute a vector without injecting that source's posts. Fallback to lexical retrieval on unavailable vectors. Skip caching degraded results.
6. Reuse only public text features. Restrict RDF candidate edges to topics present in this reader's learned graph. Rank using exact midranks and skip lower scores once they cannot win even at zero penalty. Skip term intersections for unrelated dense pairs and skip graph layout for score comparisons.
7. A browser holding a current view can send up to 60 post fingerprints. After full authorization and ranking the server omits unchanged post bodies and sends the new order, explanations, links and edits. References resolve only against the request's own snapshot. Only returned rows survive. Older clients still get full responses.
8. Reactions can return the refreshed reader after commit, saving a second browser request. Opposite votes remain serialized. Bookmark and hide writes use one atomic statement. If the follow-up read fails, retry the read alone. Saved-library and editor operations keep their separate read paths.

## Measured on 78 verified posts

Local PostgreSQL, local MiniLM, one Node process, no paid retrieval. Each cell is the median of three runs. Each run included four warmups and 24 timed API handler calls per view. The clock, public posts, embeddings and eight reader likes were held fixed. Timings include session resolution, rate accounting and JSON serialization. They exclude HTTP, Vercel startup and browser rendering. Machine load varied across the runs. Use query counts and performance on representative devices to guide further work.

| View | Original median | With concurrent workspace updates | Combined median | Original → combined queries |
| --- | ---: | ---: | ---: | ---: |
| Neutral Home | 30.47 ms | 9.18 ms | 5.53 ms | 6 → 2 |
| Public topic | 15.12 ms | 7.61 ms | 4.39 ms | 7 → 2 |
| Personal Home | 68.47 ms | 92.51 ms | 40.50 ms | 8 → 4 |
| Unchanged Home | 5.49 ms | 5.81 ms | 4.70 ms | 3 → 2 |

The middle build includes the public ranking cache, new graph and revision check added to the workspace while this pass was in progress. Its personal timings were particularly noisy. The full response hashes matched across all three builds after excluding the revision token. The benchmark separately checks the token on unchanged responses. Changing sort reused 57 of 60 posts. The JSON response fell from 85,920 to 41,389 bytes with 1,514 bytes of additional request metadata. These counts precede HTTP compression. The initial view adds a short fingerprint per row.

A separate warm-service test ran 40 neutral reads in batches of eight. The final run took 1,193 ms with shared ranking disabled and 120 ms with it enabled. This measures service calls in one process under local load. It cannot predict capacity across serverless workers.

## Reproduce and check

- Use a disposable local PostgreSQL database named uf_fast_NAME containing only the retained posts and their completed import receipts. Set PGHOST to a local socket directory, localhost or 127.0.0.1. Set PGDATABASE to that name. Leave database URLs, APP_ORIGIN and the provider key unset. Use installed model files and the existing catalog and embedding setup.
- Run `node --import tsx scripts/bench-feed.ts`. This invokes the API handler in a rollback-only transaction. To compare with an older checkout, copy the script and set BENCH_LEGACY=1 to skip the transfer check.
- Run `npm run integration` and `npm run test:graph` in the disposable database. These cover invalidation, rollback, access changes, cache isolation, concurrent reactions and embedding replacements.
- Monitor real first-byte time, bytes transferred, first useful post and interaction latency separately. Recheck on larger libraries and cold workers before changing the cache size, moving regions or adding shared infrastructure.

## Release check on December 26, 2026

- [x] Production build and local Next.js build passed. Integration reported 129 passes. The two skipped cases ran successfully in the separate pgvector suite. An additional 120 deterministic ranking inputs produced identical outputs compared with the original scorer.
- [x] Seven local HTTP reaction checks used the disposable database. Undo restored the original IDs. A stale viewer tag returned 412. No reactions were sent to production.
- [x] Both the local preview and unfeed.yaxh.tech returned a server-rendered Home and 60 verified posts in the API. Switching to Latest on production reused 56 posts and returned 44,332 JSON bytes versus 88,249 in full. Unchanged checks returned 178 bytes. A separate anonymous viewer could not reuse that change token.
- [x] No Mindcase requests or new hosted services. Existing reader credentials and provider budget were unchanged.

Five warm production probes from one connection measured median time to first byte / full API response of 284 / 306 ms on Home, 278 / 280 ms for unchanged checks and 282 / 328 ms for Latest. The first full API request in the deployment smoke test took 1,470 ms. That observation alone does not identify a cold start. These are point-in-time transport checks, not browser rendering measurements or a global speed guarantee.

The next useful production experiment is to compare first byte and first visible post by region, device and warm versus cold instance. Keep compute close to the database and evaluate speculative reads only for high-intent navigation. An extra shared cache would need a measurable advantage over the current bounded in-process one.
