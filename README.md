# Unfeed

Read the [illustrated guides](https://unfeed.yaxh.tech/guides) or see [search visibility and release checks](SEO.md).

Open **How it works** on the homepage to try the topic picker, mixer and public feeds. Readers can sign in with a password or [Google when configured](GOOGLE-SIGN-IN.md). Pick interests and sources to start **For you**. Returning readers go directly to their own feed. The Unfeed logo opens the [yellow homepage](HOMEPAGE.md) from the reader. **Explore** and public links work without signing in. See [the local benchmark](BENCHMARK.md) for results on the 78 retained posts.

Open a public feed or enter comma-separated topics. Review the rules, preview the posts, then save privately or publish. Enter topics as words or short phrases. The editor applies structured rules. Follow to receive changes, or fork for an independent version. Guests can browse stored posts and preview feeds. Sign in to refresh from external sources. Guest activity cannot trigger scheduled imports. Guests rely on one browser cookie. Sign up with a handle and a password of at least 12 characters to use multiple devices. Select the transfer checkbox during signup to keep guest work. Signing into an existing account does not merge guest activity. There is no password recovery. See LAUNCH.md for verification and launch gates.

See [feed performance](PERFORMANCE.md) for the request flow, caching boundaries, benchmark and reproduction steps.

## Scrollmates

Open `/twins` or choose **Play Scrollmates**. Two optional prompts about sharing and exploration combine with the leading topic category to choose one of 28 playful characters. Tap the title to replay the opening. The opening respects reduced motion. Keep a post’s topic with a tap or keys 1 and 2. A new pair favors one related post and one discovery. Use **Neither** to skip, **Undo** to revisit a decision or **Pick topics** to browse suggestions and add your own. Reveal your card after three picks or keep going up to eight. **Challenge a friend** sends your topic matchups. **Pass the phone** works on one device. Posts can change. Unavailable replays show **Topic only**.

Exact matches earn two points, related interests one, and each pick is used once. When both players answer the opening questions, each answer counts as a pick and exact matches earn two points. The score divides points by the total number of picks across both cards. Older links retain the original scoring. Anyone with a link or QR code can read the included interests, alternatives, scroll style answers and optional nicknames in the URL fragment. A two-person result omits alternatives.

`twinDeck` reads recent verified posts from the library. Answers stay on the device until reveal. `twinMix` takes the chosen topics and a diversity setting (40 for deeper, 96 for surprise, 68 if split, 85 if neither answered), respects muted terms, platform settings and hidden posts, and returns up to 24 matches. Neither starts provider searches. A shared result waits for **Build our feed**. Compare both feeds or save an editable, private copy of either player’s feed or the combined mix. Guest saves stay with that browser. Signed-in players may opt in to **Find new posts for my topics** on save. The normal source checks and worker budget apply. Shared interests get first priority for the eight slots, followed by alternating picks.

## Editing and exploring

Choose **Remix** to make an independent feed. Create, edit and remix use one form. Set a name, tap the cover to change it and pick topics, exclusions, sources and ranking. **Advanced settings** contains matching rules, dates and individual weights. Only Studio changes your mascot. The pencil beside a feed you own opens **Name & cover**. You can also upload a JPG, PNG or WebP in the editor. Use a still image up to 5 MiB and 25 megapixels. Public remixes may retain the shared cover.

Choose **Studio → Mascot** to switch between Peek, Headphones, Cat, Skate and No mascot. **Discover → Stickers** and **Studio → Stickers → Sticker market** both open the free collection. Select one or more stickers and choose **Add to Studio**. Collecting saves art privately without putting it on the screen. Tap a sticker in Studio to pin it to the navbar. Choose **Page** for a free position, then **Move stickers** to drag or use the arrow keys. Choose **Done** to return to Studio. You can resize, rotate or unpin individual copies.

After a Studio edit, **Apply** saves your appearance in PostgreSQL. **Reset style** keeps your mascot and stickers. The homepage keeps its yellow canvas and uses your mascot and stickers. Unapplied drafts stay in that browser tab until applied or discarded. On smaller screens navbar pins sit in their own row. Page pins keep their relative positions and stay visible as you scroll. You can tap through them. Desktop feed layouts apply to reader views, with a single column on phones. Use **Apply layout** to save a custom desktop grid.

**Daily picks** opens up to five posts from the top 20 of your current Home ranking. It rotates by UTC day and favors different sources and authors. Progress and the last graph path are scoped to the current browser tab and reader. Pausing personalization disables this progress storage. Saving a post still uses your private PostgreSQL bookmarks. **Saved** has a local text filter.

**Graph** opens the current feed as a 3D map. Use the ringed planet in the reader, **Menu → Your graph**, or **Related** on a post. Drag to rotate, pinch or scroll to zoom, then drag to pan. The arrow keys, plus, minus and 0 also work. Tap the mascot to return to the overview. **2D Network** opens the creator network. Use **3D planets** to go back. The details list provides the same content for keyboard and touch users.

Choose an interest to highlight matching posts. **Across platforms** keeps only measured post links between different sources. Select a pair to compare both posts, the similarity score and any shared words. This score describes the two posts and says nothing about your likelihood of liking either. **Show in feed** returns to the selected post. **Resume trail** retraces a previous visit in this tab. See [Graph design and test plan](GRAPH.md).

**Build feed** starts from your topics. Close keeps a valid draft in this tab. **Resume draft** on the homepage reopens it. **Discard** clears it. Each remix and edit has its own draft.

**Discover** puts community feeds first and labels collections from Unfeed. Search by name, topic or curator. Select a title for a preview of up to three posts, or choose **Algorithm** to compare rules. **Open feed** applies your own preferences. **Follow** adds it to Library. For a new topic, use the create action in Discover.

**Publish** opens a review of the cover, rules, creator and any included Studio style. **Publish feed** confirms. Select **View listing** on the resulting page to find it in Discover. See [marketplace notes](MARKETPLACE.md) for ranking behavior, limits and checks.

## Run

Use Node 24+ and PostgreSQL 17 or 18 with cube and [pgvector](https://github.com/pgvector/pgvector) available. The database role needs permission to create the extensions during initial setup, or an administrator can provision them first. Create a dedicated database. Set DATABASE_URL in .env.local or supply standard PG environment variables. Use a new secret for deployment. Never copy local credentials into an image or Git. The private preview uses persistent local storage. See [reader and account notes](READER.md) for database restart, graph ranking and optional Clerk configuration.

```sh
ONNXRUNTIME_NODE_INSTALL=skip npm ci
npm run setup
npm run model
npm run embed
npm run build
npm start
```

The model command downloads three pinned [MiniLM files](https://huggingface.co/Xenova/all-MiniLM-L6-v2) once and verifies their checksums. Keep them in `.models` or set the same absolute UNFEED_MODEL_DIR for setup and runtime. The embed command installs the schema and indexes up to 500 eligible posts per run. Repeat until it reports zero. Both inference and ranking run locally. No reader content is sent to a model provider. Set UNFEED_VECTORS=off for the lexical fallback. Model, embed, benchmark and test:graph never start the ingestion worker.

For development run npm run dev. On an isolated sample database only, npm run setup -- --samples imports 30 clearly labeled Mindcase schema examples. No fixtures are copied into the container. Once any real posts exist the app excludes all samples.

Run npm test for unit tests or npm run integration on a disposable database with schema creation permission. The latter runs all suites with mocked provider transport. Never manually set TEST_DB on production. Run npm run evaluate against a live corpus to inspect the top ten per indexed collection, topic coverage, provenance links and author/source diversity. It fails closed on sample-only data.

## Deployment preparation

The Vercel production project is **yashbhus-projects/unfeed**. See [the deployment notes](LAUNCH.md#vercel-and-neon) before updating it. The public build uses Next.js on Node 24. Neon supplies PostgreSQL. The public project has no Mindcase key. New paid reservations default to zero in both Node and Compose until an operator explicitly sets a budget.

### Keeping feed reads inexpensive

- [x] Reuse neutral public rankings and graph layouts for up to 15 minutes. Compute Home after an eligible landing request and prepare a published feed when its public preview is requested. New server processes start cold. A burst for the same ranking shares one computation per process.
- [x] Check visibility, library version, reader settings and reactions on every read. Keep the HTTP response private. Private recipes, drafts, saved posts, explicit filters, dated feeds and personalized results bypass shared ranking. Only the authorized public directory excerpts and public post features are reusable. Set UNFEED_RANK_CACHE=off to disable precomputed rankings.
- [x] Bound the shared ranking cache to 32 entries and 6 MiB of serialized results per warm process. No extra hosted service or scheduled warmup. Library changes, vector revisions and moderation invalidate cached results on the next read. Each cache hit still requires PostgreSQL.
- [x] Replace idle polling with activity checks. See [sync behavior](SYNC.md).
- [x] Run `npm run test:graph` on a local database with retained posts, model assets and schema creation permission. The benchmark compares 40 unique neutral readers in batches of eight with caching disabled and enabled. It checks identical posts, explanations and graph links at a fixed instant. Results measure the service in one warm process, excluding HTTP, session and network time.

Run `npm run usage` from a trusted checkout connected to the target database for a one-query check of database size, vector storage, connections and recent reader counters. It can wake a sleeping database. These statistics measure a single database. Use [Neon Project Overview](https://neon.com/docs/introduction/monitor-usage) for provider-metered usage and `vercel billing usage` for team limits. If headroom is low, keep imports paused and check traffic before increasing spend.

### Self-hosting

Docker Compose includes PostgreSQL with a persistent volume, a migration job, a Next.js web service, an optional Caddy HTTPS reverse proxy and a manual worker. The database is internal. Set DB_PASSWORD, WEB_DB_PASSWORD and WORKER_DB_PASSWORD to distinct secrets with at least 20 characters. Set DOMAIN and APP_ORIGIN to the public hostname and the full trusted HTTPS origin respectively. The bootstrap account runs migrations. The reader and worker receive separate PostgreSQL roles. The scheduled worker sees topic digests and aggregate demand per source. It cannot read individual profiles or follows. The web server and worker can receive MINDCASE_API_KEY. Set UNFEED_LIVE_MICROS to zero to disable web purchases. The public profile requires DNS pointing to the server and ports 80 and 443. Validate rights, backup policy, host, credentials and the official badge flow before opening traffic.

```sh
docker compose config -q
docker compose up -d --build web
docker compose --profile public up -d proxy
```

A fresh database has no live content. Restore the authorized corpus and **the same runs ledger** before starting ingestion. Never reset or split the ledger to bypass the test cap. Use a managed backup or schedule encrypted off-host dumps. Restore to a fresh isolated database with a matching PostgreSQL version and verify counts before switching traffic. Named volumes alone do not protect against host failure. Never run compose down with the volumes flag on a live deployment.

```sh
umask 077
docker compose exec -T postgres pg_dump -U unfeed -Fc --no-owner --no-acl unfeed > unfeed.dump
```

## Mindcase

**Edit sources** opens the searchable picker. Library only selects the populated sources. Signed-in readers can save a platform even when it has no posts yet. For signed-in builds with topic search enabled, the server checks verified shared posts, tries Mindcase for gaps and then checks direct adapters. Set the server-only MINDCASE_API_KEY and UNFEED_LIVE_MICROS after installing the restricted database functions. See [live retrieval](SYNC.md#live-mindcase). Select all includes empty platforms. Previews and guest saves stay local to the library. See [selection rules and deployment](SYNC.md#source-selections). The 28 source definitions are listed in [the source guide](SOURCES.md). The reader only offers filters for content in PostgreSQL. X, Reddit, YouTube and Hacker News have retained verified posts. Signed-in readers and manual refreshes can check Hacker News and rotate known YouTube channels once per minute across the whole app without Mindcase. Other adapters have offline checks only.

The [official skill](https://mindcase.co/skills.md) is vendored at .agents/skills/mindcase/SKILL.md. See the [catalog](https://mindcase.co/apis.md), [limits](https://mindcase.co/errors.md) and [terms](https://mindcase.co/terms). The prepaid account was checked via GET /v1/balance. The three default search modes use maxResults. X uses query at $0.0004 per row plus $0.003. Reddit uses keyword at $0.005 plus $0.0005, with top/week. YouTube uses query and onlyVideosNewerThan at $0.0005 per result. The observed results endpoint can omit job_id. Reconcile against GET /v1/jobs/{id}. Check job and charge before recovering timeouts. Do not resubmit ambiguous jobs.

Read [Shared library and sync](SYNC.md) for reader behavior, safe dry runs and scheduling. Use `npm run refresh -- --plan` to inspect maximum reservations offline. Blank or `all` in UNFEED_SOURCES rotates through all supported topic searches. An explicit list pins the selected sources. UNFEED_ROWS_PER_SOURCE accepts 1 to 20. Each scheduled check can select up to six sources for one topic per five-minute slot, with cost-based spacing of five minutes to 24 hours per source. Explicit manual rotations keep six-hour slots. The worker requires a server key, an operator-approved UNFEED_TOPICS list and a positive UNFEED_DAILY_MICROS. The default daily budget is zero. The optional Compose sync listener is off by default.

The cumulative test ledger is capped at $0.25, including uncertain charges. Check the shared ledger with npm run usage before enabling purchases. A full rotation at the default three rows would reserve $0.42520, beyond the test cap. Check [source costs and limitations](SOURCES.md) before any paid run. Never expose the worker as an HTTP endpoint or duplicate its ledger.

Review reports in the reports table. To block a feed or post, insert its exact ID into removed. This suppresses subsequent reads. A complete legal purge also requires deleting derived copies, logs and backups under the retention policy. The app does not automatically revalidate upstream deletions. Obtain source-specific storage and display permissions before public launch. See LAUNCH.md for current gaps.

## Profile and visibility

Open the avatar menu and choose **Profile**. Pick an Unfeed sticker, use initials, or crop a still PNG, JPEG or WebP. Drag the preview or use arrow keys and the zoom control. Save the card to set a display name, bio, color and shared interests. The original sign-in handle stays attached to the account.

- [x] Save the card and visibility together. Reject stale revisions from other tabs. Re-encode a single 384-pixel photo per account. Retire replaced image IDs.
- [x] Only show the card to other people while listed. Private feed settings remain separate. See FRIENDS.md.
- [x] Check blocks and removals when reading, following, remixing and attributing feeds. Keep unfollow available.
- [x] Separate 60-second budgets for reads, previews, writes and profile saves. Enforce the trusted origin on uploads and API writes. Revalidate open tabs after an account change.
- [x] Separate the web, migration and worker accounts in Compose. Hosted database grants are managed separately.

For an existing installation apply the additive profile_cards table and the auth_limits_expiry and write_window_expiry indexes in scripts/schema.sql before switching web versions. Run npm run integration only on a test database. Run npm run test:graph with the retained 78-post test corpus. Neither test needs a Mindcase key.

See [personal ranking and graph](ALGORITHM.md) for scoring, previews, and restricted Neon runtime setup.
