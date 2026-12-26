# The yellow homepage

## Art direction

Butter #ffef88 from first pixel to footer. Ink #161419 outlines. Lilac #b89bfa for the computer casing. Pink #ff75ad for cables and active switches. Blue #71d4ed for the globe. Porcelain #fffbea for hardware. Lilita carries the oversized titles. Geist handles verbs, settings and reading.

    unfeed.*            How it works   Explore   Studio       Sign in

    You’re the          /--------------------------/
    algorithm.          /    chunky slanted CRT    /  ~ pink cable
    Build feed         |   face peeks from side  |  mouse
                       |_________________________|
              keyboard                           scroll
         \______ cable ____________________________________
    three real sliders                           headline
    on a mixing desk                             ranked post
                    ___ cable ___
    Topic picker                            wire globe
    user input                              orbiting topic buttons
                       arrow
    Explore by feed, person, community, post or any search
    links                         back up
    unfeed.                                       *

The old two-block layout put a static directory immediately after the pitch. The revised flow keeps the yellow surface continuous and takes visitors through a working interaction first. Stagger the alignment on desktop. Stack in reading order on phones. Use native page scrolling with optional smooth anchor motion. No scroll trapping. A single hand-drawn cable connects the scenes. The mascot looks out from alternate edges and Skate is optional.

## Design review

The first sketch used a wall of suggested topics. Drop that because first-time visitors should be able to build something outside our existing catalog. Base suggestions on real library signals, accept free text, and open the actual editor with the same weights and topics. Save the directory for scene four. Do not invent posts or counts. Respect reduced motion and provide real keyboard controls for the mixer and nodes.

## Implementation checklist

- [x] One yellow homepage, an interactive CRT and a footer with account, studio, marketplace and guest links.
- [x] Animate the default black Peek between both edges, with stationary grips, independent eye motion, a manual side switch and reduced motion support. Offer Skate separately through Studio.
- [x] Rank on the server through the existing read path. Delay the first preview until the mixer approaches the viewport, debounce changes, cancel stale requests and highlight the first changed position in the top five.
- [x] Rotate topic candidates from public rules, hashtags and communities, favoring distinct posts. The globe illustrates the draft. The reader Graph remains the personal vector view.
- [x] Support eight custom topics, session-scoped drafts and transfer of the actual weights into the full editor.
- [x] Move [search and public browsing](FEED-MAP.md) to scene four. No new imports or provider jobs.

## Verification

A two-topic request for game and steam from the hero returned 21 matches against the retained library. The first screen also resumes a saved draft and offers a motion toggle.

The isolated desktop and phone checks used the 78 retained posts. Setting freshness to 100 and adding gaming and steam opened a seven-post preview with the same topics and slider. Applying Skate in Studio and reloading the homepage kept the chosen character. PostgreSQL and local pgvector checks run separately with npm run integration and npm run test:graph.
