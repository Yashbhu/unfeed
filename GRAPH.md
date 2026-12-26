# Your graph

## Reader flow

The planet shortcut opens the 3D feed overview. **2D Network** loads the flat Cytoscape graph with creator groups and isolation controls. Switching back with **3D planets** keeps a selected post or personal branch. Camera and source filters are local to 3D. **Tune ranking** opens the existing advanced editor on Home. The menu works on every viewport. Selecting a topic or a post in the reader opens the corresponding detail. The graph keeps its own platform filter, so switching between the overview and a single platform does not edit a feed. The details pane offers a list of every post, topic pages, search, original links, bookmarks and a return to the original feed position. On touch screens, rotate with one finger, pinch to zoom and drag to pan. Keyboard users can skip the sky and browse the same posts in the list.

## Evidence and scope

- The map uses the current ranked snapshot in pages of up to 60 posts, including their verified source links. If a saved collection extends beyond the first page, later pages calculate local text similarity in that page only. It only offers platforms in that snapshot. Switching lenses, searching, moving the camera and following edges are local operations.
- Topics appear in groups of four. Each colored planet maps to a branch of the reader's selected interests or actual feedback. The inspector identifies likes, saves, boosts and reductions. When personal branches are unavailable, the app labels repeated subjects from the visible posts as feed topics. Discovery and the map use the same topic extraction code. The map retains the exact post IDs behind each group.
- A dotted spoke ties each planet to the overview. Colored edges show branch membership. Thin light edges join posts using the server's similarity data. The client removes self-links, duplicates and missing endpoints. Across platforms keeps just the pairs with two distinct sources. A highlighted pair shows both posts and any measured shared terms. Expanding Ranking breakdown shows the score components returned with the selected result.
- The server uses the existing private snapshot to calculate XYZ positions in 32 bounded passes for up to 60 posts. The response includes three integers per post. IDs and ranking order stay intact. This needs no new query or round trip. Filtering reuses the same coordinates. Older snapshots and saved pages beyond 60 posts use a deterministic local spiral.
- The browser handles perspective, hit targets and collision spacing for the actual viewport. One animation frame per input burst paints links and cached source icons together on a canvas. Named HTML buttons stay available to keyboard and screen reader users. The planets remain scalable graphics. With no camera input or selection change, the graph has no continuous animation loop.
- The lazy-loaded 2D view uses a Cytoscape preset derived from the same coordinates. Creator and topic positions start near their members. The view no longer runs a second spring simulation. Only measured links carry a similarity score. On-screen distance is approximate.
- Ranking, database schema and ingestion stay unchanged. The map never calls a provider. Bookmarks use the existing reader action. Resume stores a bounded post history scoped to the reader, feed and tab. Pausing personalization disables trail storage.

## Verification

- [x] Unit coverage for repeated topic evidence, reversed edges, cross-platform filtering, original indices, deterministic layout and camera projection.
- [x] Production build, isolated PostgreSQL integration suite, offline embeddings and pgvector checks with the 78 retained public posts.
- [x] Local Chromium at 320, 390, 1024 and 1366 CSS pixels. Tested guest and personalized graphs, keyboard rotation, skip to details, Escape, drag, reset, pinch zoom, topic paging, filtering, post comparison, search, bookmarks, exact feed return and resume. The two narrow sizes used touch emulation. Third-party requests were blocked.

## Interaction benchmark

Local production builds in headless Chrome, with the same 60 post IDs from 78 retained public posts. Rankings can reorder between sessions. Third-party requests were blocked. After warming up, replay a sinusoidal pointer drag and alternating wheel deltas of 18 pixels, each for 100 animation frames. Check that the first post moves, then reset between gestures. Measure frame intervals using the animation frame clock and cumulative layout duration using Chrome performance metrics.

| Viewport and gesture | Before fps | After fps | Before layout ms | After layout ms |
| --- | ---: | ---: | ---: | ---: |
| 1366 × 840 drag | 29 | 60 | 795 | 10 |
| 1366 × 840 zoom | 29 | 60 | 505 | 24 |
| 390 × 840 drag | 33 | 60 | 329 | 9 |
| 390 × 840 zoom | 31 | 60 | 336 | 1 |

The 95th percentile frame interval fell from 50 ms to 17 ms in these runs. These measurements cover animation frame cadence on one machine. They do not measure a physical phone, network latency, or production traffic.
