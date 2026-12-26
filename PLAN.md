# Spec comparison and launch checklist

Reviewed all 457 lines of unfeed-product-spec.md v0.1 plus README-ASSETS.md, landing-design.png and the earlier full-scroll reference. The approved PNG mascot is unchanged. The page uses native forms, text and a local OFL font. The expanded release adds accounts alongside guest cookies. See LAUNCH.md. No fake login, badge, user count or activity events.

## M0 · Provider feasibility

- [x] Verified balance, inputs, public schemas, flat fees, caps, rate limits and real search results. Nine completed runs, 78 distinct accepted items, $0.1600 charged against a $0.25 test ceiling. Wallet fell from $20 to $19.84. No background schedule enabled.
- [x] Trial 1, open source, 8 items per platform, $0.0495. All-time Reddit results were often unrelated and years old. Changed subsequent Reddit searches to top/week and YouTube to the past 30 days. Historical matches can still appear in any-time feeds with dates.
- [x] Trial 2, AI research, 10 per platform, $0.061. Trial 3, indie games, 8 per platform, $0.0495. Reconciled an X result envelope via job metadata. No paid retry.
- [ ] Confirm platform-specific retention, public display, deletion and attribution rules. Public-facing extraction does not establish republication rights.

## M1 · Corpus and ranking

- [x] Shared PostgreSQL corpus, strict source IDs/URLs, GIN lexical retrieval, related terms, creator and recent pools, source filters, phrase requirements, exclusions, age limits, relevance floor, sparse neutral engagement, configurable signals, near-duplicate suppression and greedy diversity. Default weights for relevance, freshness, affinity, quality and engagement are 47/18/15/12/8. Exact-only topics disable related matches. Private preferences remain separate.
- [x] Evaluated all 78 real posts. Each of The Tech Edit, Machine Minds, Open Source and Indie Games had 10 distinct creators and all three platforms in its top ten, with ten literal topic matches and zero repeated IDs. Reviewed excerpts manually. Some social replies mentioned the topic only incidentally, so late matches and reply-shaped X text receive a penalty. Sparse source buckets make engagement neutral here. Literal matches are not human relevance scores.
- [ ] No held-out labels, nDCG or claim of ranking superiority. Language constraints, signed/nullable metrics, immutable cluster IDs, calibrated discovery slots, per-source retention and durable query leases remain incomplete. No automatic long-tail purchases.

## M2–M3 · Reader and retention

- [x] Server-rendered guest entry and metadata, original URLs, source/date context, explanations, 20-item display increments, periodic new-match check, draft preview, preset weights, public/private saves, revision archive and restore through editor, editable fork attribution, delete, reports, session write limits, follow, save, More/Less, hide/undo and preference-based mutes.
- [x] At 1120×700 entered open source, previewed and changed weights, published locally, copied link, bookmarked and verified state. At 390×844 opened Indie Games, followed, forked, privately saved, checked attribution and library. Temporary test entries removed. Tests cover a second viewer, ownership, unpublish, version history and delete. The desktop and mobile checks covered complementary paths, not every permutation or a physical device.
- [ ] No per-visit unread history, signed snapshot cursors, frozen comparison or semantic diff. Current pagination reveals a bounded list in memory. Refresh checks on activity after ten minutes or on return after five minutes. Collection needs a separately enabled scheduler. Guest overlays apply within a browser. Abuse controls need edge limits, moderator workflow, takedown propagation and consent-based telemetry.

## M4–M5 · Launch

- [x] Production build, 21 tests, Compose validation, private PostgreSQL dump and restore check including 78 live posts and the $0.16 ledger. No keys, local DB backups or live corpus in the source archive.
- [ ] Docker daemon unavailable. Hosting, durable production database and domain have not been provisioned. The preview uses persistent local PostgreSQL. See READER.md. Run a deployment and restore rehearsal, load tests and privacy review before traffic.
- [x] Mount the official [Break the Feed](https://mindcase.co/break-the-feed) badge in the shared layout, scope the security policy to its script and frame, and verify the build and remix flow on localhost. See LAUNCH.md for the attribution check.
- [ ] Start with direct links to populated public feeds. Evaluate voluntary testers on usefulness and revisits. No outreach sent, public user acquisition measured or contest results claimed.

- [x] Added owner rename, cover uploads, a single feed editor with live preview, a visible post graph, and cross-platform navigation. See READER.md.

## Reader follow-up

- [x] Split Studio controls into Style, Layout and Stickers. Persist pins across routes, reloads and theme resets. Keep personal preferences independent.
- [x] Add Graph to desktop and phone navigation. Keep real vector links and the jump back to a post.
- [x] Replace starter categories with indexed collections and remove fixed topic aliases. Keep the editor usable without chat.
- [x] Add optional Instagram and TikTok adapters. Offline tests cover schema drift, budgets, duplicate runs and URL identities.
- [ ] Validate optional sources with authorized paid jobs before claiming live coverage. No further jobs enabled.

- [x] Combine post links and personal interests on one interactive 3D map with platform filtering, touch zoom and direct reader return. See [Graph](GRAPH.md).
