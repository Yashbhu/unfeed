# Personal ranking and graph

Open **Menu → Your graph** on Home to see the current result set. Choose **Tune ranking**, **Menu → Advanced ranking**, or **Feed preferences → Advanced**. On a phone, switch between Controls and Preview. Apply saves the whole ranking draft to the current profile. A guest profile depends on its session. Signing in keeps an account's settings across devices.

## How ranking works

- Unfeed reads the retained corpus in PostgreSQL. Eligibility checks, text search, lexical variants, local MiniLM embeddings and pgvector produce candidates. Hidden posts, mutes, exclusions and explicit constraints take precedence. Neither the editor nor the graph starts imports.
- Home in Ranked order uses relative weights of 38 relevance, 18 freshness, 29 affinity, 10 quality and 5 engagement by default. Each slider saves its own value from 0 to 100. At least one must be positive. The ranker divides the weighted sum by the sum of the weights and scales it to 100. A low-volume platform and age cohort receives neutral engagement. At least one signal must stay enabled.
- Likes and saves strengthen matching topics and creators. A save carries half a like's weight. Show less provides negative evidence. Feedback halves every 14 days by default. Time decay and negative strength apply to both the private feedback graph and semantic neighbors. The existing feedback strength preference is shared with other personalized views. The other advanced settings are private to For you in Ranked order.
- With interest or creator history, exploration adjusts unfamiliar candidates without a match to explicit or learned interests. It requires active personalization and nonzero affinity. Topic shifts apply to matching words in eligible post or author metadata. Source biases are points, not quotas. Creator limits count each platform separately in groups of 20. Strict limits can shorten a feed.
- The optional rule adds up to ±25 points before diversity. It accepts the five normalized variables, decimal numbers up to 100, addition, subtraction, multiplication and parentheses. For example, `12 * relevance * quality` rewards posts strong on both signals. The parser allows 160 characters, 48 tokens, eight nested groups and caps intermediate magnitudes at 10,000. No dynamic JavaScript execution.
- Diversity applies a different penalty at each placement. As a result, final points need not descend down the list. Why this post and the graph inspector show actual component points. Compare runs both settings at the same scoring time, returning compact results only. New posts or feedback can change a later preview. Each comparison uses the existing preview rate limit.
- The graph is a view of the current results. Post links use cosine similarity over local vectors or weighted text overlap when vectors are unavailable. Topic, feedback and creator links show membership. The server includes compact positions for the first 60 posts with the feed. The [3D planet view](GRAPH.md) projects them with a local camera. **2D Network** uses their XY positions as a Cytoscape.js preset and adds creators beside their posts. Screen distance has no effect on ranking. Dragging rearranges a view for inspection. The ranking settings persist independently.

## Production access

Use the Neon console for owner migrations. In a fresh dedicated database run the schema and semantic migrations first. Run scripts/neon-roles.sql once as the database owner inside a transaction after binding a random password of at least 32 characters through `select set_config('unfeed.web_password',$1,true)`. Run scripts/grants.sql in the same transaction and verify grants before committing. Do not store credentials in scripts. Rerun only grants.sql after adding application tables, reviewing the allowlist first. Docker provisioning also uses grants.sql.

Use only the sensitive production secret UNFEED_WEB_DATABASE_URL with the pooled unfeed_web login and sslmode=verify-full. Vercel production fails closed without it. Do not reconnect automatic database-owner environment variables. The web role can manage application data but cannot create objects in public or change the retained posts, embeddings or paid job ledger. Per-reader isolation is enforced by the application. This is not database row-level security.

The worker has NOLOGIN on Neon. When ingestion is explicitly enabled later, use a separately managed worker credential and UNFEED_DEMAND_VIEW=1. Never give it the web or owner connection. The [sync planner](SYNC.md) sees aggregate counts by topic digest and source for recently active readers. Treat the counts as private. Before enabling an importer, apply the updated grants to install feed_sync_demand and worker_catalog. Existing deployment snapshots can retain previously injected credentials. Owner rotation after auditing dependent clients is a separate operation.

## Verification

Run npm run integration on disposable PostgreSQL. Run npm run test:graph against a local corpus with 78 verified posts and the pinned MiniLM model already installed. It isolates the data in a temporary schema. Both workflows disable provider calls. Check the guest and signed-in settings boundaries, invalid formulas, reset, topic selection after reranking, mobile widths and graph navigation before releasing.

## Web search and ranking

Discover searches the verified text index for all query words, allowing lexical variants and preferring an exact phrase. Candidate retrieval uses the existing PostgreSQL GIN index. The public API returns short excerpts and source links. Removed IDs and rows without trusted receipts are excluded.

Home also retrieves candidates per interest. In non-strict mode a short topic can match words in order with up to three intervening words in the same title or body. Exact phrases remain stronger. The quality score favors distinct descriptive words and penalizes repeated keywords, excessive hashtags, link dumps and promotional wording. It estimates readability, not factual accuracy. Strict filters and diversity reranking still apply. Discover uses the same quality signals on excerpts, so its ordering can differ from a personalized feed.

## Personal library

Liked posts returns the latest 1,000 distinct originals liked across feeds, in order of the most recent like. Bookmarks stay separate. The Similar view uses the earlier recommendation behavior and leaves the liked originals out. Collection reads respect removals and source receipts, and stay available when recommendation history is paused. Unliking in the collection clears that post’s likes across feeds. Feed-specific ranking feedback remains scoped.

The Studio palette also applies to the landing page, guides, privacy and feedback. Static pages use a device-local cache of the last applied display colors. Unsaved previews stay in Studio.
