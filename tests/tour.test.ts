import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { topicPreviews } from "../lib/topic-preview";
import { Landing } from "../app/landing";
import { base, original, schema, theme, type Algo } from "../lib/model";
import type { Entry } from "../lib/discovery";
import {
  addTopics,
  dailyOrder,
  initialMix,
  mixRule,
  mixSchema,
  orbitTopics,
  spreadPosts,
  starterTopics,
  travelOrder,
} from "../lib/tour";

function post(n: number, source: Entry["source"] = "Reddit"): Entry {
  return {
    id: String(n),
    source,
    author: "Person " + n,
    creator: "a" + n,
    url: "https://example.org/" + n,
    excerpt: "Post about #Ceramics and #Clay",
    community: source === "Reddit" ? "r/Pottery" : "",
  };
}
const feed: Algo = {
  id: "planters",
  collection: false,
  public: true,
  updatedAt: 0,
  mine: false,
  following: false,
  followers: 0,
  curator: null,
  parent: null,
  revision: 1,
  config: { ...base, name: "Planters", topics: ["Patios", "pottery"] },
};
function landing(
  look = original,
  samples = false,
  interests: string[] = [],
  signed = false,
  paused = false,
  entries: Entry[] = [post(1)],
) {
  const doNothing = () => {};
  return renderToStaticMarkup(
    createElement(Landing, {
      theme: look,
      navigate: doNothing,
      localLink: doNothing,
      userKey: "guest",
      signed,
      samples,
      platforms: ["Reddit"],
      feeds: samples ? [] : [feed],
      entries: samples ? [] : entries,
      join: doNothing,
      studio: doNothing,
      create: doNothing,
      library: doNothing,
      prefs: { interests, muted: [], paused },
      readTopics: async () => {},
      build: doNothing,
    }),
  );
}
test("The illustrated guide, interactive scenes, directory and footer lead to public feeds and posts", () => {
  const page = landing();
  let last = -1;
  for (const marker of [
    'id="top"',
    'id="start"',
    'id="topics"',
    'id="folderContent"',
    'id="how"',
    'id="tune"',
    'id="explore"',
    "<footer",
    'class="endMark"',
  ]) {
    const i = page.indexOf(marker);
    assert.ok(i > last, marker);
    last = i;
  }
  assert.match(page, /href="\/\?feed=planters"/);
  assert.match(page, /href="https:\/\/example.org\/1"/);
  assert.equal((page.match(/class="howDrawing"/g) || []).length, 3);
  const guide = page.slice(page.indexOf('id="how"'), page.indexOf('id="tune"'));
  assert.match(page, /href="#how"/);
  assert.match(guide, /href="#start"/);
  assert.match(guide, /href="#tune"/);
  assert.match(page, /href="\/\?view=Explore"/);
  assert.match(page, /class="folderFace"/);
  assert.equal(page.match(/role="tab"/g)?.length, 1);
  assert.equal(page.match(/aria-selected="true"/g)?.length, 1);
  assert.match(page, /aria-label="Topic previews"/);
  assert.match(page, /Follow a topic/);
  assert.match(page, /across the internet/);
  const preview = page.slice(
    page.indexOf('id="folderContent"'),
    page.indexOf('id="how"'),
  );
  assert.match(preview, /href="https:\/\/example.org\/1"/);
  assert.doesNotMatch(preview, /youtube\.com|medium\.com|Amalfi|Swiss Alps/);
  assert.match(page, /Create feed/);
  assert.match(page, /Open feed editor/);
  assert.match(page, /No signup needed/);
  assert.doesNotMatch(page, /X · Reddit|YouTube ·|Cat mascot/);
  assert.equal((page.match(/type="range"/g) || []).length, 3);
});
test("Skate is opt-in. Off hides the character. An empty library never simulates an import", () => {
  assert.match(
    landing(theme.parse({ ...original, character: "Skate" })),
    /folderSkate/,
  );
  const html = landing({ ...original, mascot: false }, true);
  assert.doesNotMatch(
    html,
    /wallSprite|folderFace|riderStage|Surprise me|example.org/,
  );
  assert.match(html, /<small>Example<\/small>/);
  assert.doesNotMatch(html, /in your mix|Build my .* feed/);
});
test("Every fader affects the illustrative mix without changing the reader", () => {
  const order = (values: Partial<typeof initialMix>) =>
    travelOrder({ ...initialMix, ...values }).map((row) => row.i);
  assert.deepEqual(order({}), [0, 1, 2]);
  assert.deepEqual(order({ quality: 100 }), [2, 1, 0]);
  assert.equal(order({ quality: 65, freshness: 100 })[0], 0);
  assert.deepEqual(order({ variety: 100 }), [0, 2, 1]);
  assert.deepEqual(order({}), [0, 1, 2]);
});
test("Custom topics normalize, deduplicate and enforce editor limits", () => {
  assert.deepEqual(addTopics(["Film"], " film, 京都，, FILM, jazz "), {
    topics: ["Film", "京都", "jazz"],
  });
  assert.ok(addTopics([], "x".repeat(51)).error);
  assert.ok(addTopics([], "1,2,3,4,5,6,7,8,9").error);
  assert.ok(!mixSchema.safeParse({ ...initialMix, freshness: -1 }).success);
});
test("Mixer produces a valid editor config with exact weights and user topics", () => {
  const mix = {
    ...initialMix,
    freshness: 100,
    quality: 0,
    variety: 91,
    topics: ["Ceramics", "Gardens"],
  };
  const value = schema.parse(mixRule(mix, ["Reddit"]));
  assert.deepEqual(value.weights, [47, 100, 15, 0, 8]);
  assert.equal(value.diversity, 91);
  assert.equal(value.name, "Ceramics + Gardens");
  assert.deepEqual(value.topics, mix.topics);
  assert.deepEqual(value.sources, ["Reddit"]);
  assert.equal(base.weights[1], 18);
  assert.ok(schema.safeParse(mixRule(initialMix, [])).success);
});
test("Suggestions use public data only, grouped labels and a stable daily rotation", () => {
  const terms = orbitTopics(
    [
      feed,
      {
        ...feed,
        public: false,
        config: { ...feed.config, topics: ["Private"] },
      },
    ],
    [post(1)],
    4,
  );
  assert.deepEqual(terms.map((t) => t.toLowerCase()).sort(), [
    "ceramics",
    "clay",
    "patios",
    "pottery",
  ]);
  assert.deepEqual(orbitTopics([], []), []);
  const days = Array.from({ length: 22 }, (_, i) => i);
  assert.deepEqual(dailyOrder(days, 23, 4), dailyOrder(days, 23, 4));
  assert.notDeepEqual(dailyOrder(days, 23, 4), dailyOrder(days, 24, 4));
  assert.equal(days[0], 0);
  assert.deepEqual(
    dailyOrder(days, 24, 4).sort((a, b) => a - b),
    days,
  );
});
test("A dominant platform cannot take all the first post slots", () => {
  const entries = [post(1), post(2), post(3, "YouTube"), post(4, "X"), post(5)];
  assert.deepEqual(
    spreadPosts(entries).map((p) => p.id),
    ["1", "3", "4", "2", "5"],
  );
  assert.deepEqual(spreadPosts([]), []);
});

