# Scope review and sequence

Reviewed the December 25 spec, the expanded consumer brief, previous PLAN.md, migrations, worker, tests and both visual references. Preserve the original landing, mascot, source IDs, ledger, guest links and algorithms.

1. Identity and onboarding. Cookie-only guests cannot return across devices. Add revocable account sessions, explicit signup transfer, platform and interest choices. Test access boundaries before reader changes.
2. Reader. Scoped feedback now drives the embedded affinity graph. See READER.md for persistence, login and the 78-post verification.
3. Distribution. Measure genuine interactions separately from the contest, show author attribution and referral links. Preserve remix and version history.
4. Ingestion. Keep one PostgreSQL corpus. Add provider boundary, bounded schedule and cost controls. Validate the existing live runs and free schemas without another paid search.
5. Experience. Keep butter #faf0b0, paper #fffdf4, ink #181818, gray #646358 and original peeking character. Lilita for brand, Geist for posts. Desktop [navigation | reader | controls], phone [switcher / feed / bottom actions]. Replace generic catalog chrome with a reader-first layout. Guest links open immediately.
6. Run production checks and document deployment gates. P1 follows P0. Avoid launching more categories than the corpus supports.

## Earlier release checks before the data-driven directory

- [x] Next production build and 21 tests in isolated PostgreSQL schemas. Tests cover credential verification, revocation, optional guest adoption, ownership, scoped feedback, bookmark retention, follow, remix, publishing, ranking, fixture parsing, concurrent reserves, schema drift, a simulated X outage and GET-only recovery.
- [x] Responsive browser checks at 1280×800 and 390×844 for reader and editor navigation, with setup and Studio inspection. Post-build HTTP checks returned 200 for Home, Setup, guest Indie Games and all three orderings. This was a viewport check, not physical device testing. Account tests used isolated schemas.
- [x] Live corpus re-evaluated without new paid searches, using 26 verified results each from X, Reddit and YouTube. No synthetic posts mixed in. Analytics SQL and scheduled topic selection ran against local PostgreSQL. Preview metrics are test data. Local server now runs with UNFEED_ANALYTICS=off.
- [x] Automated checks of four feeds × three modes. All top tens had ten different creators and ten topic matches. Distinct platforms are shown below.

| Feed | Latest | On topic | Ranked |
| --- | ---: | ---: | ---: |
| The Tech Edit | 1 | 1 | 3 |
| Machine Minds | 1 | 2 | 3 |
| Open Source | 2 | 2 | 3 |
| Indie Games | 3 | 3 | 3 |

All modes use bounded pools and exclusions. Only Ranked includes learned terms and creators in retrieval. Latest uses publication time. On topic uses 70% topic relevance and 30% recency. Ranked uses configured weights and diversity. This snapshot has no human relevance labels. No superiority claim. Related terms use a small local vocabulary. No neural embeddings or paid model. Sparse engagement cohorts remain neutral.

## Operations

Use the README deployment procedure. Run migrations first. Keep the provider secret in server environments only. Install the restricted [live functions](scripts/mindcase-schema.ts) before enabling the web budget. Rotate the previously shared key before use. Run npm run integration on disposable PostgreSQL with no wallet access. Run npm run evaluate on the authorized corpus for comparisons. Neither requires a provider key.

The web app can import verified Hacker News stories and YouTube uploads through restricted PostgreSQL functions during active reading and manual refreshes. The 15-minute worker handles backup checks and indexing. For an authorized paid schedule invoke npm run refresh -- --scheduled every five minutes. The [sync policy](SYNC.md) skips inactive, covered, recent and unresolved searches. Only server-approved terms can go to Mindcase. Aggregate reader activity prioritizes eligible topics. This command can spend credits. It is disabled by default. UNFEED_DAILY_MICROS can lower the UTC daily reservation cap, including to zero. The $0.25 cumulative testing limit still applies. Retain every run including ambiguous failures. Partial batches are possible. Review pending jobs in runs. If a pending, queued or running record has a verified job ID, npm run refresh -- --recover RUN_UUID requests existing results only. If no ID was returned, reconcile manually. Never automatically replay paid POSTs. Source outages preserve cached items, settings and follows. The UI shows import age and coverage, not provider uptime.

Run scripts/metrics.sql on production only after reviewing analytics consent and retention. Reports use unique pseudonymous readers per UTC day, event and public feed. They include first interactions, D1/D7, referred cohorts, weekly readers on at least two days and recorded charges per active reader. These are directional, can include bots or split identities and are independent of official badge counts. Do not transfer test metrics into launch reporting.

## Vercel and Neon

