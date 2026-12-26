# Personal reader

## Design plan
Butter #fff19b for the continuous desktop, Carbon #19161d for type and outlines, Milk #fffdf4 for the reading sheet, Rose #ff78ae for motion, Aqua #80d8e8 and Violet #b5a1ff for the mixer. See [the homepage notes](HOMEPAGE.md) for the separate yellow tour. Lilita for short headlines, Geist for reading and actions.

    wordmark           navigation             create / account
    shortcuts     |    For you · tune     |   source mixer
    my feeds      |    channel · order    |   interests
    mascot        |    continuous posts   |   graph

Left-align text in all three areas. On phones keep one reading column, a compact mascot and bottom navigation. The mascot rolls across its own lane, settles and respects reduced motion. The source mixer should open the actual source choices. Keep theme changes and advanced layouts working.

Three separate outlined panels made everything look like a dashboard. Use a single reading sheet, open margins and hand-drawn hardware inspired by the landing globe. Keep the interaction hierarchy about choosing and reading posts. Never turn the platform catalog into pretend results.

## Checks
- [x] Baseline on the stored corpus with fixture rows excluded. The first Reddit post appeared at rank 4 on For you and 12 on Open source.
- [x] Add reviewed connectors and offline tests, distinguish configured sources from imported ones.
- [x] Measure source distribution, check relevance, filters and chronology.
- [x] Verify signed-in reader, navigation and phone layouts locally.

## Results and decisions

The comparison used the same 78 verified posts, split 26 per source. It excluded all sample rows. In the first 12 of For you, Reddit went from two results to three. On Open source the first Reddit post moved from 12th to 5th. These are snapshots with a new reader and default weights. Freshness, exclusions and personal feedback change ordering.

The reranker counts recent repetitions and exposure within each 20-post page. It only considers sources still eligible, uses the feed’s diversity setting, and allows stronger relevance to win. Latest stays chronological. Why this post includes the source component of the diversity penalty. No platform gets a fixed quota.

The shared registry in lib/platforms.ts separates supported adapters, opted-in worker sources and actual coverage. The personal source picker stores choices in PostgreSQL. The temporary platform filter only lists imported sources permitted by the current rules and preferences. The directory groups imported communities and creators using source-specific identities. The deck uses enabled platforms, interests and mutes for fader positions. The rider respects reduced motion, theme variants and Off. Custom canvas tiles keep the existing docked mascot. Landing page components are unchanged.

## Verification

- Database suite in isolated PostgreSQL schemas with simulated network responses. Includes idempotency, budget zero with zero requests, malformed responses and provenance.
- Separate graph tests regenerated embeddings locally from the retained posts. Checked independent accounts, feedback, pause, adoption, sign-in and reset.
- Local browser checks at widths 320, 390, 768, 1280 and 1366. Checked onboarding, sign-out and sign-in, interests, source persistence, the source filter, Latest, Liked topics and the editor. Production build and type checks passed.
- No new Mindcase requests for data or balance. No change to scheduled imports or production database contents. Synthetic test posts only exist in disposable test schemas.

## Provider boundary

Only X, Reddit and YouTube have verified posts here. Instagram and TikTok have stored schema fixtures. Five additional adapters use published descriptions and simulated contracts. These need real schema and result verification before relying on them. Unrecognized permalink shapes, ambiguous input modes, missing required fields and changed prices fail closed. The public reader cannot launch jobs.

| Optional adapter | Public description | Offline implementation |
| --- | --- | --- |
| LinkedIn | [Posts](https://mindcase.co/api/linkedin/posts.md) | One keyword, verified activity and author links. The docs repeat a flat fee. Reserve both fees and require the inspected mode to match the single published rate. |
| Threads | [Posts](https://mindcase.co/api/threads/posts.md) | One keyword in an array. Verify author against post URL. |
| Medium | [Posts](https://mindcase.co/api/medium/posts.md) | One keyword in an array. Require a public article, a Medium host and matching post ID. |
| Hacker News | [Stories](https://mindcase.co/api/hackernews/stories.md) | One query. Link to the identified discussion. |
| Telegram | [Search](https://mindcase.co/api/telegram/search.md) | One keyword in an array. Verify the public channel and message ID. |

Keep the worker cap at zero while imports are paused. No unknown endpoints are automatically executed. The official contest badge is installed in the shared layout. See LAUNCH.md for the completion criteria.

## Reader and discovery improvements

- [x] Guests can browse from the first screen. The topic shortcuts come from terms present in public directory excerpts and community names. The input supports custom topics and comma-separated lists.
- [x] Suggested discovery ranks eligible public feeds by available sources, topic matches with explicit interests, rule specificity and following status. Ties rotate daily. Pausing personalization removes interest matching. The existing Community first, Recently updated and A–Z orders remain available.
- [x] Reader shortcuts use the same source filter and order as the existing controls. Search and source filters combine in Saved. No ranking formula or ingestion setting changed.
- [x] The editor previews typed terms and accepts commas or Enter to commit them. Topics are removable, suggestions are searchable and preview actions stay reachable on phones.
- [x] Phone users can move between Studio controls and reader preview while keeping the draft. The password visibility control does not submit or persist credentials.
