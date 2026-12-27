# Search and answer visibility

Unfeed exposes public information in HTML for readers, link previews and search crawlers. The production origin is https://unfeed.yaxh.tech. A different installation should set APP_ORIGIN to its published HTTPS origin at build time and runtime. Use the same origin for OAuth. Host headers, ad parameters and personal state never supply the canonical address.

## Public pages

- The homepage answers common questions and links to the public feed marketplace, guides and privacy policy. The visible answers and FAQPage data come from the same array in lib/public-pages.ts.
- /guides covers building a feed, how ranking works, and following versus remixing. Each illustrated article links to the relevant product control. The age calculator shares its freshness function with the recommender.
- /?view=Explore and /?feed=… have individual titles, descriptions, canonical links, breadcrumbs and collection data. The server reuses one reader result for metadata and content within the request. A public feed describes its configured rules. Library coverage and the actual posts can change.
- Seven static 1200 × 630 PNGs under /share/ support link previews. Public feeds share artwork and carry their own title and description. Private images and individual reader preferences stay out of these cards.
- /robots.txt advertises /sitemap.xml. Discover and the sitemap use the same evidence from recent verified posts and a bounded full-text and verified channel fallback for missing topics. They consider up to 250 public feeds in directory order. Paginate both together before reaching that limit. The check is conservative and can omit semantic-only matches. Empty pages keep their direct URL and return noindex without collection markup. Sample-only databases never list feeds. Source names or counts distinguish similar titles. Other collisions use a topic, source or public feed identifier.
- /llms.txt is an optional plain-text directory of public references. HTML, real links and the sitemap provide discovery independently of it.

## Exclusions

Personalized pages, login, Studio, saved posts, private feeds and retired collections use noindex. Unavailable feeds return 404 to anonymous readers. Authentication and API routes have X-Robots-Tag headers. Access control remains in the service layer. Never rely on crawler settings to secure information. JSON-LD escapes markup in user-supplied titles. No invented reviews, usage counts or update dates.

## Verification checklist

- [x] Production build, isolated integration tests, graph tests and public/private feed checks.
- [x] Inspect desktop and narrow guide layouts, the FAQ and the interactive age example.
- [x] Validate local anonymous HTML, canonical links with tracking parameters, all share cards, answers and 404s.
- [x] Verify the public deployment. All 21 sitemap URLs returned 200 and had distinct titles. The audit checked 14 public feeds, seven share images, private screens, FAQ text and 404 responses.
- [x] Verify the Unfeed URL prefix in Google Search Console and submit the sitemap. Google reported Success with 21 discovered pages on 26 December 2026. Discovery does not establish index coverage.
- [ ] After future releases, repeat the production check and review indexing in the verified search property.

Run `node scripts/check-search.mjs http://127.0.0.1:3173` against a production build with verified posts or `node scripts/check-search.mjs https://unfeed.yaxh.tech` against the public site. The script makes anonymous GET requests for up to 60 feed pages plus the fixed pages and negative cases. It checks distinct titles, links, visible posts, the official script and frame permissions on public and reader screens, and private inbox isolation. It never runs site JavaScript, fires badge events or requests imports. For new domains, update the production allowlist in this test. Database cases in tests/indexing.test.ts belong in the isolated integration runner.

Check the [Unfeed sitemap report](https://search.google.com/search-console/sitemaps?resource_id=https%3A%2F%2Funfeed.yaxh.tech%2F) for Google's last read. Keep the public verification meta tag in app/page.tsx on the production homepage. A separate installation should use its own verification tag. The verification applies only to the Unfeed HTTPS prefix. No DNS changes were made. Inspect the root, one guide and a public feed. Review exclusions, chosen canonicals, impressions, queries and click-through rates weekly. Check for accidental private URLs. Prioritize answers to real reader questions. Track external referrals separately if available. Indexing and citations depend on the external service.

See [Google guidance for AI search](https://developers.google.com/search/docs/appearance/ai-features), [sitemap reporting](https://support.google.com/webmasters/answer/7451001) and [OpenAI crawler roles](https://developers.openai.com/api/docs/bots).
