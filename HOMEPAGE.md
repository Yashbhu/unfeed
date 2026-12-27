# The topic-first landing page

## Design plan

Cream #fcfaf4 canvas, ink #100f11, lilac #ebc9ff, yellow #ffe58b, strawberry #ffbbbf and peach #ffac8e. Heavy Geist sets the wordmark, headline and tabs. Regular Geist carries the pitch. The hand-drawn note points to the tabs.

    unfeed. ★                              How it works   Explore   ◐   My feeds

                         Build a feed for any topic.
                       What it contains and who decides
                       ( Type a topic      Create feed )

        Travel   Cinema   Food      ↙ Switch examples             mascot
       ┌──────────────────────────────────────────────────────────────┐
       │        Video and source           Article and source         │
       └──────────────────────────────────────────────────────────────┘

Center the first action. Left-align the titles in the folder. Stack examples on small screens. Keep the folder seam, hand-painted highlight and the character holding the edge. These carry Unfeed’s character while the form stays quiet. A working file folder shows the content and lets visitors compare three interests before they commit.

## Behavior

- The topic form uses the existing guest reader and editor. Keep preferences, drafts, private topic choices and signed-in lookup consent intact.
- The example tabs are editorial links with illustrative covers and short labels. Switching tabs never submits a topic, calls a provider, tracks a feed build or adds an example to the shared library.
- Suggestions and matches come from the actual directory. Keep one-tap starts for new guests, the mixer, public browsing and guest access.
- Keep Studio’s mascot choice, dark mode, keyboard navigation and reduced motion. The landing canvas should not change the reader palette.

## Light and dark

The same page supports the cream and dark references. Use the current theme and the existing light switch. In Pitch Black the mascot uses the reader’s neutral eyes and paws. The example folder is followed by three illustrated steps, the mixer, public feeds, questions and the footer. The globe uses actual public feed names and only offers shuffle when more than five feeds are available.

The travel mixer is labeled Example. Its three illustrated items show how changing a slider can affect order. A typed topic switches to a read-only preview of the shared library when it comes into view. No preview triggers paid ingestion. New readers can submit their own topic, choose a supported suggestion or explicitly combine the visible suggestions. Existing readers can create a separate feed without replacing interests.

## Local checks

Production build and Chrome checks at 320, 390, 724, 1440 and 1586 CSS pixels. External browser traffic blocked. Checked tab and keyboard navigation, dark preference across reload, example reranking and reset, FAQ, footer, empty input validation, guest creation, My feeds and returning reader handoff to the editor. The browser used an isolated PostgreSQL database with no posts.

## Artwork and generation prompts

The built-in ImageGen tool produced the [topic covers](public/topic-covers.webp) and [mixer examples](public/mixer-examples.webp). Both are local WebP illustrations. They never enter the shared corpus. Original publishers own the linked work. Caveat is self-hosted under [the OFL](public/Caveat-OFL.txt).

### Topic covers

```text
Use case: photorealistic-natural
Asset type: a single texture atlas for a tab-switching CSS sprite on a website. One image, a perfectly regular rectangle 2 columns by 3 rows of six wide editorial photographs, tightly abutting edge-to-edge. Output landscape 1920x1260 or a 3:2 aspect ratio image. No blank lines or borders between photos. Split strictly at x=50%, y=33.33% and 66.66%. Each photo is a wide panorama occupying exactly half the width and one third of the height. No words, no interface, no logos, no labels, no framing, no badges, no padding, no corner radius anywhere. Keep the key subject vertically centered in each panel.
Top left: Beautiful Swiss Alps, candid photograph taken leaning out of the window of a shiny fire-engine RED Swiss train, its side, red window frames, and dark glass reflections filling the left third and curving around the mountain into the middle distance, hot green pine trees and valley in center, sparkling turquoise lake below to the right and big snow capped Alps peaks and sunny blue sky beyond.
Top right: postcard photograph of Italian Amalfi Coast, view of a seaside stone terrace with a few prominent sunny YELLOW canvas umbrellas, tiny people on beach chairs below, a little white wooden boat anchored off the rocks, bright turquoise Mediterranean sea at right with hazy vertical cliffs of Positano, buildings in the distance, on a summer afternoon.
Middle left: a cinematic atmospheric wide shot of a single dark silhouetted adult holding an umbrella walking through Tokyo at night, neon electric blue and crimson lanterns reflected in the rain.
Middle right: cinematic close up of a vintage motion picture camera on set seen from the side with two film reels and a metal lens, rim-lit by a warm amber spotlight in a rich dark theater.
Bottom left: delicious thin-crust blistered Margherita Neapolitan pizza dotted with basil and fresh mozzarella on tomato sauce, beautiful close-up, natural bakery light.
Bottom right: rich Japanese ramen, soup with a jammy egg, green onion and chopsticks holding up fresh noodles, a blue ceramic bowl, editorial food photography.
All frames feel like real photos shot on location, incredibly tactile surfaces, sunshine, vibrant true colors. The result is one simple uniform full-bleed 2 by 3 grid, each row perfectly equal height, each photo exactly same size.
```

### Mixer examples

```text
One vertical 3:5 texture atlas for an interactive preview list, 3 equal-height panoramic editorial photos stacked vertically. There are precisely THREE image bands, one full width landscape photo per row. No gutter, no gaps, edge-to-edge with hard straight cuts at y=33.33% and y=66.66%, no titles or frames. Each centered composition is a beautiful tactile travel photo in morning sunlight. Top third: iconic canary yellow Lisbon streetcar approaching, three quarter view on a steep narrow old cobbled street of Portugal, pastel apartment buildings on either side. Center third: a red and cream electric train in Japan travels in front of snow capped Mount Fuji with soft pink cherry blossom branches framing the top, soft blue sky. Bottom third: bright sun, close shot of iconic Greek whitewashed architecture with blue dome in Santorini looking out over deep blue Aegean sea with islands. Accurate and luminous, real location travel photography, 35mm. No writing, no watermark, no graphics, no people in foreground. Each of the three distinct photos fills one third of the total height and the full width.
```
