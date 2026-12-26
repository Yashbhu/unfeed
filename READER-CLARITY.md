# A simpler first read

## Plan and review

Keep Butter yellow #ffef90, paper #fffcf4, ink #161419, muted #655f58 and the existing pink sticker accent #ff5584. Inherit each Studio theme's palette and display face. Use Geist for the reader controls and copy. Keep Unfeed's mixer illustration, wordmark and peeking mascot.

    Library + mascot  | For you   Date range    Picks | Mixer
                      | Source    Sort    Language    | Tune feed
                      | Post and direct feedback      | Feed order

Left-align post copy with the title. On phones, keep Tune feed in the title row and put the date range in the row below it. The first version offered a walkthrough. Replace it with suggestions drawn from real posts and one sentence about what likes do. People can act without dismissing a tour. Keep the advanced editor accessible separately.

## Engineering checklist

- Default live Home and new feed drafts to the last seven days. Respect explicit date choices, existing shared recipes, saved posts and sample mode.
- Filter on publication time before bounded retrieval. Invalidate results when the cutoff passes a post, even without another import.
- Persist Home's date range per reader. Keep an empty result honest and give it an action to widen the window.
- Show a short path from topics to the first feed. Preserve advanced settings.
- Verify guest and returning-reader flows at phone and desktop widths. Test window transitions and cache isolation without paid imports.

## Decisions and verification

- Home uses a rolling publication window. A preference of 0 explicitly requests the archive. Unset preferences default to 168 hours on live reads. Older recipes keep their original rules. Liked topics and bookmarks keep access to older items.
- Use the existing preferences JSON and the source and publication index. The earliest eligible publication timestamp joins the Home cache key and the private refresh token. Expiry changes both even without writes. Custom windows bypass shared ranking. An already open page can keep its current results until the next read.
- The archive still counts toward worker reuse. Changing the date filter alone never queues a provider job. A week with few posts can produce a sparse feed. Offer an explicit way to widen the window.
- The local integration run passed 162 tests in 50 test files. The graph suite also passed separately, including the two database checks skipped by normal integration. The age tests cover a cache boundary, separate readers, archive recovery, a saved post and a truly empty day.
- Chrome checks covered 10 widths from 320 through 1360 pixels, topic selection, date changes and reloads, creation from the landing page, changing sources and returning from empty results. Tests used an isolated copy of the library with external requests blocked.
- Production guest smoke check on December 26, 2026 returned 193 Home results across 10 sources, all less than a week old. The normal 60-post page, Latest, X, Reddit and YouTube passed separately. No paid provider requests were used for these checks.
