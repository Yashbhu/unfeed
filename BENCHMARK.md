# Unfeed ranking benchmark

## Result

Keep hybrid ranking enabled for these posts. The biggest improvement was finding posts described in different words. The gain from a single like was smaller, particularly across sources. The provider ledger held at nine runs. This test used zero additional API credits.

Both systems ranked the same 78 retained posts, with 26 each from X, Reddit and YouTube. The script checks the sorted IDs, contents, completed import receipts, current embeddings and absence of extra retained posts before scoring.

| Quality metric | Previous | Hybrid |
| --- | ---: | ---: |
| Topics with a relevant result in the first five | 5/12 | 12/12 |
| nDCG@5 | 0.387 | 0.899 |
| Precision@5 | 0.200 | 0.467 |
| Recall@5 | 0.317 | 0.792 |
| Distinct sources in the first five, mean | 0.833 | 1.500 |
| Correctly empty off-topic queries | 2/2 | 2/2 |
| Single-like trials with a relevant result in the first five | 36/50 | 42/50 |
| Single-like trials with a relevant result from a different platform | 28/50 | 29/50 |

## What changed

The previous system combines PostgreSQL full-text retrieval, a 96-dimensional hashed word vector, recent and author candidates, deterministic scoring and diversity. Its post graph uses TF-IDF. The hybrid system keeps those candidates, adds local MiniLM embeddings in pgvector, blends semantic and literal evidence, and uses the new vectors for feedback and post links. Both enforce explicit filters. See [personalization decisions](PERSONAL.md).

For “video games copied by a streamer”, the previous system missed every labeled post. Hybrid returned all three. For “open source” both had four relevant posts in the first five. For “indie game marketing” both found the single labeled post, but hybrid also returned two unjudged-as-relevant posts. For “open weight models” hybrid recovered only one of three.

## Method and limitations

The assistant assigned binary relevance labels using stored titles and short excerpts before comparing results. Four calibration topics are excluded. The 14 test queries include 12 with matches and two without. They deliberately include paraphrases. Metrics average across the 12 positive topics. Precision divides by five even if fewer posts were retrieved. Recall divides by the number of labeled matches. nDCG discounts lower positions. Negative cases are counted separately.

For the second test, each labeled post in every test topic with at least two matches became one simulated like. Neither ranker received the topic. The remaining posts with that label were targets. Both ran with For you weights and the existing feedback graph. The liked post was removed before taking five. Eight trials changed from miss to hit and two went the other way, Claude seed 20 and AI researchers seed 57. The trials share posts and broad topics contribute more cases. No actual user events were logged.

The sample is small and technology-heavy. These judgments are approximate and lack independent review. These results do not measure user satisfaction or retention. English semantic similarity may be weak on other languages. With fewer than 40 posts per platform the recent pool already includes the whole corpus. This tests ordering and matching. It cannot establish large-index recall or HNSW throughput.

## Timing on the local Mac

| Retrieval, ranking and post graph | Previous | Hybrid |
| --- | ---: | ---: |
| Uncached topic, median | 2.247 ms | 6.449 ms |
| Uncached topic, p95 | 3.538 ms | 9.030 ms |
| Cached topic, median | 1.723 ms | 4.531 ms |
| Cached topic, p95 | 2.973 ms | 6.589 ms |

The final recorded run used four repetitions per topic and cache condition, alternating execution order. Each system had 56 timed queries per condition. Only the application query cache was cleared between uncached topics. Database and model were warm. The first hybrid request with model startup took 214.529 ms. Every repeated query produced the same top five. Timings exclude network, browser rendering, ingestion and the separate single-like experiment. Local load affects timings.

## Reproduce

Use the existing authorized database. No posts or credentials are included in the release. Follow [setup](README.md), then run `npm run benchmark`. The script reads existing rows and replaces [benchmark-results.json](benchmark-results.json). IDs in the [judgments](scripts/judgments.json) and results are one-based positions in the database's sorted post IDs. The clock is fixed at 2026-12-26 00:00 UTC. If the snapshot changes the script stops. Do not fetch replacements to force a match.

Run `npm run test:graph` against this local public schema to recheck isolation. It creates and drops its own temporary schema with retained posts and receipts, runs the encoder from disk and verifies suppression, pause, reset, independent readers, private previews and edit/removal invalidation. The ordinary integration suite uses labeled fixtures and skips this corpus-specific test.
