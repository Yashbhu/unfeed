export const guideTitle = "How to build, tune and share social feeds | Unfeed";
export const guideIntro =
  "Learn how to combine posts from different platforms, see why one post ranks above another, and remix a public feed without changing the original.";
export const guides = [
  {
    slug: "build-a-custom-feed",
    art: "build",
    title: "How to build a custom social media feed",
    label: "Build a custom feed",
    intro:
      "Choose a topic, select the sources you want, and preview the results. In Unfeed, you can mix videos, discussions and short posts in one feed without connecting your social accounts.",
    action: "Choose your topics",
    href: "/?view=Discover#start",
    sections: [
      {
        title: "Start with one thing you want to read about",
        body: "Type a topic into the homepage and choose Build feed. A useful starting point is a specific interest like indie games. If you also want the tools behind the games, add game development as a second topic. Separate topics with commas. You can mix up to eight.",
      },
      {
        title: "Choose where the posts come from",
        body: "Under Sources, keep the platforms you want. For example, pair YouTube videos with Reddit discussions and add X for shorter updates. Unfeed reads public posts already in its library. Use Other sources to save preferences for platforms with no imports yet.",
      },
      {
        title: "Decide what has to match",
        body: "Topics give posts more than one way to qualify. If every result needs a phrase, put it in Require every phrase under Advanced settings. Add unwanted terms to Exclude. Use Exact topic phrases only when related ideas make the results too broad.",
      },
      {
        title: "Read the preview before saving",
        body: "Check the first few posts. Try Fresh first for recent releases or Balanced for a mix of relevance and recency. If the preview is empty, set Published to Any time, remove a required phrase or pick another source. A preview only searches the existing library.",
      },
    ],
    exampleTitle: "A feed for games you can learn from",
    example:
      "Start with indie games. Add developer diary as a topic for behind-the-scenes posts. Exclude giveaway. If you only want posts about how games are made, try moving developer diary to Require every phrase and compare the preview.",
  },
  {
    slug: "how-feed-ranking-works",
    art: "rank",
    title: "How does Unfeed rank posts?",
    label: "Understand feed ranking",
    intro:
      "Unfeed first removes posts that break your rules, then scores the rest using relevance, freshness, personal affinity, quality and engagement. A final pass reduces repetition.",
    action: "Try the ranking mixer",
    href: "/?view=Discover#tune",
    sections: [
      {
        title: "Filters decide what gets in",
        body: "Your source choices, time window, muted phrases and required words narrow the list. A similar post can match by meaning when related matches are enabled. It still has to pass the filters. Turn on Exact topic phrases only to require a direct topic match.",
      },
      {
        title: "Five signals decide the order",
        body: "Relevance measures the topic match. Freshness favors recent posts. Affinity uses your interests and feedback when personalization is on. Quality looks for clues like promotional wording or excessive links. It does not verify accuracy. Engagement compares reactions with posts from the same platform and a similar age group. With fewer than 30 comparable posts, the engagement score stays neutral.",
      },
      {
        title: "Variety makes room for other voices",
        body: "Unfeed skips near-duplicates and can move similar posts, repeated creators or a run of posts from one source lower. Increasing Variety changes their spacing. It cannot add another source if only one has matching posts.",
      },
      {
        title: "Check the reason on a real post",
        body: "Open Why? beneath a post in the reader. You can inspect the signals that moved it and see when repetition lowered its position. Switch to Latest to compare the ranked feed with publication order.",
      },
    ],
    exampleTitle: "What changes after two days?",
    example:
      "In ranked mode, the freshness signal halves every 48 hours. A two-day-old post gets half the freshness of an otherwise identical new post. A stronger topic match can still put it first. Turn up Freshness to give that difference more weight.",
  },
  {
    slug: "follow-or-remix",
    art: "remix",
    title: "Should you follow or remix a feed?",
    label: "Follow, remix or publish",
    intro:
      "Follow a feed to keep the creator’s rules and receive their edits. Remix it to save an independent version with your own topics, sources and ranking. Both start from the same public feed.",
    action: "Find a feed to remix",
    href: "/?view=Explore",
    sections: [
      {
        title: "Preview the rules",
        body: "Go to Discover, select a feed and look through the preview. Open Algorithm to inspect the rules. The preview shows the creator’s mix. When you open the feed, your personal source and topic preferences can also affect what you see.",
      },
      {
        title: "Follow for a shortcut that stays current",
        body: "Open the feed and choose Follow. You can return to it in My feeds. When the creator changes the rules, you get the updated version. Unfollowing removes that shortcut.",
      },
      {
        title: "Remix when you want to make changes",
        body: "Choose Remix on a public feed. Give your version a name, change a source or ranking control, and inspect the preview. Save your copy. Later edits to the original rules don’t overwrite yours.",
      },
      {
        title: "Share the rules you choose",
        body: "Keep your copy private if it’s just for you. To share, review the name, cover, rules and any included style before publishing. Share the public link. Readers can open it without signing in. Your personal reading history stays separate.",
      },
    ],
    exampleTitle: "Same topic, different pace",
    example:
      "A friend follows everything in open source, but you prefer project announcements. Remix their feed, narrow the topics, and switch to Fresh first. Your friend keeps the original mix.",
  },
  {
    slug: "combine-reddit-youtube-x",
    art: "build",
    title: "How to combine Reddit, YouTube and X in one feed",
    label: "Read three platforms together",
    intro:
      "In Unfeed, choose one topic, turn on Reddit, YouTube and X under Sources, then preview the mix. You can read public posts without connecting any social accounts.",
    action: "Build a cross-platform feed",
    href: "/?view=Discover#start",
    sections: [
      {
        title: "Start with a question",
        body: "Suppose you want to learn how people make indie games. Search Discover for indie games and open a feed to see the posts it collects. You can remix its rules or start your own feed with that topic.",
      },
      {
        title: "Check what each source contributes",
        body: "Use the source filters to look at one platform at a time. You might find a development walkthrough on YouTube, a troubleshooting thread on Reddit and a short project update on X. Open the original post for the full discussion.",
      },
      {
        title: "Adjust a one-sided mix",
        body: "Switch back to All. Raise Variety if one creator or source dominates. When you care more about a specific technique than recent news, raise Relevance and lower Freshness. Compare the first few results after each change.",
      },
      {
        title: "What if a platform is missing?",
        body: "Unfeed ranks public posts already in its library. It cannot import a private timeline or guarantee a post from every platform. Remove a required phrase or widen the time window to see whether more posts qualify.",
      },
    ],
    exampleTitle: "A useful first comparison",
    example:
      "Try indie games with all three sources. Then switch off X and check whether the longer discussions and videos answer your question. Keep the combination that helps you learn.",
  },
] as const;
export type Guide = (typeof guides)[number];
