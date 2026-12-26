# Discovery redesign

The four fixed links hid most of the directory. The corpus came from three searches. Showing extra labels would not add any coverage.

## Current behavior

The [homepage](HOMEPAGE.md) puts discovery after the mixer and topic globe. **All** interleaves creators, posts, communities and public feeds. Daily rotation uses a server-provided UTC day. Shuffle steps through the current pool. Separate tabs and search still cover the directory. Opening a community or creator lists their source posts. A search term can start a new feed even with zero matches.

## Data

Use the existing visibility-filtered directory for algorithms. Source browsing draws on an index of up to 160 recent posts per source, restricted to verified, non-removed posts from completed imports. Aggregate creators by platform and native ID and communities by platform and name. Clicking either shows the corresponding posts. No new ingestion, telemetry, seed content or simulated browsing.

## Coverage and limits

The public deployment has 12 overlapping collections from 78 posts, 72 source-specific creator accounts and 22 communities. The original searches covered open source, AI research and indie games. Additional subjects require new public content. Searching the directory and previewing a custom feed both use existing data. The directory indexes titles or the first 320 characters of post text. Feed art stays consistent when changing sort or switching views.