- [x] Deployed to the [Unfeed project](https://vercel.com/yashbhus-projects/unfeed) with a direct CLI upload. The stable production alias is [unfeed-ivory.vercel.app](https://unfeed-ivory.vercel.app). The GitHub repository does not auto-deploy. Keep the local environment, provider key, test data, dumps, model cache and Vercel credentials out of uploads.
- [x] Connected **unfeed-db** on Neon Free in iad1 to production only. Installed cube and pgvector. Copied the nine runs and their full spending ledger, 78 verified public posts and 78 matching MiniLM vectors. Rebuilt 12 system topic feeds. Local accounts, cookies, preferences, reactions, uploads and private algorithms stayed local.
- [x] Checked all three source totals on Neon. A direct server-side ranking check returned 17 real results and 19 similarity links with semantic retrieval enabled. No public traffic test or badge attribution claim. Keep paid ingestion disabled. The deployment reads the retained corpus. It will age until an operator enables a refresh schedule.
- [x] Attached **unfeed.yaxh.tech** to the project. Check Cloudflare DNS and the certificate with `vercel domains verify unfeed.yaxh.tech`. Use only the recommended DNS-only CNAME for the unfeed host. Leave the apex, other records and nameservers alone.

For a future build, link the existing project with `vercel link --project unfeed --scope yashbhus-projects --yes` in a clean checkout. Check the file list with `vercel deploy --dry` and keep .env files excluded. Use `vercel deploy --prod --skip-domain` for a staged release. Inspect the deployment before promoting. Model files are downloaded during the build and validated against pinned hashes. Test database changes in an isolated database before migrating production. Never run sample or integration scripts on production.

The daily build report includes guests and signed-in readers whose explicit feed builds returned zero matches. If the same reader then finds posts that day, they count once in `build_users` and once in `with_matches`. Only readers with no matching builds that day appear in `empty_only`. A guest browser and a signed-in account can have separate reader IDs. No historical empty results are inferred from missing events.

## Break the Feed

[Submit through Mindcase](https://mindcase.co/break-the-feed) with the owner's X account and a working public URL. Suggested description for Unfeed is “Build your own feed across X, Reddit and YouTube. Pick the topics, see why each post appears, and remix someone else's algorithm.”

The root layout loads the official **Built with Mindcase** script once. The content security policy allows the script and its badge frame on all reader and public pages, including the feedback form. The owner-only feedback inbox retains a first-party-only policy. [Privacy](/privacy) covers the bot check, scrambled IP address and browser storage. The submission key in the HTML identifies the badge. Keep API credentials on the server.

Each explicit feed build, remix or onboarding submission starts a run. Applying a changed set of topics or sources on Home with active interests also builds a feed. Unchanged selections and appearance edits are inert. If the official script is still loading, the page holds the in-flight action in memory for at most 15 seconds. Unfeed’s main action is building a usable feed. Finish once when the reader receives ranked posts or their saved feed opens with the submitted rules. A saved feed works even with zero matches today. For Home, verify the persisted topics and any submitted source selection. For a named feed, verify the returned ID, ownership, revision, visibility and ranking rules. The editor and its saved reader share one run, including for guests. Passive opens, restored drafts alone, page refreshes, unsaved empty previews, sample content and failed builds do not earn completions. The organizer determines eligibility. Blocking the badge leaves the reader usable.

Scrollmates uses the same submission key as the reader. Choosing **Reveal my card**, **Reveal our match** or **Build our feed** requests a ranked feed. The badge receives completion after a nonempty verified feed renders. Individual source attribution stays on each post. A card alone, opening an invite, browsing choices, switching tabs and sharing a result do not complete a build. The organizer deduplicates people across the submission.

Vercel measures visits across screens and expires visitor sessions after 24 hours. The organizer independently verifies users after badge installation. Neither a page view nor a client callback proves attribution. Keep production checks read-only. Exercise builds in a disposable local browser with external requests blocked.

To verify locally, open the app on localhost. Confirm the Mindcase test-mode log, build a feed from a topic with saved posts and check for one start and one finish. Remix a public feed in a separate session. Try an empty preview and confirm there is no finish. Save that feed and verify a single finish only when the saved feed opens. Confirm that a failed save, a stale read and reloading the feed add none. Never run synthetic user journeys against the production counter. The [organizer](https://mindcase.co/break-the-feed) counts unique people separately from repeat completions. Keep the service available through January 25.

## Remaining launch checks

- [ ] Verify public DNS and HTTPS. Review backups, restore rehearsal, staging load tests, edge abuse limits, source display, retention, deletion, moderation and privacy obligations.
- [ ] Confirm the first genuine completion in the Mindcase dashboard. Localhost events do not count.
- [ ] Add account recovery, independent providers and expanded topic coverage later. The three original sources have live verification. Instagram and TikTok have only offline verification. Reader paging is bounded to 60 ranked posts in 20-post increments. No unlimited cursors. New profiles start public in People. Readers can unlist in Profile. Sharing mutual follows remains opt-in. Custom feed covers are supported. Arbitrary URL imports, social write APIs, a marketplace and messaging are out of scope.

## Earlier reader MVP update

Production build and 13 isolated tests passed. Reviewed desktop at 1280px and mobile at 390px and 375px. Verified public feed search, remix editor entry, Studio preview, layout switch, thumbnail loading and revised phone navigation. All four ranked top tens include three sources and ten creators. A small quality deduction applies to selected promotional phrases.

Studio stores colors, type, density, mascot visibility, layout and one optional preset sticker. The reader layout toggle lasts until navigation. Narrow phones use one column. Thumbnails load directly from i.ytimg.com for verified YouTube IDs, without a referrer. Failed previews hide and preserve source links. Review third-party image access in privacy disclosures. No new paid searches. Hosting, production storage and official badge remain open.

One form handles names, artwork, sources, topics, exclusions and ranking. Advanced settings holds individual weights and stricter filtering. Liked posts shows the originals. Similar matches keywords across stored sources using up to 50 recent Unfeed likes outside preview. No external account sync or LLM.

Ranking changes refresh the preview after 240 ms. Mascot selection stays in Studio. At 740px and below, the form sits above the stream.

## Studio and retrieval
Run npm run setup before starting the new server. PostgreSQL must support cube installed into unfeed_vectors. Provision that extension there before migration if the app role lacks CREATE EXTENSION. The generated column backfills existing posts. Plan a write lock for large databases.
Normalized 96-dimensional hashed English lexemes, GiST distance retrieval (48 candidates) and lexical overlap within the first 60 ranked results provide up to three related links per post. Hash collisions and short texts can produce weak matches. No external embedding provider.
Studio offers Butter, Mixtape, Carbon and Paper.

Studio supports the original Peek and a Phones overlay, with up to ten viewport-relative stickers. Drag or use arrow keys, then apply to persist in reader preferences. Reader stickers ignore pointer events.
Studio layout replaces the card board. Drag dividers or use arrow keys and sliders. Apply saves reader dimensions, panel order, text and media scale. Narrow screens stack controls. Old board layouts open as streams.

Advanced layout uses a 12 by 12 desktop grid for Library, Feeds, Stream, Controls and Mascot. Move and resize via handles or arrow keys. Layouts persist with reader preferences. Header stays fixed. Phones use the standard reading order. Overlapping or out-of-bounds rectangles fail validation.

All four edges and corners resize blocks. Shared borders move adjacent panels together within grid limits.

Studio choices and the last valid editor draft survive reload within a tab. Reader state is scoped to the current user and view. Applied themes live in PostgreSQL. Mascot height defaults to 310px and is capped by available space. Legacy width preferences are ignored. Paper replaces Porcelain.

Two-step onboarding supports guests and retains unfinished selections for this tab. Native scrolling loads the next 20 ranked posts within 500px of the end, with a manual fallback. Feed refresh reads the shared database and preserves visible matching post offsets. Motion respects reduced-motion preferences.

## Current local verification

- [x] Checked Studio in a 353 × 530 viewport and on a 1280 × 720 desktop. Checked applied pins on the feed, library, Discover, profile, Saved and the editor. Tested reloading, changing the preset, switching to curator styles, moving pins, applying an advanced layout and opening a post from Graph. These checks used a separate local database schema and browser viewport emulation.
- [x] Re-indexed 78 previously ingested posts across X, Reddit and YouTube. Twelve generated collections were evaluated in Ranked, Latest and On topic modes. Ranked Open source and AI each returned ten different creators across three platforms. Indie games had eight results from seven creators and two platforms. Some other topics only had two results. Phrase matches are a diagnostic, not a human judgment of relevance.
- [x] Checked the optional Instagram and TikTok import shapes and prices with offline fixtures. Further coverage needs separately authorized imports and available budget. The live ledger is unchanged.

## Discovery release

- [x] Replaced the four illustration links with searchable feeds, communities, creators and posts. Kept the mascot and theme selection in Studio.
- [x] Checked phone and desktop navigation and a topic-to-editor preview using the local corpus.
- [x] Passed the production build and 40 integration checks. The separately gated graph suite passed both tests.
- [x] Verified https://unfeed.yaxh.tech with a guest session. All 12 public feeds linked from the homepage. All 78 directory entries carried HTTPS source links. Open source returned 17 posts across X, Reddit and YouTube with semantic retrieval enabled. No additional provider calls.
- [ ] Expand the three original search subjects once new source collection is authorized.
- [x] Install the official badge and privacy notice. Verify desktop, mobile, onboarding, empty results and blocked scripts on localhost.
