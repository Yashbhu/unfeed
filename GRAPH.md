# Your graph

## Reader flow

The planet shortcut opens the 3D feed overview. **2D Network** loads the flat Cytoscape graph with creator groups and isolation controls. Switching back with **3D planets** keeps a selected post or personal branch. Camera and source filters are local to 3D. **Tune ranking** opens the existing advanced editor on Home. The menu works on every viewport. Selecting a topic or a post in the reader opens the corresponding detail. The graph keeps its own platform filter, so switching between the overview and a single platform does not edit a feed. The details pane offers a list of every post, topic pages, search, original links, bookmarks and a return to the original feed position. On touch screens, rotate with one finger, pinch to zoom and drag to pan. Keyboard users can skip the sky and browse the same posts in the list.

## Evidence and scope

- The map uses the current ranked snapshot in pages of up to 60 posts, including their verified source links. If a saved collection extends beyond the first page, later pages calculate local text similarity in that page only. It only offers platforms in that snapshot. Switching lenses, searching, moving the camera and following edges are local operations.
- Topics appear in groups of four. Each colored planet maps to a branch of the reader's selected interests or actual feedback. The inspector identifies likes, saves, boosts and reductions. When personal branches are unavailable, the app labels repeated subjects from the visible posts as feed topics. Discovery and the map use the same topic extraction code. The map retains the exact post IDs behind each group.
- A dotted spoke ties each planet to the overview. Colored edges show branch membership. Thin light edges join posts using the server's similarity data. The client removes self-links, duplicates and missing endpoints. Across platforms keeps just the pairs with two distinct sources. A highlighted pair shows both posts and any measured shared terms. Expanding Ranking breakdown shows the score components returned with the selected result.
- The view uses TypeScript, SVG and accessible HTML buttons. A deterministic spring layout runs when the post set, topic page or filter changes. The camera rotates 3D coordinates, projects with perspective and separates overlapping targets. Depth influences scale and drawing order. Distances on screen are approximate. Only measured links carry a similarity score.
- Ranking, database schema and ingestion stay unchanged. The map never calls a provider. Bookmarks use the existing reader action. Resume stores a bounded post history scoped to the reader, feed and tab. Pausing personalization disables trail storage.

## Verification

- [x] Unit coverage for repeated topic evidence, reversed edges, cross-platform filtering, original indices, deterministic layout and camera projection.
- [x] Production build, isolated PostgreSQL integration suite, offline embeddings and pgvector checks with the 78 retained public posts.
- [x] Local Chromium at 320, 390, 1024 and 1366 CSS pixels. Tested guest and personalized graphs, keyboard rotation, skip to details, Escape, drag, reset, pinch zoom, topic paging, filtering, post comparison, search, bookmarks, exact feed return and resume. The two narrow sizes used touch emulation. Third-party requests were blocked.
