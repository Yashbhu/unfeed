# Unfeed

Open a public feed or enter comma-separated topics. Review the rules, preview the posts, then save privately or publish. Enter topics as words or short phrases. The editor applies structured rules. Follow to receive changes, or fork for an independent version. Guests rely on one browser cookie. Sign up with a handle and a password of at least 12 characters to use multiple devices. Select the transfer checkbox during signup to keep guest work. Signing into an existing account does not merge guest activity. There is no password recovery. See LAUNCH.md for verification and launch gates.

## Editing and exploring

Choose **Remix** to make an independent feed. Create, edit and remix use one form. Set a name, tap the cover to change it and pick topics, exclusions, sources and ranking. **Advanced settings** contains matching rules, dates and individual weights. Only Studio changes your mascot. The pencil beside a feed you own opens **Name & cover**. You can also upload a JPG, PNG or WebP in the editor. Use a still image up to 5 MiB and 25 megapixels. Public remixes may retain the shared cover.

**Studio** separates Style, Layout and Stickers. Pick a sticker, select **Move stickers**, drag or use the arrow keys, then choose **Done** and **Apply**. Pins stay on the reader’s pages across changes of style. They fade over controls and text. Removing one also needs Apply.

**Graph** in the main navigation opens the vector graph for the current feed or preview. On a directory or account page it takes you to For you. Select a shared phrase to inspect a related post. **Show in feed** jumps to the post. **All posts** expands the view to the first 60 posts. This is a similarity graph built from the stored posts. No AI chat or paid call runs when you open it.

**Discover** puts community feeds first and labels collections from Unfeed. Search by name, topic or curator. Select a title for a preview of up to three posts, or choose **Algorithm** to compare rules. **Open feed** applies your own preferences. **Follow** adds it to Library. For a new topic, use the create action in Discover.

**Publish** opens a review of the cover, rules, creator and any included Studio style. **Publish feed** confirms. Select **View listing** on the resulting page to find it in Discover. See [marketplace notes](MARKETPLACE.md) for ranking behavior, limits and checks.

## Run

Use Node 24+ and PostgreSQL 17 or 18. Create a dedicated database. Set DATABASE_URL in .env.local or supply standard PG environment variables. Use a new secret for deployment. Never copy local credentials into an image or Git. The private preview uses persistent local storage. See [reader and account notes](READER.md) for database restart, graph ranking and optional Clerk configuration.

```sh
npm ci
npm run setup
npm run build
npm start
```

For development run npm run dev. On an isolated sample database only, npm run setup -- --samples imports 30 clearly labeled Mindcase schema examples. No fixtures are copied into the container. Once any real posts exist the app excludes all samples.

Run npm test for unit tests or npm run integration on a disposable database with schema creation permission. The latter runs all suites with mocked provider transport. Never manually set TEST_DB on production. Run npm run evaluate against a live corpus to inspect the top ten per indexed collection, topic coverage, provenance links and author/source diversity. It fails closed on sample-only data.

## Deployment preparation

Docker Compose includes PostgreSQL with a persistent volume, a migration job, a Next.js web service, an optional Caddy HTTPS reverse proxy and a manual worker. The database is internal. Configure DB_PASSWORD and DOMAIN in the host secret environment. The worker alone receives MINDCASE_API_KEY. The public profile requires DNS pointing to the server and ports 80 and 443. Validate rights, backup policy, host, credentials and the official badge flow before opening traffic.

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

The [official skill](https://mindcase.co/skills.md) is vendored at .agents/skills/mindcase/SKILL.md. See the [catalog](https://mindcase.co/apis.md), [limits](https://mindcase.co/errors.md) and [terms](https://mindcase.co/terms). The prepaid account was checked via GET /v1/balance. The three default search modes use maxResults. X uses query at $0.00025 per row plus $0.003. Reddit uses keyword at $0.005 plus $0.0005, with top/week. YouTube uses query and onlyVideosNewerThan at $0.0005 per result. The observed results endpoint can omit job_id. Reconcile against GET /v1/jobs/{id}. Check job and charge before recovering timeouts. Do not resubmit ambiguous jobs.

Keep UNFEED_SOURCES empty for X, Reddit and YouTube. The optional [Instagram posts](https://api.mindcase.co/v1/data/instagram/posts) adapter uses a single hashtag made by removing spaces and maxResults. It reserves $0.002 per row and $0.003 per run. The optional [TikTok posts](https://api.mindcase.co/v1/data/tiktok/posts) adapter uses searchQueries with resultsPerPage at $0.002 per result. Both have offline contract tests only. Choosing sources in the editor saves filters. Only the operator can enable imports with a comma-separated list such as `UNFEED_SOURCES=Instagram,TikTok` and an explicit worker run. Each adapter must match the price and input contract before starting a job.

The worker reserves at most $0.25 in aggregate on this ledger, including failures. $0.16 consumed. No ongoing jobs enabled. The default three-source 15-row/source batch reserves up to $0.08975. The one-row --probe reserves $0.00925. All further runs require a deliberate operator action. A worker invocation rotates one of UNFEED_TOPICS by six-hour slot. Supply short plain comma-separated topics. The manual container command is docker compose --profile manual run --rm worker. Outside Docker use npm run refresh. Never expose this command as an HTTP endpoint. Start limits are six per rolling minute locally, below the documented default 60 starts/minute, 1,200 other requests/minute and 500 concurrent jobs. Other applications and separate ledgers can spend outside this cap.

Review reports in the reports table. To block a feed or post, insert its exact ID into removed. This suppresses subsequent reads. A complete legal purge also requires deleting derived copies, logs and backups under the retention policy. The app does not automatically revalidate upstream deletions. Obtain source-specific storage and display permissions before public launch. See LAUNCH.md for current gaps.
# unfeed
