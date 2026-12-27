# Reader revision

- [x] Move local PostgreSQL out of temporary storage. Verify a dump, restore, restart and row counts.
- [x] Embed a private graph, test scoped feedback, compare cached rankings.
- [x] Add opt-in Clerk login and verify isolated account sessions.
- [x] Fix stale reads, scroll restoration and style persistence.
- [x] Check desktop and mobile reading, navigation and controls.

## Design plan

Ink #171717, Butter #fff1a1, Paper #fffdf4, Mix #e4d5ff, Hot pink #ff508c, Signal #ff7852. Keep the yellow screen-print theme, irregular active tabs and edge-gripping character. Use local Barlow for Butter, Space Grotesk for Carbon, Fraunces for Paper, Lilita for Mixtape. Space Grotesk handles the smaller non-Butter navigation. Geist handles reading text, with an optional serif for post text.

    Desktop   wordmark     navigation       create / account
              library    | story stream   | tuning and signal paths
              mascot     | next story     |
    Mobile    wordmark    create / account
              horizontal feed switcher
              title + sort / source filters
              story stream
              thumb navigation

Keep the existing centered stream with left-aligned text. A uniform heading style across skins erased the visual character of the smaller controls. Keep the strong title treatment and use a quieter hierarchy for utility text. Give the private ranking graph a small readable list of topic paths inside My signals. Keep the original post and explanation a tap away.

## State and refresh

A public link works without registration. The local account path accepts a handle and password. Guest transfer is opt-in during registration. Existing sessions expire after 30 days. Password recovery remains unavailable.

PostgreSQL stores the profile, applied layout, saved algorithms, subscriptions, reactions, bookmarks and account sessions. This tab's draft, source, sort, disclosure state and scroll anchors live in sessionStorage. They can survive reloads within that tab. A new device gets the committed preferences and library after login. Background checks surface incoming posts. Reacting preserves reading order until manual refresh. Requests use a sequence guard and abort obsolete reads.

## Ranking and privacy

PostgreSQL is the durable source for feedback. A request builds a bounded Oxigraph RDF store using up to 200 feedback records for the current viewer and feed. SPARQL links feedback to posts, topics and creators, then identifies candidate posts that share those attributes. The server releases the store after ranking. No separate graph daemon or paid embedding service is needed. PostgreSQL keeps the 96-dimensional word index for recall and adds 384-dimensional MiniLM vectors for matching and feedback. See [the architecture notes](PERSONAL.md) and [the offline benchmark](BENCHMARK.md).

Likes contribute +1, Less contributes −1 and a bookmark contributes +0.5 when the post has no explicit vote. The moving average uses a 0.15 update factor and a 14-day half-life. My signals changes feedback influence across feeds. A reset removes feedback in one feed while retaining bookmarks in the library. Pause suppresses learned ranking and personal interests. Explicit feedback remains saved and takes effect on resume. Similar uses up to 50 recent likes across feeds to find different posts. Latest and On topic skip graph scoring. Engagement is neutral below 30 candidates in a source and age cohort. Topic suggestions use corpus evidence. Unrelated matches and language gaps remain possible.

The local preview disables event analytics. If enabled, a source click records an aggregated daily event per pseudonymous reader and public feed. Opening a post no longer adds a reaction edge. Existing historical open records are ignored for ranking.

## Local database

The Mac preview uses PostgreSQL 18 under `$HOME/Library/Application Support/Unfeed/pg18` with a private Unix socket, port 55440, database unfeed and peer authentication. The data directory and before-upgrade.dump remain outside the project and source ZIP. The previous temporary database was left intact. Use only the new instance for future writes. Keep the runs ledger together with the corpus.

After a reboot start the local database if stopped. Auto-start is not configured.

```sh
ROOT="$HOME/Library/Application Support/Unfeed"
PG=/opt/homebrew/opt/postgresql@18/bin
"$PG/pg_ctl" -D "$ROOT/pg18" status || "$PG/pg_ctl" -D "$ROOT/pg18" -l "$ROOT/server.log" start
```

Use the README install and build commands in the project directory. With the preview port free, run `npm start -- -H 127.0.0.1 -p 3140`. Local disk persistence still needs a separate off-host backup and a deployment plan.

## Optional Clerk

Local sign-in stays available. To enable Clerk, configure the server environment with CLERK_ISSUER, CLERK_CLIENT_ID, CLERK_CLIENT_SECRET and APP_ORIGIN. Register the exact callback URL `<APP_ORIGIN>/auth/clerk/callback` on the OAuth application and restart the app. For this preview the origin is `http://127.0.0.1:3140`. Use HTTPS in production. The adapter uses confidential client authentication, state, nonce, PKCE and verified ID tokens. Identity uses issuer plus subject. Clerk and local handles stay separate. This release tested the signed exchange with a simulated issuer only. Verify the full redirect against a configured tenant before enabling it for users.

## Verification

- Restored the original database into the persistent cluster, checked row digests and restarted PostgreSQL. The 78 provider posts and 30 excluded fixture records survived.
- The production build and 21 automated tests passed. Isolated SQL tests cover local sign-in, theme and feedback adoption, re-login, account isolation, cancellation of opposing signals, filters, ranking, scopes, privacy, ownership and provider limits.
- Cached corpus evaluation used 26 posts per source. Each curated feed retained ten literal topic hits, ten creators and three platforms in the first ten. This matches the baseline. Quality improvement remains unmeasured without human labels.
- Checked desktop and mobile widths including 320 and 390 pixels, draft recovery, scroll restoration, source and sort persistence and Carbon contrast. A reversible like on X influenced related YouTube results. No new Mindcase purchases.

