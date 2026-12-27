# Shared interest lookups

- [x] Submitting interests checks for fresh coverage in PostgreSQL. Guests and members share verified items. Previews, typing, and passive reads never send new topic searches. Turn off **Find new posts** for library-only mode. New profiles show this setting enabled. Only the normalized topic is sent as search text.
- [x] Topic matching uses word boundaries, variant spellings and up to three related terms supported by distinct creators in the available corpus. Expanded terms stay local. A topic need not be in a curated list.
- [x] Collect links via [Medium topic RSS](https://help.medium.com/hc/en-us/articles/214874118-Using-RSS-feeds-of-profiles-publications-and-topics), [Hacker News search](https://hn.algolia.com/api), [GitHub search](https://docs.github.com/en/rest/search/search) and [Art Institute public-domain records](https://api.artic.edu/docs/). Museum works open at the source. [Wikimedia Commons](https://commons.wikimedia.org/wiki/CC0) previews require matching CC0 metadata and an approved thumbnail host. Archives show discovery dates. No HTML crawling, credential sharing, access-control workarounds or Google News RSS fetches.
- [x] Ranked retrieval reserves candidates per topic and prioritizes eligible matches across interests before repeats. Duplicate removal, source, safety, language, date and mute filters still apply. Latest remains chronological.
- [x] Show progress, partial failures, shared-library results and missing interests. No fake posts when a lookup is empty. A newly seen term can still have no results.

## Limits and operation

Apply the versioned SQL from scripts/topic-schema.ts before releasing the web changes. Keep the web role restricted to the two topic functions for these imports. No Mindcase calls or paid demand markers in this path. The separately scheduled worker retains its own budget and switches. Optional direct social APIs require independent credentials and permissions.

Queries are limited to the first eight interests, 2–48 characters and five words, excluding handles, URLs, long numbers and unsupported punctuation. These filters reduce accidental disclosures but cannot detect every personal detail. A saved topic can be sent to each opted-in source. Only verified public items are shared. A normalized topic and provider share one reservation across readers. Cooldown is four hours on completion and 15 minutes on failure. Provider backoff can last longer. Existing content stays available subject to filters.

At most 10 tickets per batch, 12 per reader per ten minutes, 40 globally per minute and 8 per provider per minute. Default provider ceiling is 240 per day, 80 for YouTube. Calls have a 3.9 second shared network deadline, at most one active request per provider within each batch, and no immediate retries. Recheck provider policies, contact headers and quota before increasing throughput. See the [Wikimedia usage guidelines](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_API_Usage_Guidelines/en).

## Verification

Run `npm run integration` against an isolated PostgreSQL database. Tests cover concurrent guests, cache reuse, opt-out, mutes, limits, provenance, backoff, word boundaries and mixed-interest ranking. Local real-source checks used art and chess, then repeated both with fresh guest sessions on desktop and mobile.
