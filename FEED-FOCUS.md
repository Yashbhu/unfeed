# A quieter reader

Design for someone who came to read a post and occasionally wants to change what comes next.

- [x] Put the first post directly below one 56px header on mobile Home. Keep the wordmark, view selector, Tune and menu there. Preserve the bottom navigation.
- [x] Put platform, sort, layout, age and language in the view selector. Keep source attribution, the original link, likes, bookmarks and explanations on the post. Move secondary actions to the ellipsis.
- [x] Offer topics, quality, sources and advanced settings in one sheet. Commit pending text on Apply. Keep an uncommitted draft through a visit to ranking settings. Cancel discards it.
- [x] Use the viewer's existing PostgreSQL preferences record. Preserve the shared feed definition, saved items and other readers' results.

## Related topics

Build a bounded, in-memory index when Tune opens, using at most 80 visible posts and 64 feed recipes along with the existing vocabulary. Offer up to four completions or related topics. Favor terms supported by distinct authors, then companion topics in recipes and curated groups. Exclude selected or muted terms and simple variants. A suggestion doesn't guarantee available posts. Typing sends no search requests. Applying new topics uses the existing source policy.

## Optional quality filter

Off by default. Check matches before engagement normalization, diversity and pagination, including in Latest and On topic. Exclude weak discoveries, sparse hashtag-only text, repeated filler, link farms and common promotional and engagement bait patterns. Skip the unfiltered shared ranking cache when enabled. Changing only quality does not request source searches.

This estimates usefulness, not truth. English promotional patterns miss some other languages, can misread quotations, and can reduce the result count. Small creators and new posts can qualify without any engagement. An empty Home view offers a way to turn the filter off.

## Reading shortcuts

- [x] Keep Daily picks and the post language selector above the first Home post. Show only available languages and retain a saved language so readers can clear an empty result.
- [x] On phones, open Filters for source, order, layout, post age, feed details and Graph. Wider feeds also have direct shortcuts for Graph and post age.
- [x] Test the first render, saved pick position, bookmarks, language reset, Graph and the filter sheet. Keep the picks tied to real eligible posts. If none qualify, leave the pick button out.

## Checks

Run npm run build and npm run integration with a disposable PostgreSQL instance. Tests in tests/feed-focus.test.ts cover ordering, eligibility, topic suggestions, viewer isolation and persistence. The two optional graph checks need TEST_GRAPH_DB and the graph fixtures. Browser checks cover 320–1360px, dark mode, the post menu, cancel, source filters, advanced settings and refresh. Local browser tests use isolated test rows with provider calls disabled.