## Feed editing and graph plan

Keep the expressive theme headings and use Geist for form controls. Use neutral focus rings and flat button shadows. The graph opens over the current feed.

    Library   Preview / Vector graph   Feed editor
    Mascot    Ranked posts             Advanced settings
    Phone     Editor then preview, with a full-width map on demand

- [x] Move mascot choice exclusively to Studio. Let owners change names and covers independently of ranking.
- [x] Use one direct editor with no simulated chat. Keep advanced controls available and preserve existing drafts.
- [x] Show the server's vector neighbors, shared terms and distances in an interactive graph.
- [x] Check SQL visibility, revision ownership, guest transfer, uploads and responsive flows.

## Graph and editing implementation

- Create, edit and remix share one form. Topics never rename a feed. Existing valid drafts load without their old conversation state. New drafts also remember whether advanced settings were expanded. A change to the name, cover or description by itself leaves ranking alone. Mascot selection belongs to Studio. Remixes inherit ranking and cover but omit the parent's theme.
- The pencil beside the title or on an owned library card changes name and cover while retaining the ID, ranking, followers and visibility. The existing revision guard rejects stale edits. A fork gets a distinct ID.
- Run `npm run setup` on upgrades before serving the new app. PostgreSQL stores image bytes separately. The upload handler accepts PNG, JPEG or WebP up to 5 MiB and 25 megapixels. Sharp re-encodes a center crop to 960 × 540 WebP, stripping metadata. A draft upload is private. Later uploads prune unreferenced drafts older than a day in batches. Published covers are visible to anyone and existing remixes retain access. The server checks current ownership, saved revisions or the source of a new remix. An owner can retain up to 200 images. Plan additional storage quotas and moderation before opening public uploads at scale.
- **My signals** shows the current reader’s selected topics and feedback evidence. **Post links** compares up to 60 eligible posts. It uses cosine similarity of locally encoded text, falling back to sparse TF-IDF when either embedding is missing. Each post keeps up to three outgoing edges. The map collapses reciprocal pairs, so a node can receive more than three links. Neither graph fetches extra posts.
- Previously verified 21 automated tests, a production build and cached ranking evaluation. A fresh Home read yielded 60 posts with 32 edges, 15 across platforms. Browser checks included a 38 to 17 post change after changing topics, upload and reload of an unpublished draft, and graph jumps to a YouTube post at 32 and a Reddit post at 60. No test feed was published.

- Editor update verified with a production build, TypeScript and 23 tests. Browser widths of 1280, 768 and 390 showed the same form. Filtering for open source narrowed 60 posts to 17. A reload restored the custom name, cover, ranking and advanced settings. No feeds published or provider requests made during this change.

## Studio, discovery and saved state

- Studio saves personal pins separately from the applied style. **Reset style** previews the default appearance and keeps the current mascot and pins. Select **Apply** to save. Older styles with embedded decals still load. When a user deliberately publishes a feed with a style, the included decorations can appear for readers without a saved appearance. Each reader’s own pins take priority. The landing page uses the reader’s own character, accent and pins. A reader with no saved appearance sees the default yellow theme.
- New stickers attach to the navbar. Studio saves that placement with the existing auto flag. Page placement preserves x and y as percentages in a fixed layer. Switching to Navbar and back restores the last page position. Both placements stay opaque and pass clicks through. Move mode enables drag and keyboard controls for page pins. Dialogs stay above both layers.
- PostgreSQL merges setting changes by field. A style revision invalidates stale per-feed layout overrides. Light halves learned feedback strength. Editor drafts are kept in tab storage per account, action and feed. Switching away preserves the last valid draft. Reopening the same action resumes it. Closing explicitly or saving clears it. A changed owner revision prevents stale draft restoration.
- Run `npm run setup` for the schema change and catalog rebuild. The index examines up to 160 recent eligible posts per supported platform. It chooses up to twelve repeated phrases, tags and communities with at least two authors, collapses overlapping groups and assigns stable topic IDs. Retired system feeds stay reachable through subscriptions or direct links. New imports update the index. Reading or publishing a feed never triggers a provider job.
- Hybrid matching adds local MiniLM similarity to extracted words, compounds and simple plural variants. Exact phrase mode bypasses expansion. The old hand-written subject and synonym lists were removed. Unrelated spellings and conceptual synonyms may no longer match. Explicit source decoders and billing checks remain mandatory. The search terms behind the stored sample of 78 live posts still constrain coverage.

## Likes and site appearance

- [x] **Liked posts** shows up to 1,000 distinct posts in order of last like across the current reader’s feeds. It excludes preview reactions and removed posts. Live results require a verified receipt. Pausing recommendations and changing source filters leave the library readable.
- [x] **Similar** uses recent likes for discovery. Home and custom feeds still learn from their own reactions. Removing a heart from Liked or Saved clears the like in every feed and keeps the bookmark. Feedback resets still clear likes for the selected feed.
- [x] The collection rechecks its own data after a reaction in another tab. Only an invalidation message crosses tabs. No new external fetches are needed.
- [x] Studio keeps drafts separate from the applied style. Colors and headline type follow the reader across the public pages, feed and account screens. The browser keeps only palette values for painting static pages before hydration. Layout, post size, stickers and mascot controls apply to screens that render those elements.
- [x] High-confidence engagement bait, repetitive links, sparse hashtag dumps and direct sales links are filtered on recommendation and discovery surfaces. Existing likes and bookmarks remain available.
