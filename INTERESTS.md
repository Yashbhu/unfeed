# Shared interest lookups

- [x] Discover looks for matching posts independently of matching feed names. Signed-in readers can submit a missing term once from either search screen or an empty single-topic feed. Enter also submits a missing Discover term when topic search is enabled. Typing alone never contacts providers.
- [x] `findPosts` rechecks the verified index before requesting a single page from connected sources. The `once:` scope in `scripts/topic-schema.ts` rechecks account, mutes, selected platforms, opt-out, pause, cooldowns and shared quotas. Deploy the updated function before the web release. No preference write, paid worker job or Mindcase call. No broad search of platforms without a connected lookup.
- [x] Guests sign in first. Their pending topic stays in the current tab for ten minutes, outside URLs, until they review it in setup.
- [x] Use up to five explicit public RSS categories on Medium topic imports. Keep scheduled headlines unchanged. Search joined hashtags in both PostgreSQL and the client. Use the same creation window in GitHub search as in the ingestion validator.
- [x] Let readers include older posts on short feeds. An empty first page with a source continuation offers a bounded next page. Existing date, mute and source filters still apply.

- [x] Type a topic and press Enter. Home immediately shows ranked posts from PostgreSQL. Guests only browse the shared library.
- [x] Signed-in readers with **Find new posts** enabled automatically check missing coverage after saving. The reader also checks on active entry to Home or an owned feed. Late matches appear at the top or behind a new-posts prompt if the reader has scrolled. Typing, previewing, hidden tabs and passive reads never initiate a topic search.
- [x] The client sends no terms in the second request. The server reads current topics, allowed sources and consent again. Only normalized terms go to connected search services. Pausing or switching off lookups stops future checks.
- [x] Topic matching uses word boundaries, variant spellings and up to three related terms supported by distinct creators in the available corpus. Expanded terms stay local. A topic need not be in a curated list.
- [x] Collect links via [Medium topic RSS](https://help.medium.com/hc/en-us/articles/214874118-Using-RSS-feeds-of-profiles-publications-and-topics), [Hacker News search](https://hn.algolia.com/api), [GitHub search](https://docs.github.com/en/rest/search/search) and [Art Institute public-domain records](https://api.artic.edu/docs/). Museum works open at the source. [Wikimedia Commons](https://commons.wikimedia.org/wiki/CC0) previews require matching CC0 metadata and an approved thumbnail host. Archives show discovery dates. No HTML crawling, credential sharing, access-control workarounds or Google News RSS fetches.
- [x] Ranked retrieval reserves candidates per topic and prioritizes eligible matches across interests before repeats. Duplicate removal, source, safety, language, date and mute filters still apply. Latest remains chronological.
- [x] Show progress, partial failures, shared-library results and missing interests. No fake posts when a lookup is empty. A newly seen term can still have no results.

## Public web index

- [x] Discover and the landing library show recent matches immediately. After 300 ms without typing they search the full verified PostgreSQL text index, returning up to 240 matching excerpts. Source filters apply before that limit. Stale requests are cancelled. Visitors need no linked accounts.
- [x] The scheduled News adapter rotates through five reviewed RSS or Atom feeds. The index stores headline metadata and links. It never follows URLs supplied in a query or article.
- [x] For signed-in readers who opt in to topic searches and include News, missing coverage can trigger public metadata searches on NASA, Global Voices and Mongabay. Each host has a separate reservation and counts toward existing search limits. Background checks and topic requests share a ten-second minimum delay per publisher and honor temporary backoff. No personal account credentials go to these publishers.
- [x] A local trial ingested 30 distinct News items across five publishers. A guest search for forest surfaced a Mongabay report. Repeating a saved topic check reused the first import. No paid API calls were made.
- [ ] Monitor empty searches and coverage by source after deployment. New publishers require a review of their terms, published crawling rules, canonical links and feed validation before enabling them.

## YouTube topic coverage

- [x] Signed-in readers who enable **Find new posts for my topics** get the shared results first. With `YOUTUBE_SEARCH_KEY` configured, missing results can trigger [YouTube keyword search](https://developers.google.com/youtube/v3/docs/search/list).
- [x] Without a key the server checks up to two [public channel feeds](https://developers.google.com/youtube/v3/guides/push_notifications) per uncovered topic, within the shared ticket limits. Prior verified matches supply channel IDs. Reviewed subscriptions in `lib/channels.ts` can supply an initial channel when the index is sparse. The subscription alone cannot qualify a video. This route sends only a channel ID to YouTube and does not start Mindcase work.
- [x] Every imported upload needs matching title evidence, recent publication, a canonical watch link and matching feed, entry and receipt identities. Shared reservations prevent repeated requests. A channel can be checked at most once in five minutes by this topic path. The active keyword search and channel checks share the existing 80 daily YouTube ticket cap.
- [x] Focused topic searches leave unrelated posts out. Guest searches read the existing index. If no channel matches, or if a channel has no matching uploads from the past week, an empty result is possible. The reader labels the limits of channel coverage.
- [x] Regression coverage in `tests/video-topics.test.ts` includes concurrent saves, singular/plural terms, unrelated titles, learning a channel from past imports, and signed-out or opted-out requests.

## Limits and operation

Follow [the upgrade instructions](SYNC.md#shared-publisher-checks) before deploying. The web role can call bounded import functions and reserve an approved host, with no extra table write privileges. No reader can start a Mindcase call. After free checks, an uncovered selection may signal demand with a digest. The separately scheduled worker retains its own budget and switches. Optional direct social APIs require independent credentials and permissions.

Queries are limited to the first eight interests, 2–48 characters and five words, excluding handles, URLs, long numbers and unsupported punctuation. These filters reduce accidental disclosures but cannot detect every personal detail. A saved topic can be sent to each opted-in source. Only verified public items are shared. A normalized topic and provider share one reservation across readers. The first pass aims for 25 fresh posts per source and term. As you scroll, the target rises to 100 across the selected window, up to seven days. One successful query suppresses repeat requests for that page for four hours. A different page can be fetched with a provider-issued continuation. Empty or failed checks wait 15 minutes. Pending reservations expire after one minute. Provider backoff can last longer. Existing content stays available subject to filters.

At most 10 tickets per batch, 12 per reader per ten minutes, 40 globally per minute and 8 per provider per minute. Default provider ceiling is 240 per day, 80 for YouTube. Calls have a 3.9 second shared network deadline, at most one active request per provider within each batch, and no immediate retries. Recheck provider policies, contact headers and quota before increasing throughput. See the [Wikimedia usage guidelines](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_API_Usage_Guidelines/en).

## Scroll and shared cache

- [x] The first 20 ranked items appear immediately. A signed-in reader with lookups enabled can request another page from Home or an owned feed. The app stops automatic requests for a tail that returned no new items. The reader can retry a failed check.
- [x] Server-side continuation works with YouTube keyword search, Pinterest, Hacker News, GitHub, the two image archives and searchable news publishers when more results are available. Shared page state expires within four hours. RSS, channel feeds and services without durable continuation only provide the latest accessible page. Instagram and Threads cursors are not retained.
- [x] PostgreSQL validates eligibility and the post digest. The optional shared Redis cache stores public post JSON under content hashes for 15 minutes. It stores no viewer IDs, private rankings, queries or reactions. Misses, timeouts and invalid values fall back to PostgreSQL. Set server-only KV_REST_API_URL and KV_REST_API_TOKEN or the equivalent UPSTASH_REDIS_REST variables, then redeploy.
- [x] Local cats trial with 30 sources selected and paid requests disabled returned 106 matches from seven sources after one continuation. Of these, 88 came from image archives and nine from YouTube. Results vary with source coverage. Desktop and phone browser tests independently confirmed stable ordering, 20 initial items, no duplicates and a single automatic page request each.

## Verification

Run `npm run integration` against an isolated PostgreSQL database. Tests cover guest rejection, concurrent account lookups, consent changes, cache reuse, opt-out, mutes, limits, provenance, backoff, word boundaries and mixed-interest ranking.

A local production build started with an empty library. Submitting “Sarvam AI” on desktop brought in two Medium posts without a reload. At 390 × 844, a second account reused both posts via Enter in setup. Both links persisted on reload. PostgreSQL recorded one lookup per connected service across the two accounts. No Mindcase credits were used. Counts are observations from that run and can vary.

## Native social retrieval

- [x] Generate SQL eligibility and maximum provider count from the same source registry as the app. Keep per-person, host and global call limits separate from catalog size.
- [x] Share signed-in lookups, trusted CLI requests and free scheduled ingestion through one ledger. Test private and sensitive content exclusions, account opt-out, canonical identity, pagination, moderation and repeat reads.
- [x] A local first page from Mastodon and PeerTube added 21 makeup posts, 10 skincare posts and zero Sarvam posts. The same three saved checks made no new requests. These are point-in-time test observations, not guaranteed counts.
