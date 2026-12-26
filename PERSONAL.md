# Personal reader

## Design plan

Butter #fff1a1, ivory #fffdf4, ink #171717, bubblegum #ff5898, violet #ba97ff and lime #d5fa57. Use Barlow Condensed for big default headlines, Geist for reading and controls, Lilita for sticker lettering. Keep the existing Paper, Carbon and Mixtape display faces.

    Guest     unfeed.             Discover      Sign in
              Your feed.          Oversize peeking character
              Your rules.
              Sign in / Join      Browse public feeds

    Studio    Library             Actual reader          Apply
              Pinned character    Personal picks         Style / Mascot
                                                         Layout / Stickers
    Market    Sticker market      Packs and filter       Add to Studio

Left align text. Use the peeking character and cut-out stickers for expression. Keep post titles and body text quieter. Preserve mobile bottom navigation and use a full-width sticker sheet on phones. A separate feed-title decoration gave the same art two confusing behaviors. Consolidate all decorations as movable pins. Keep the user's own sticker collection separate from published recipes.

## Checklist

- [x] Sticker market and visible character selection
- [x] Shared reader styling, reload and device checks
- [x] Local vector indexing and same-corpus benchmark
- [x] Private graph, account routing and regression tests

## Retrieval and ownership

Keep one PostgreSQL database. Store one 384-dimensional vector per indexed public post in post_semantics with its model version and a cosine HNSW index. Encode the first 256 tokens with the quantized [MiniLM model](https://huggingface.co/Xenova/all-MiniLM-L6-v2) on CPU. The encoder mean-pools and normalizes output and bounds concurrent work. Validate downloaded assets before use. Store no raw user vectors in the client.

Each person's preferences and feedback edges live in SQL. The existing request-scoped Oxigraph graph handles topic and creator affinity. The semantic layer considers up to 80 recent reactions from that reader and feed. Up to six positive seeds within 56 days can each retrieve 12 candidates. Each candidate uses the strongest signed similarity above 0.38 with 14-day half-life. Likes and negative votes take precedence over bookmarks. Pausing suppresses learned ranking. Reset clears the scope while retaining library bookmarks. Public previews use neutral inputs. The graph UI derives branches from evidence on the returned posts, so the graph changes with the reader and feed.

Keep up to eight independent topic lookups with a limit of 48 neighbors each. For text hits with semantic evidence, use 60% lexical relevance and 40% normalized semantic relevance. A semantic-only match needs at least 0.50 cosine for one word or 0.45 for longer topics. The strict setting requires lexical matching. Apply required phrases, exclusions, hides, date and source rules before scoring. Related-post links need 0.46 cosine or a sparse fallback. Similarity is not a probability.

Only completed Mindcase receipts with a job ID are eligible for indexing. On text edits or removal, invalidate the vector. Metadata-only changes retain it. If a provider import completes but encoding fails, retry with `npm run embed`. Never resubmit a paid job for an embedding error. An unavailable encoder or absent table leaves lexical retrieval active. For a version change, reindex missing versions using the same command.

## Checks

The app was tested with an isolated local reader at 340, 390, 1140, 1180 and 1320 CSS pixels. Checks covered registration, two-step onboarding, graph branches, neighboring posts, Light feedback, sign-out, returning sign-in, direct root redirect, Discover and a Mixtape Studio change that survived reload on the actual feed. See [results and limitations](BENCHMARK.md).

## Sticker and appearance decisions

- Discover and Studio share one free sticker market with search, pack filters, multi-select and a private shelf. The 16 original illustrations ship with the app. Creator uploads, trading and purchases are outside this catalog.
- Collecting artwork uses a server-side union on the profile row. Applying a style keeps the collection and replaces only the reader’s look and pins. A tab can preview edits and discard them. Apply writes a fresh revision and tells other tabs to reload preferences. Changing a theme keeps the character, layout and pins. A legacy title ornament is read as a movable sticker.
- There are up to ten pins. New ones sit under the header on narrow screens. Once moved they use the same relative coordinates across pages. In reading mode they pass clicks through and dim over text. Dialogs sit above the pins. Desktop canvas geometry stays specific to reader views.
- A separate UNFEED_SESSION_COOKIE on local test servers prevents collisions when multiple Unfeed instances use different ports of one host. Keep the default on the installed reader to preserve existing sessions.
- Checked at 375 and 1250 CSS pixels with a private test schema. Selected two stickers, pinned one, switched to Cat and Mixtape, applied, reloaded the feed, checked the other sticker stayed in the collection, opened a shared feed and changed the advanced layout. Verified SQL persistence and guest transfer to a new account in the graph test.
