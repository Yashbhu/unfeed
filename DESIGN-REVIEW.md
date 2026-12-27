# Unfeed design review

## Visual system

Sun #ffef88 is the continuous canvas. Ink #161419 and paper #fffdf6 carry text. Bubblegum #ff80af marks a choice. Pool #81dce5 and lavender #c2a8ff belong to objects and routes. Use Lilita only for short headlines. Geist handles all controls and prose. Scale the column around reading width and keep user-controlled fonts, density and media sizing.

    topic prompt             isometric computer / Peek
                   cable
    illustrated guide        inbox → mixer → shareable feed
    real mixer               sample of this ranking
    topics                   selectable globe
    public directory         search + shuffle
    oversized wordmark

    library     reading column                 mix controls
    Peek        author / readable post         interest graph
                one action strip

    graph       local / overview / search             close
    satellite discs and edges       one post / read / save
    previous stop                   continue exploring

A first pass shrank the diagram. That still showed every post twice. Use a single reading pane with a limited number of connected choices. Give the overview its own mode. Keep tap targets on phones and stack the post under the illustration. Use one deliberate motion at a time. Keep natural scrolling, guest access, private feedback and direct attribution.

## Review notes from the starting build

app/vector-map.tsx:210 - dropdown repeats the graph, long author text clips.
app/vector-map.tsx:290 - weak terms stand in for titles, six identical boxes compete for attention.
app/home.tsx:2407 - post repeats its destination, engagement and actions over three rows.
app/market.tsx:391 - repeated source strings bury differences between feeds.
app/spaces.tsx:145 - sign-in and setup have no visual connection to the landing computer.
app/landing.tsx:102 - visitors cannot start with their own interest until the third screen.
app/editor.tsx:181 - close immediately discards work.
app/controls.css:253 - dense settings and tiny form controls compete with the preview.

## References

[Obsidian graph interactions](https://obsidian.md/help/plugins/graph) informed the local and overview split. [WAI modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) informed focus, escape and close behavior. The visual language is Unfeed's.

## Delivery checklist

- [x] One yellow landing page with a topic input, optional motion, live ranking mixer, illustrated topic network and public directory.
- [x] Make the CRT interactive on sign-in and setup. Keep the theme and character chosen in Studio.
- [x] Keep the selected graph post visible and limit the orbit to four choices per page. Allow keyboard controls, search, an overview, backtracking and opening the source.
- [x] Offer a finite daily selection with explicit progress, resume, finish, bookmarks and a clear exit. No engagement timers or fabricated inventory.
- [x] Consolidate post actions and details, expose actual ranking terms, reduce context-dependent replies in unfiltered feeds and preserve chronological mode.
- [x] Rotate generated collections daily within their own group. Keep creator feeds first by default and add a working shuffle.
- [x] Keep valid drafts in the tab and confirm replacement or explicit discard. Keep creation, remixes and edits separate.

## Implementation decisions

Both Graph and Daily picks use the returned reader snapshot. They perform no extra embedding or provider work. The link graph treats a measured pair symmetrically. Sorting uses original cosine values. The graph browses up to the first 60 results. Trail history holds at most 60 IDs. The edition shuffles the first 20 ranked posts by UTC date, prioritizing self-contained posts when there is enough choice. The same reader can continue after refresh in the same tab. If the chosen IDs no longer fit the result set the edition is recomputed. A small corpus can yield repeats.

The original negative-feedback integration check required a demoted neighbor to remain visible. Both eligible neighbors of the first link fell beyond 60. The new test checks a negative contribution before ranking, then uses a highly connected post to exercise both positive and negative effects on the visible page. The negative case checks for stale positive signals and cross-reader leaks too.

## Verification

The local build compiled with TypeScript. The isolated integration run passed 60 checks. The independent pgvector suite passed both tests and regenerated 78 embeddings with the local model. Test fixtures stayed in disposable test schemas. Browser checks used the retained posts on desktop and at 390 and 360 CSS pixels. Checked the topic form, draft recovery, Graph in Studio and the reader, related posts, bookmarks, rank explanation, Discover shuffle, theme preview, Daily picks resume and finish. No Mindcase requests.

## Personal map and mascot correction

- [x] Replaced the old interest tree. Topic buttons and line ends share coordinates. The selected topic opens its matching posts. The sidebar uses the same topic identity. An original source link replaces Related posts when a lone match has no links. Removed technical model copy from the interface.
- [x] One pair of hands per face. The reader and Studio use a fixed edge-aligned pose even when the layout is wider than the SVG. The homepage releases the grip during travel and reuses it on the other side.
- [x] Checked a signed-in test reader with ClaudeCode, TopologyAI and NewswireDW against the retained posts. Each matched one post. Tested sidebar navigation, switching topics, reading a result and opening the graph at 1290 and 360 CSS pixels. Applied a 180px Peek and Split layout in Studio, returned to the actual feed and checked the result after refresh.

## Illustrated guide and identity

- [x] Make How it works reachable on phones and desktop. Link each inline drawing to its real control or destination. Respect paused motion and the system motion preference.
- [x] Change the mixer explanation on focus or adjustment using the same rules as ranking. Carry typed topics into the tour.
- [x] Add direct Google sign-in through the existing server session flow. Keep sign-in choices specific to the configured host. Retain guest, password and Clerk support.
- [x] Verify local account isolation, signed Google and Clerk responses, cancellation, replay rejection and database-backed graph behavior.
- [x] Configure Unfeed Web for the production callback, register the homepage, store two sensitive Production variables in Vercel and deploy without turning on imports or billing.
- [x] Verify the deployed sign-in button, real Google login redirect, PKCE, scopes, cancellation and return to login. Check the illustrations at 1280 and 375 pixels, including carrying an interest from the hero to the topic picker. Check production login at 390 pixels.
- [ ] A reader still needs to consent with a real account for an end-to-end session check. Google Auth Platform remains in Testing. See [Google setup](GOOGLE-SIGN-IN.md) before changing scopes or publishing branding.

## Pitch black

- [x] Put Dark mode in the reader menu and Studio, with a moon or sun on the landing page. Keep the canvas black, use warm off-white type and reserve color for actions, content and the mascot.
- [x] Save the switch on this device, independently of sign-in and shared themes. Restore the mode before first paint and sync it across tabs. Keep light surface choices intact while hidden.
- [x] Check phone and desktop layouts, all four Studio presets, reload, the feed editor and switching back to light. Cover cross-tab and history restoration in the appearance tests.