test("starter suggestions have real evidence, avoid partial words and prefer distinct posts", () => {
  const entries = [
    { ...post(1), excerpt: "Clay paint" },
    { ...post(2, "X"), excerpt: "Clay glaze" },
    { ...post(3, "YouTube"), excerpt: "Printmaking and sketchbooks" },
  ];
  const choices = starterTopics(
    ["AI", "Clay", "clay", "Paint", "Pottery", "Printmaking", "C++"],
    entries,
  );
  assert.deepEqual(choices.slice(0, 2), ["Clay", "Printmaking"]);
  assert.deepEqual(
    new Set(choices),
    new Set(["Clay", "Paint", "Pottery", "Printmaking"]),
  );
  assert.deepEqual(starterTopics(["AI"], []), []);
  assert.deepEqual(
    starterTopics(["C++"], [{ ...post(1), excerpt: "C++ compiler" }]),
    ["C++"],
  );
});

test("the first guest form starts with a visible, editable topic from the preview", () => {
  for (const [excerpt, label] of [
    ["#Clay and #Ceramics", "Generate feed"],
    ["#Clay", "Generate feed"],
    ["", "Browse feed"],
  ]) {
    const entries = excerpt ? [{ ...post(1), community: "", excerpt }] : [];
    const page = landing(original, false, [], false, false, entries);
    const form = page.slice(
      page.indexOf('id="start"'),
      page.indexOf("</form>"),
    );
    assert.ok(form.includes(label), label);
    const topic = form.match(/value="([^"]*)"/)?.[1];
    if (excerpt) {
      assert.ok(topic && excerpt.includes(topic));
      assert.ok(page.includes("Generate " + topic + " feed"));
    } else assert.equal(topic, "");
    assert.equal(form.includes('aria-describedby="topicHelp"'), !!excerpt);
  }
});

