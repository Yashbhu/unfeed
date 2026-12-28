# Unfeed sources and costs

The web app reads a shared PostgreSQL library. Browsing, previewing and filtering do not buy posts. A signed-in feed build with topic search enabled, manual refresh or explicit Discover search can buy missing rows from Mindcase under the [shared limits](SYNC.md#live-mindcase). Vercel and database usage are separate. Reader concurrency still affects latency and capacity.

## Check the price offline

Run `npm run refresh -- --plan` to print per-batch maximum reservations without opening the database, calling Mindcase or needing a key. Example for the three requested sources:

```sh
UNFEED_SOURCES=Instagram,Substack,Medium UNFEED_ROWS_PER_SOURCE=10 npm run refresh -- --plan
```

| Search | Row cap | Estimated maximum |
| --- | ---: | ---: |
| [Instagram hashtag](https://api.mindcase.co/v1/data/instagram/posts) | 10 | $0.023 |
| [Substack links via Web Search](https://api.mindcase.co/v1/data/web/search) | 10 | $0.010 |
| [Medium keyword](https://api.mindcase.co/v1/data/medium/posts) | 10 | $0.020 |

One shared refresh in this example reserves $0.053. At 1,000 reads that is $0.000053 per read if amortized across all readers. The three imports cost the same if nobody reads them. The provider can bill a returned row even if Unfeed rejects it. Instagram's schema assigns its flat fee to each input mode. Unfeed sends one hashtag per job, reserving one search fee even for an empty result. The LinkedIn reservation includes an extra $0.001 margin because the catalog repeats the mode fee. Verify actual charges in the runs ledger.

## Scope and safeguards

- [x] Cross-check the [catalog](https://mindcase.co/apis.md) and public schemas. The scope is searchable public posts, video links, articles and project links. Profile lookups, private content, comments, commerce, contact lists, URL-only lookups and unbounded searches are outside this catalog.
- [x] Validate required input, cap, modes, prices and identity fields before billing. Reject malformed dates, invalid links and unverifiable provenance. Rebuild the discovery catalog only after accepting posts. The live endpoint can still change its contract.
- [x] Display Instagram previews and caption links from hashtag search, including matching reels. Skip captionless posts. The Mindcase Medium adapter excludes members-only rows. Substack has no dedicated API in the checked catalog. Use one domain-restricted query and store only the title, publication host, dated link and provenance for `<publication>.substack.com/p/<slug>`. No custom domains, undated hits, paywall access or inferred authors. A link may lead to a subscriber page. News results display the destination hostname. The source hosts the media.
- [x] Exercise concurrent imports with simulated transport in disposable PostgreSQL. Four workers racing for the same three slots produced one job per source. 100 concurrent service reads made zero outbound fetches. This checks billing isolation, not production throughput.
- [ ] Additional paid adapters need separate verification. Existing Mindcase imports cover X, Reddit and YouTube. Direct imports have their own receipts. No sample rows are published. Review [provider terms](https://mindcase.co/terms) and third-party rights before enabling imports.

## Direct sources

The [allowlist](lib/public-feeds.ts) controls publisher selection. Eight platforms can refresh without Mindcase. Hacker News uses top stories and YouTube uses known channel uploads. The remaining checks cover a limited public selection on six platforms.

- [GitHub repository search](https://docs.github.com/en/rest/search/search#search-repositories) looks for recent public repositories with at least 20 stars. Exclude forks, archived projects and disabled repositories. Only the Actions worker uses a read-only job token for this fixed GitHub endpoint.
- [Medium topic feeds](https://help.medium.com/hc/en-us/articles/214874118-Using-RSS-feeds-of-profiles-publications-and-topics) rotate between design and technology. [Substack](https://support.substack.com/hc/en-us/articles/360038239391-Is-there-an-RSS-feed-for-my-publication) starts with the [Gary Marcus feed](https://garymarcus.substack.com/feed). Keep public headlines and links only. A publisher may require a subscription to read the full article.
- [Google News](https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en) uses the US English RSS edition with publisher attribution and the supplied Google link. [NASA](https://www.nasa.gov/feed/) supplies science news. The [Ethereum Foundation](https://blog.ethereum.org/en/feed.xml) supplies crypto news. These are selected feeds with no general platform search.
- Each new feed has a 1 MiB response cap. Ignore RSS content bodies, reject redirects and XML document types, and limit imports to the latest two eligible entries within seven days. Only inserts change post freshness. See [current scheduling](SYNC.md).

## Operating limits

Manual imports use the order below for a blank or `all` selection. [Scheduled imports](SYNC.md) prioritize gaps in current coverage and skip topics without active readers. One explicit invocation takes one group, progressing on later six-hour slots. The number of rows defaults to three per source for rotations and fifteen for a pinned list of at most six sources. Override with UNFEED_ROWS_PER_SOURCE. The probe flag uses one row per source and can still cost money. The CLI never starts from a page view. The daily limit defaults to zero. The web deployment excludes the worker entry point.

| Group | Sources | Maximum reservation at 3 rows each |
| --- | --- | ---: |
| 1 | Instagram, Substack, Medium, X, Reddit, YouTube | $0.03920 |
| 2 | TikTok, LinkedIn, Threads, Hacker News, Telegram, Facebook | $0.08600 |
| 3 | Pinterest, Lemon8, Rumble, Naver, GitHub, Google News | $0.05250 |
| 4 | News, Crypto News, Bilibili, Douyin, Kuaishou, Pipixia | $0.12750 |
| 5 | Weibo, WeChat, Xigua, Youku | $0.12000 |

The full estimate is $0.42520 across five invocations. The current $0.25 cumulative testing cap prevents a full rotation. A reservation uses the same database advisory lock and unique slot as every other worker. Unavailable budget can leave a partial batch. Keep all reservations, including failed or uncertain jobs. The local limit of six starts per rolling minute is lower than the [documented provider limits](https://mindcase.co/errors.md). Other deployments or other ledgers can spend independently.

## Media and format rules

In Create, choose sources and **Post format**. All formats preserves the existing mix. Photos & pins, Videos & reels, Articles, Text posts and Repositories filter eligible posts across platforms before engagement normalization and reranking. The rule travels with a published feed or remix. Existing YouTube records count as videos. Older records with no preview metadata otherwise remain text unless a later authorized import supplies it.

- Photo previews use allowlisted HTTPS hosts and no referrer. A carousel keeps at most four distinct previews. Swipe, arrow buttons and keyboard arrows move between them. Tapping an image opens the verified post. The browser contacts the image host directly.
- Videos use a still and open the source for playback. No automatic playback or video downloads. If a signed thumbnail expires, the original link remains. A missing image never triggers an import.
- Substack shows dated publication links, Medium shows public headlines, and news opens the identified publisher. Unfeed never fetches paywalled bodies.
- Five returned rows each from Instagram hashtag, Pinterest, Medium and Substack domain search reserve $0.04550 in total. Use the offline planner to change the mix. Filtering a post out of the display does not refund a billed row.
- Offline browser checks covered widths of 320, 390 and 1366 pixels, gallery navigation, a failed Pin image before hydration, source selection, and the Articles preview. Forty simultaneous local HTTP reads on an isolated four-post test library returned 40 successful responses, with no new import reservations. This test does not forecast hosted performance.
