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

The primary button saves interests and returns ranked posts from the same settings request. For new guests the empty field offers an explicit mix of the visible suggestions. Shuffling changes the mix before submission. Typing replaces that mix. With no eligible suggestions, or for a returning reader, empty input still opens Home without changing preferences. Browse feed always opens Home without saving. Returning readers add to their existing topics. A paused profile, a full topic list with new picks or adjusted mixer weights opens a separate preview instead. No new login requirement or automatic publication.

The mobile reader shows a shortcut to edit the active topics. Date and language sit under Filters when topics are visible. Create offers Use my topics on a blank draft, and keeps sources, age and format together. Publishing and remixes continue through the existing review.

Verified in local Chrome at 320, 390, 768 and 1440 pixels, including guest adoption, local registration, sign-out and sign-in. The tests used an isolated database and retained public posts with external network requests blocked in Chrome. Physical devices and third-party identity providers were outside the test.
