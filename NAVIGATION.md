# Navigation and response checks

Butter #ffef90, ink #19161d, paper #fffdf5, bubblegum #ff629c, lilac #b7a0ff. Keep Lilita on the wordmark and titles. Use Geist for actions and reading. Follow applied Studio colors. Keep the mascot visible.

    Desktop   unfeed.     Home  Discover  Saved  Library      + Create   Studio icon   Friends icon   Menu
    Reader    My feeds    Stream and post actions             Mix controls
    Phone     unfeed.                          Friends or Sign in   Menu
              Active screen, with a back arrow on detail views
              Home   Discover   + Create   Saved   Library

Visitors can browse or sign in from the landing page. Studio remains in the footer. The reader shows the Friends shortcut and request count only to members. The Studio shortcut moves into Menu at 980 px and below.

Left align the titles, keep the reading column central. A six-item phone bar gave two specialist tools the same priority as everyday reading. Put creation within thumb reach instead. Keep Graph accessible from the reader and put stickers with Studio. All discovery categories share one search and stay in the app. Keep creator previews as an explicit action on mobile.

- [x] Check first-time entry, bookmarks, back, remix and the feed editor on mobile and desktop.
- [x] Remove redundant route fetches and full document transitions. Invalidate short-lived in-memory reader results on changes.
- [x] Reduce SQL round trips, keep guest and private data separated and measure the same live routes before and after.


## Stable reader navigation

- [x] Keep Graph in a consistent spot beside Create and give each desktop tab its own column. On phones, Back uses the space occupied by the mascot on primary screens. Borders, fonts, hover and active states keep the same control sizes.
- [x] Remove direct sign-out from the landing and setup screens. Signed-in readers can sign out at the bottom of the avatar menu or from their profile.
- [x] Compare control positions in Chrome at 17 widths from 320 through 1660 pixels, with guest and member sessions. Switch between the four Studio skins. Check scrolling, refresh, Back, opening Graph from Discover, and sign-out on the isolated app.

## Reader behavior

Route changes keep a single mounted reader. The in-memory, per-reader cache holds eight responses for at most 30 seconds. Changing filters, accounts or drafts cannot reuse a response from another feed. Mutations and page visibility transitions invalidate responses. Reload and manual refresh ask the server for a fresh read. Bookmarks and feedback update immediately and revert on failure.

One SQL snapshot loads account, public feeds, coverage and reader preferences. A multi-topic request keeps the nearest 48 candidates per topic, deduplicates by best match, and returns them in one database call. Public post embeddings are reused across readers. Neutral rankings, public graph positions and verified directory entries have separate caches described in README.md. The database rechecks availability, model and PostgreSQL row version before each reuse. Entries expire after two minutes, with a 512-vector limit per worker.

## Checks

- Production build passed. PostgreSQL integration ran 77 checks successfully. The graph test skipped by that suite passed separately against the 78 retained posts. Replacing a vector invalidated its warm copy. Multi-topic retrieval matched the union of the individual queries by best similarity.
- Browser checks covered the desktop and narrow layouts, Discover, direct opening, Saved after refresh, and a draft through Back, Forward and reload. Use the local app for any writes. No ingestion is required.


## Ranking check

A candidate only compares against newly selected posts. Duplicate suppression lasts across the entire feed and diversity costs still use the previous four selections. Median local ranking time for the same 78 stored posts was 101.6 ms before and 11.7 ms after in 15 alternating runs per version. This excludes the network, database and rendering. The comparison used a fixed timestamp and identical input order. All result fields matched for 27 combinations of three sort modes, three topic sets and three diversity values, including duplicated posts. The regression suite includes a duplicate separated from the original by more than four posts.

## Live verification

The production audit passed for all 21 sitemap pages, 14 published feed links and seven share images. The deployed stylesheet reserves the hidden mix control rule for desktop. The mobile control survived loading Daily picks in a 320 px and a 390 px viewport.

Anonymous JSON reads from Mumbai to the Virginia deployment, in milliseconds. Each number is a median from three requests per route. After measurements use the second pass on the final build.

| Route | First byte before | First byte after | Full response before | Full response after |
| --- | ---: | ---: | ---: | ---: |
| Home | 415 | 330 | 422 | 532 |
| Saved | 282 | 262 | 283 | 263 |
| Open source feed | 310 | 954 | 313 | 989 |

The small samples are sensitive to network latency and worker startup. On the prior build with identical ranking code the Open source feed had a 297 ms median full response. The final first pass also saw a 1,395 ms feed response. First-byte and transfer times are independent of browser render time. These probes bypassed the in-memory reader cache and did not fetch new social posts. Follow up by tracing model initialization and large response transfers separately, and sample more devices before treating any timing as a general benchmark.

After the deployment settled, a further nine anonymous reads per route without interleaved page loads gave median first byte / full response times of 306 / 513 ms for Home, 277 / 279 ms for Open source, and 257 / 258 ms for Saved. This run had a different request sequence from the three-sample comparison. Home still had a long transfer despite the faster ranking step.
