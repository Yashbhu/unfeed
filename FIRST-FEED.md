# First read

A topic and one clear action should get a new reader to posts. Keep the full builder for named feeds, publishing and remixes. An extra tour would delay reading. Sending every visitor into the editor also makes them decide on a title, cover and ranking before they've seen a post.

## Design

Butter #ffef90, ink #19161d, paper #fffdf5, bubblegum #ff81ac and lilac #c6b4ff. Keep the existing chunky display type, Geist controls, hand-drawn underline and computer mascot. Let the chosen Studio theme take over in the reader. No new onboarding modal or dashboard cards.

    Desktop    unfeed.                 browse    sign in
               You're the algorithm.   peeking computer
               Pick topics             matching post
               Input   Show my feed
               Mixer   Editor

    Phone      unfeed.       browse   sign in
               You're the algorithm.
               Pick topics
               Input         Show my feed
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

A new guest can tap an arrow on a suggested topic to build a personal feed immediately. Suggestions need evidence in public post content or community names. URL slugs, handles and muted posts alone do not qualify. Typing, returning with saved interests, adjusting the mixer or signing in keeps the editable selection flow. The one-tap action uses the existing settings request and signals completion only after real matching posts render.

When a new guest has eligible suggestions, the landing form offers Mix all 3, Mix both or Try this topic. A tap submits exactly the visible topics. Each individual topic button starts its own feed. Shuffle changes those choices without submitting. Typing switches the primary action to Create feed and replaces the suggestions. Without eligible suggestions the form requires a topic. A first topic saves interests and returns ranked posts in the same settings request. Browse feed and Show my feed open Home without saving. If a returning reader types a new interest, the editor opens a separate preview and preserves existing interests. Paused personalization and custom mixer settings also go through the editor. Publishing still requires an explicit action.

The mobile reader shows a shortcut to edit the active topics. Date and language sit under Filters when topics are visible. Create offers Use my topics on a blank draft, and keeps sources, age and format together. Publishing and remixes continue through the existing review.

Verified in local Chrome at 320, 390, 768 and 1440 pixels, including guest adoption, local registration, sign-out and sign-in. The tests used an isolated database and retained public posts with external network requests blocked in Chrome. Physical devices and third-party identity providers were outside the test.
