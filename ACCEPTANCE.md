# Reader acceptance testing

## Design

Keep the monitor and peeking mascot. Use Butter #fff19b, ink #161419, paper #fffdf4, Carbon #1a1919 and coral #ff865f. Use the selected display face for page names and Geist for controls. Give the header its own contrast rules. Keep overlays legible independently of the background.

    Desktop       Library | Reading column | Tuning or editor
    Tablet        Library | Reading column with mix control
    Tablet edit   Live preview             | Editor
    Phone         Content with actions above five main tabs

Left align post copy. Use the widest column for reading. Keep draggable desktop layouts intact. Drop redundant navigation before squeezing labels. Use the same artwork in Discover, Library and the feed header. Let readers open a feed from the cover or its name.

## Checklist

- [x] Test entry, private saving, publishing, following and remixing in a separate local PostgreSQL schema using only retained public posts.
- [x] Check the phone header and bottom controls, narrow screens, tablet, desktop and theme transitions. Verify reload and browser Back.
- [x] Check keyboard focus, validation, long titles, empty results and visible action feedback.
- [x] Run regression checks, production build, public route and release verification.

## Browser checks

I used a guest session against an isolated local schema with 78 retained posts. The run covered the landing page, a private feed, a public remix and its parent link, a follow, the Library filters, bookmark search and its empty state. No test feed or invitation was sent to production.

- At 320 × 558, exercise the menu with Tab and Escape, enter nine interests, then correct the list and save. Save must remain visible. Open Sources and confirm future sources are separated from retained posts.
- Open a followed Library cover. Reload the feed, verify Library is still selected, then go Back. Verify Following is still selected.
- Check that a long name reports its own limit. The saved remix title keeps the suffix. A blank name must not produce a topic error.
- At 768px, check the Library grid, Studio and the editor. At 1310px, check the three-column reader. Repeat with Carbon and Mixtape. Apply a sticker on mobile, reload Home and check its desktop position.
- Check the guest Friends dialog, graph posts, personal graph empty state and bookmark list. Real third-party sign-in and physical devices are outside this pass.

## Automation

Run `npm run integration` on a disposable database and `npm run test:graph` against the local retained corpus. The latter executes the pgvector case skipped by the generic isolated suite. Run `npm run build`, then `node scripts/check-search.mjs` with the deployment origin. Keep ingestion disabled.

## Release verification on 26 December 2026

- The production build passed. The integration suite passed 81 tests with one pgvector case reserved for the graph database. Both graph tests passed in the dedicated run, including that case. No Mindcase content requests were made.
- The browser pass used emulated widths from 320 to 1310 CSS pixels. At 768px, the reader widened from 359 to 558 pixels and the Library from 393 to 549 pixels. Library kept the active filter on reload and Back restored the reading position.
- Home and Library returned HTTP 200 with the updated styles and badge script. On the final production check, response headers arrived after 747 ms and 312 ms respectively from this machine. These are single requests, not a percentile or an end-to-end rendering measurement.
- Verified 21 of 21 sitemap URLs, 14 published feeds, 21 distinct titles, seven share images, guides, FAQ metadata, private page indexing directives and missing-page handling at both http://127.0.0.1:3140 and https://unfeed.yaxh.tech.
- During the first deployment switch an old stylesheet URL returned 404. A fresh page linked the new assets and all four stylesheets returned 200. The initial route check also found a missing direct homepage link for guests. Guest wordmarks now point to / and signed-in wordmarks retain the explicit landing route. Release checks passed on the updated domain.

## Post language

- [x] Use the language of post text and titles, independent of author names or platform. The server uses ELD locally and strips mentions and links. Only confident predictions appear in the picker. The default **All languages** includes uncertain text. The detector groups Malay and Indonesian and cannot verify the audio language of videos.
- [x] Apply the private PostgreSQL preference to Home, Similar and feed reads before deduplication, diversity and the 60-item limit. Compute choices from candidates that meet the reader's other rules. Keep Liked posts, Saved, editor previews and public listing samples independent. Switching language saves and reranks in a single browser request. Choosing **Show all languages** preserves the current platform.
- [x] Test current public corpus in an isolated database. Of 78 posts, 73 were classified as English, two Chinese, one Japanese, one Malay or Indonesian and one uncertain. The English feed loaded 20, 40 and 60 posts across all three sources. Japanese survived reload. Switching to YouTube offered a reset when there were no matches.
- [x] Check compact widths from 320px through 1710px with normal and long language labels. Check Details expanded and collapsed. The picker shares the existing Details row in narrow views and moves next to the source controls on wide readers.

## Discover mascot

- [x] Show the Studio mascot once beside the Discover heading, including on small screens and searches with no results. Keep Skate's own motion and leave the space free for No mascot.
- [x] Pin both hands to the list edge. Mirror that edge with Swap side panels. Peek on entry, on desktop Shuffle and after dismissing mobile previews. Skip the peek with reduced motion.
- [x] Check widths from 320px to 1280px, desktop Shuffle and closing a phone preview. Apply Headphones and Swap side panels in Studio, return to Discover and reload at 360px. Confirm the mascot stays on the right.

## First load, discovery and measurement

- [x] Combine the session lookup and page read limit, then load the directory in the viewer's visibility-filtered database snapshot. Keep reader responses private and uncached.
- [x] Stream one ranked public preview into desktop Discover. Skip speculative ranking for mobile user agents and Save-Data requests. An alternate selection, failed stream or later revision uses the normal authenticated preview path.
- [x] Defer the native encoder, graph, editor, Studio and account modules until requested. Verify Shuffle, mobile preview, opening the feed and loading the editor with the retained corpus.
- [x] Publish the cross-platform guide and matching FAQ, plus a public ItemList for the Discover links. Keep unpublished, retired and sample-only feeds out of the search index.
- [x] Use first-party Vercel Web Analytics and Speed Insights in production. Collapse feed IDs into a single route. Skip sensitive screens and discard query strings and fragments. Local runs omit both Vercel components.
- [x] Run npm run build, npm run integration, npm run test:graph and node scripts/check-search.mjs against the local build. The graph test uses the same 78 posts. No ingestion is involved.

## Sticker placement

- [x] Switch individual pins between Navbar and Page. Keep each position after Apply and reload.
- [x] Verify the header in Studio, Home, Discover, Saved, sign-in and the landing page. Check all ten pins at 320px, 375px, 640px, 741px, 1024px, 1200px and 1370px.
- [x] Scroll with both kinds of pin. Confirm art stays opaque and page pins pass taps through.
