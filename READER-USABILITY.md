# Read a topic and change your mind

The first visit should answer one question quickly. Can I read about something I like? A second visit should make it easy to change that choice while keeping the first topic.

## Findings and changes

Locations refer to the baseline at `22aba62`.

| Location | Observed failure | Revision |
| --- | --- | --- |
| `lib/tour.ts:175` | The public home page offered “And” as an interest. | Filter common connectors from suggestions. Keep deliberate input valid. |
| `app/landing.tsx:207` | A returning reader's second topic opened the editor. | Add ordinary topics to the existing feed. A separate feed, custom mix or paused personalization still opens a preview. Empty input without suggestions opens the reader. |
| `app/home.tsx:4257` | A test with one match immediately displayed 19 unrelated posts. | End the topic list at its last match. Offer other posts separately. Reveal and collapse them in place. |
| `app/home.tsx:4899` | A source with no matches promoted sign-in before removing the filter. | Offer “Show all sources” first. Keep secondary exits in More options. |
| `app/home.tsx:1989` | The phone header hid the current topic and active restrictions. | Keep the primary topic and count in the header. Show only changed filters. Each filter can be reset separately. |
| `app/feed-tuning.tsx:120` | Invalid input had no error association. Replacing a list required removing every item. | Associate the error with the input. Allow Clear topics and Undo clear until the draft changes. |

## Decisions challenged

