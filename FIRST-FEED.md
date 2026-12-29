# First read

A topic and one clear action should get a new reader to posts. Keep the full builder for named feeds, publishing and remixes. An extra tour would delay reading. Sending every visitor into the editor also makes them decide on a title, cover and ranking before they've seen a post.

## Design

Butter #ffef90, ink #19161d, paper #fffdf5, bubblegum #ff81ac and lilac #c6b4ff. Keep the existing chunky display type, Geist controls, hand-drawn underline and computer mascot. Let the chosen Studio theme take over in the reader. No new onboarding modal or dashboard cards.

    Desktop    unfeed.                 browse    sign in
               You're the algorithm.   peeking computer
               Pick topics             matching post
               Editable topic   Generate feed
               Mixer   Editor

    Phone      unfeed.       browse   sign in
               You're the algorithm.
               Pick topics
               Editable topic   Generate feed
               Mixer   Editor
               Computer + example

    Reader     For you               Tune feed
               Sources               Filters
               Posts
    Builder    Name, topics, order
               Sources & filters   Advanced
               Preview             Save

Use the existing directory for examples. Never fetch on a keystroke. Keep preference writes explicit and separate from publishing. Leave room for the official badge.

## Verification

- [x] Guest first read, edits, return and refresh
- [x] Custom input, examples, drafts, optional controls and empty states
- [x] Phone and desktop keyboard and touch targets
- [x] TypeScript, integration, graph and cache checks

## First generation

For new guests, the active preview tab supplies an editable topic. Switching tabs or shuffling changes the suggestion locally. Selecting the field lets the reader replace it immediately. Clearing it leaves it blank. With no eligible preview, guests can type their own topic or browse. Account setup offers one named feed backed by a matching post until the reader edits their choices. Shared topics, drafts, paused personalization and existing interests take precedence.

Generate feed saves the submitted interests and returns a ranked Home feed in one settings request. A guest uses the shared library. The existing signed-in lookup controls still apply. Publishing stays separate.

Only a changed, nonempty selection can start a personal build. The badge completes after Home loads the matching saved settings, including a saved feed with zero posts. A failed request, sample data or a preview tab switch cannot complete it. Mindcase determines the unique count.

- [x] Offline Chrome checks covered touch, keyboard, double submit, custom topics, account setup, drafts, shared links and failed saves. The badge was replaced with a local test double.

The mobile reader shows a shortcut to edit the active topics. Date and language sit under Filters when topics are visible. Create offers Use my topics on a blank draft, and keeps sources, age and format together. Publishing and remixes continue through the existing review.

Verified in local Chrome at 320, 390, 768 and 1440 pixels, including guest adoption, local registration, sign-out and sign-in. The tests used an isolated database and retained public posts with external network requests blocked in Chrome. Physical devices and third-party identity providers were outside the test.