test("topic tabs preview real posts and only a fresh guest can build in one click", () => {
  const entries = ["Football", "Photography", "Skincare"].map((term, i) => ({
    ...post(i),
    excerpt: term + " highlights from our first year",
    community: "",
  }));
  const page = landing(original, false, [], false, false, entries);
  assert.equal(page.match(/role="tab"/g)?.length, 3);
  assert.equal(page.match(/role="tabpanel"/g)?.length, 1);
  assert.match(page, /Generate (Football|Photography|Skincare) feed/);
  assert.doesNotMatch(page, /class="quickPicks"/);
  assert.match(page, /Generate feed/);
  assert.match(page, /aria-describedby="topicHelp"/);
  for (const html of [
    landing(original, false, ["music"]),
    landing(original, false, [], true),
  ]) {
    assert.match(html, /class="openTopic"[^>]*>Use /);
    assert.doesNotMatch(html, /class="openTopic"[^>]*>Generate /);
    assert.match(html, /name="topics"[^>]*value=""/);
    assert.match(html, /Show my feed/);
  }
  for (const html of [
    landing(original, true),
    landing(original, false, [], false, true),
    landing(original, false, [], false, false, []),
  ]) {
    assert.doesNotMatch(html, /class="topicFolder"/);
  }
});
test("previews respect muted, unavailable and repeated posts across tabs", () => {
  const docs = [
    { ...post(1), excerpt: "Pottery and art in the ceramic studio" },
    { ...post(2), excerpt: "Pottery lesson, sponsored by Erica" },
    { ...post(3, "X"), excerpt: "Pottery on film" },
    {
      ...post(4),
      excerpt: "Art and pottery",
      url: "http://example.org/insecure",
    },
  ];
  const groups = topicPreviews(
    docs,
    ["Pottery", "Art", "Nothing"],
    ["Reddit"],
    ["Erica"],
  );
  assert.deepEqual(
    groups.map((g) => [g.topic, g.posts.map((p) => p.id)]),
    [["Pottery", ["1"]]],
  );
});
test("one-tap topics require content beyond URLs, handles and muted posts", () => {
  const entry = {
    ...post(5, "X"),
    excerpt: "@travel https://example.org/coffee ceramic art",
  };
  assert.deepEqual(starterTopics(["travel", "coffee", "art"], [entry]), [
    "art",
  ]);
  assert.deepEqual(starterTopics(["art"], [entry], ["ceramic"]), []);
});

test("a connector alone never becomes a one-tap interest, but can still be typed", () => {
  assert.deepEqual(
    starterTopics(
      ["And", "The", "with", "Go"],
      [{ ...post(3), excerpt: "Go and the compiler with tests" }],
    ),
    ["Go"],
  );
  assert.deepEqual(addTopics([], "And").topics, ["And"]);
});

test("generic words never displace full topics and label matching respects Unicode and punctuation", () => {
  const entries = [
    {
      ...post(7),
      community: "",
      excerpt: "An open source C# book, 今日の本 and C++17. 🎶Guitar.",
    },
  ];
  assert.deepEqual(
    new Set(
      starterTopics(
        [
          "open",
          "open source",
          "C++",
          "C#",
          "今日",
          "今日の本",
          "guitar",
          "video",
        ],
        entries,
      ),
    ),
    new Set(["open source", "C#", "今日の本", "guitar"]),
  );
  assert.deepEqual(addTopics([], "open").topics, ["open"]);
});
test("starters rotate independent subjects even in a tech-heavy directory", () => {
  const rows = Array.from({ length: 75 }, (_, i) => ({
    ...post(i),
    community: "",
    excerpt: "AI Software Programming Open source",
  }));
  for (const label of [
    "Football",
    "Makeup",
    "Books",
    "Photography",
    "Cats",
    "Music",
    "Cooking",
  ]) {
    for (let i = 0; i < 4; i++)
      rows.push({
        ...post(rows.length, i % 2 ? "Reddit" : "YouTube"),
        community: "",
        excerpt: label + " from a new perspective",
      });
  }
  const terms = [
    "AI",
    "Software",
    "Programming",
    "Open source",
    "Makeup",
    "Books",
    "Photography",
    "Cats",
    "Music",
    "Cooking",
    "Football",
    "Yoga",
  ];
  const run = (day: number) => starterTopics(terms, rows, ["Books"], day);
  const first = run(6).slice(0, 6);
  assert.equal(
    first.filter((t) => terms.slice(0, 4).includes(t)).length <= 1,
    true,
  );
  assert.ok(!run(6).includes("Books") && !run(6).includes("Yoga"));
  assert.deepEqual(run(6), run(6));
  assert.notDeepEqual(run(6).slice(0, 6), run(7).slice(0, 6));
});

test("folder links only use verified entry text and supported image hosts", () => {
  const photo = {
    ...post(3),
    excerpt: "Pottery made on a wheel",
    thumbnail: "https://i.redd.it/photo.jpg",
  };
  assert.match(
    landing(original, false, [], false, false, [photo]),
    /src="https:\/\/i.redd.it\/photo.jpg"/,
  );
  const unexpected = { ...photo, thumbnail: "https://example.org/tracker.png" };
  assert.doesNotMatch(
    landing(original, false, [], false, false, [unexpected]),
    /tracker.png/,
  );
  const clip = {
    ...post(6, "YouTube"),
    id: "YouTube:abcdefghijk",
    excerpt: "Pottery throwing lesson",
  };
  const groups = topicPreviews(
    [photo, clip],
    ["Pottery"],
    ["Reddit", "YouTube"],
    [],
  );
  assert.deepEqual(groups[0].posts.map((p) => p.id).sort(), [
    photo.id,
    clip.id,
  ]);
});