- Permanent filter controls competed with posts. Hiding every setting also hid the reason a feed was empty. The compromise is a compact default bar with removable active filters. This applies [progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) and adapts [Baymard's filter research](https://baymard.com/blog/ecommerce-filter-ui) to feed reading.
- Showing every recovery action at once gave the first empty state four competing buttons. Show one direct exit first when several are available. [No-results research](https://baymard.com/research-articles/no-results-page) informed the alternatives. Whether readers find More options is still an open question.
- Truncating suggestions fit the phone but concealed what Mix all would save. Wrap long sets into two rows. A first pass at the topic dropdown hid the full list behind “For you”. The sheet now lists the selected topics beside Edit topics. See [recognition over recall](https://www.nngroup.com/articles/recognition-and-recall/).
- The [Impeccable critique workflow](https://github.com/pbakaus/impeccable) informed the hierarchy review. A visual inspection alone missed labeling and heading-order issues found by axe.

## Verification

- [x] Build and type-check. Run the local PostgreSQL integration suite with external provider calls mocked. Two graph checks require a separate retained-post database.
- [x] Use a disposable guest in Chrome with local test posts. Start with Makeup, reveal and hide other posts, choose an empty YouTube view, restore sources, change dates, refresh and reset dates.
- [x] Add Cats, refresh, reach both interests through the options sheet, clear, undo, cancel and reopen. Change the quality filter and refresh. Check 50- and 51-character input.
- [x] At 320, 360, 390, 430, 740, 741, 960 and 1360 CSS pixels, check page width. Check the first post starts within the first 94 pixels on phones. Scroll past 20 posts.
- [x] Run axe-core on the landing page, reader, Tune, feed options, empty source and dark Tune. This automated sample cannot establish accessibility conformance.

## Next test with people

No participant sessions were conducted. Use [neutral task prompts](https://www.gov.uk/service-manual/user-research/using-moderated-usability-testing). Give a first-time reader a phone with a fresh session. Ask them to think aloud. Avoid naming controls or guiding their first tap.

1. “Find something about a hobby you like. Open the original.”
2. “Keep that interest and add a different one. Show me what you expect to see tomorrow.”
3. Start on a source with no matches. “Get your posts back without losing your interests.”
4. “Try changing the topics. Now leave them the way you found them.”

Record first tap, time to first relevant post, backtracking, accidental editor opens and whether help was needed. Ask which posts they expected and which they would remove. Revisit the dropdown and empty-state labels if readers miss the recovery action. Do not infer success from traffic or badge counts.

## Follow-up after the live check

The public page still offered “open” as a standalone subject. Landing and Tune now use the same suggestion policy. Full phrases such as “open source” still qualify. Manual topics are unaffected.

On the same public snapshot, the median time for the local Node starter-topic function fell from 331 ms to 13 ms across three cold runs per implementation. The input contained 1,104 recent entries and 397 candidate terms. The new code indexes the words from each entry once and checks exact phrases and punctuation against matching entries. With the same eligibility rule applied to both implementations, the suggestion order matched across the one-day, seven-day and all-time windows. This is a function benchmark. Network and page rendering time are excluded.

## One topic across apps

A new visitor should be able to answer “Why use this?” by following a subject they already check in several apps. The first action is picking that subject. Show real matching posts before asking the reader to name a feed or learn about ranking.

- Home keeps the feed, topic picker and filters together. The menu holds secondary tools and privacy. The official Mindcase badge retains its own space.
- A new feed waits for a topic or a deliberate choice to see all topics. Preview and save work with default settings. Naming, sources and ranking sit inside Customize feed. Editing or remixing an existing feed preserves its rules.
- Copy topic link in Tune shares just the visible terms. Anyone with the link can read those terms. The preview uses the recipient’s available posts and filters. Opening it leaves their interests intact. Publishing a feed shares the actual configuration through the existing public feed flow.

Local browser checks cover choosing a topic, opening an invitation without changing interests, adjusting a draft, refreshing, reviewing publication and saving privately. The mobile layout check reserves a 156 × 28 frame without loading tracking. These checks cannot establish comprehension.

For the next test, send a topic link to a small group that follows the subject. Give no instructions. Ask each person to describe what the link offers, find one useful post, and send a different topic to a friend. Record where they hesitate, what they think will be public and whether they need help. Compare with people who land on the homepage.

## New feed preview

- Read the shared index after a short typing pause. Reuse an identical result when the reader submits the topic. Guests can preview without connecting a social account.
- When a new feed has no matches in the default week, check all dates once. Show the wider window and let the reader switch back. Keep explicit date limits, edited feeds and restored drafts intact.
- For a single topic with zero matches, signed-in readers can request one search from the preview. Recheck cached posts, try direct adapters, then use the existing bounded Mindcase fallback. Typing never requests a provider.
- Draw suggestions from varied interests with evidence in the shared library. Suggestions reflect available posts and can still miss after personal filters or strict matching.
- Check the topic buttons, preview links, source controls and save actions at phone and desktop widths. The Graph menu item keeps its name across views.

## First visit and Home controls

Use Geist for posts and the headline, the existing heavy wordmark for the brand, and the hand-drawn mascot at the folder edge. Paper #fcfaf4, ink #100f11, lilac #eccaff, butter #ffe587 and peach #ffab8b keep the landing page recognizable. Respect the existing dark palette.

    Landing                       Reader
    [wordmark           Browse]   [topic +2   Filters   Tune]
    [problem and topic input  ]   [first post               ]
    [topic | topic | topic   ]   [second post              ]
    [linked posts by source  ]

Center the invitation and align real post excerpts left. Repeating the same topics in a separate chip row would give two different actions the same label. Use folder tabs for previewing without saving, then one explicit action to open a feed. Keep sorting in Filters and Graph in the menu. Custom layouts keep their chosen Controls position.

The daily guest query in scripts/metrics.sql separates visits with no first-feed request from requests without a confirmed result. A network interruption can look like a missing result. Use the percentage of requests with confirmed matches alongside the share of landing visitors who reached a match. Opening a topic preview tab never records a build or changes an interest. A confirmed match only means a result was displayed. It does not establish that the reader liked it.

## Discover

On the 390 px baseline, 15 platform choices and four tabs put the first feed near the middle of the screen. The revised list shows the first feed directly below search. Readers can follow it in place or tap its name for posts. Platform, sort, creators and communities live under Filters. The preview opens on request and returns focus to its row on close.

Search groups matching feeds and posts. When both match, show up to three feeds above the posts with a link to all matching feeds. If there are no suggested feeds, show available posts within the selected platform. External checks still require an explicit action. Typing and Enter only use Unfeed's index.

Suggestions favor feeds with recent matches and a clear topic name. Within equal scores, show different names before repeating one. Following a feed no longer reorders the list. Check the new flow with tests/discover-list.test.ts and the database-backed market tests. Verify follow, refresh, unfollow, filter reset and focus return on phone and desktop.
