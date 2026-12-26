# First feed

## Design decision
With a 1280 × 720 viewport the original first frame was about 556 × 590. Finishing required a second form that pushed the save action below the viewport. A smaller two-step card still makes readers review every platform. Use a single open canvas, compact controls and optional source settings.

Butter #ffef90, ink #19161d, paper #fffdf5, bubblegum #ff81ac and lilac #c6b4ff. Keep the chosen Studio palette. Use the theme display face for one question and Geist for everything interactive.

    Desktop      Computer mascot    What are you into?
                                    Add topics
                                    Suggestions / shuffle
                 Library example    Sources & mutes
                                    Show my feed    Skip

    Phone        Question and mascot
                 Add topics
                 Suggestions / shuffle
                 Sources & mutes
                 Show my feed    Skip
                 Library example

Keep all controls left aligned. Let the illustrated computer own the space. A selection should change color and reveal a real example without moving a target. Preserve keyboard focus, previous drafts, guest access, and room around the official badge.

## Implementation and checks

- [x] Topic choices and custom entries share eight slots. Shuffle fills the free slots. Enter or + adds typed topics. Show my feed also accepts unfinished input.
- [x] Show one matching library link when available. The link is an example only. It respects source choices and mutes, and stays hidden for sample data or paused personalization.
- [x] Sources and mutes are optional. They open in the same space. Platforms awaiting their first import sit in a disclosure.
- [x] Drafts stay in this tab, scoped to the reader. Saving persists preferences through the existing settings endpoint. Skipping leaves saved settings alone.
- [x] Checked a 1280 × 720 browser session against an isolated database with 78 retained posts. Skip, saving, selecting sources, shuffling, filling all eight slots, and draft and feed reloads worked. Inspected server-rendered layouts at 320, 390 and 440 pixels with scripts off. Physical phone testing remains open.
- [x] Production build, 89 integration-suite tests and graph verification passed. Rebuilt and reran the five onboarding tests after bounding the picker.
