import { rank } from "../lib/rank";
import { normalize } from "../lib/content";
import { base } from "../lib/model";
import samples from "./samples.json";
import assert from "node:assert/strict";
import test from "node:test";
const posts = samples.Reddit.map((r) => normalize("Reddit", r)),
  p = { interests: [], muted: [] },
  h = { liked: [], hidden: [], saved: [], authors: [], words: [] };
test("deduplicates, filters, deterministic, signal accounting", () => {
  const c = {
    ...base,
    topics: ["Waymo", "technology"],
    weights: [100, 0, 0, 0, 0] as typeof base.weights,
  };
  const a = rank([...posts, { ...posts[0], id: "other" }], c, p, h, 0);
  assert.equal(a.length, 10);
  assert.equal(a[0].score, 100);
  assert.deepEqual(
    a,
    rank([...posts, { ...posts[0], id: "other" }].reverse(), c, p, h, 0),
  );
  assert.equal(
    rank(posts, { ...c, strict: true }, { ...p, muted: ["technology"] }, h, 0)
      .length,
    0,
  );
  assert.ok(a[1].penalty > 0);
});
test("affinity and learned interests", () => {
  const a = rank(
    posts,
    { ...base, weights: [0, 0, 100, 0, 0] },
    p,
    { ...h, authors: [posts[3].creator] },
    0,
  );
  assert.equal(a[0].post.creator, posts[3].creator);
});
test("prominent topic beats a late mention, irrelevant viral items fail the floor", () => {
  const make = (id: string, body: string) => ({
    ...posts[0],
    id,
    title: "",
    body,
    community: "",
    likes: 100000,
  });
  const a = rank(
    [
      make("a", "Unrelated celebrity news"),
      make("b", "other ".repeat(50) + "code"),
      make("c", "code review"),
    ],
    { ...base, topics: ["code"] },
    p,
    h,
    0,
  );
  assert.deepEqual(
    a.map((r) => r.post.id),
    ["c", "b"],
  );
  assert.equal(a[0].parts[4], 4);
  assert.equal(
    rank(posts, { ...base, windowHours: 24 }, p, h, Date.parse("2030-01-01"))
      .length,
    0,
  );
  assert.equal(
    rank(posts, { ...base, required: ["missing phrase"] }, p, h, 0).length,
    0,
  );
});
test("explicit promotional language lowers the quality component only", () => {
  const post = {
    ...posts[0],
    title: "Building a tiny game",
    body: "A dev diary",
  };
  const ad = { ...post, body: "Join the free live show" };
  const before = rank([post], base, p, h, 0)[0],
    after = rank([ad], base, p, h, 0)[0];
  assert.ok(after.promo && after.parts[3] < before.parts[3]);
  assert.deepEqual(after.parts.slice(0, 3), before.parts.slice(0, 3));
});
import { likedTopics } from "../lib/rank";
test("a single like discovers the same topic across platforms", () => {
  const liked = {
    ...posts[0],
    title: "An indie game",
    body: "",
    community: "",
  };
  const candidates = [
    liked,
    { ...liked, id: "X:2", source: "X" as const, title: "Indie game news" },
    {
      ...liked,
      id: "YouTube:3",
      source: "YouTube" as const,
      title: "Indie games to watch",
    },
    { ...liked, id: "X:4", title: "Unrelated sports" },
  ];
  const result = rank(
    candidates,
    { ...base, topics: likedTopics([liked]), strict: true },
    p,
    h,
    0,
  );
  assert.deepEqual(result.map((x) => x.post.source).sort(), [
    "Reddit",
    "X",
    "YouTube",
  ]);
});
test("Unfiltered feeds prefer standalone posts over X replies, even without explicit interests", () => {
  const fresh = {
    ...posts[0],
    id: "a",
    source: "X" as const,
    author: "artist",
    title: "",
    body: "@designer Sure, that's a good idea.",
  };
  const other = {
    ...fresh,
    id: "b",
    body: "How we built a tiny print studio.",
  };
  const ranked = rank([fresh, other], base, p, h, 0);
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].post.id, other.id);
  assert.ok(ranked[0].parts[0] > ranked[1].parts[0]);
  assert.equal(rank([fresh], base, p, h, 0, "latest")[0].parts[0], 0);
});

test("a duplicate stays excluded after its original leaves the diversity window", () => {
  const corpus = Array.from({ length: 9 }, (_, i) => ({
    ...posts[0],
    id: String(i),
    title: "",
    body: "topic" + i + " project" + i + " feature" + i + " reason" + i,
    creator: "person" + i,
    date: new Date(Date.UTC(2025, 1, 18 - i)).toISOString(),
  }));
  const duplicate = { ...corpus[0], id: "late", date: "2024-01-01T00:00:00Z" };
  const result = rank(
    [...corpus, duplicate],
    base,
    p,
    h,
    Date.UTC(2025, 1, 20),
    "latest",
  );
  assert.deepEqual(
    result.map((x) => x.post.id),
    corpus.map((x) => x.id),
  );
});

test("a category alone ranks below a clear topic in the headline or body", () => {
  const make = (id: string, title: string, body: string) => ({
    ...posts[0],
    id,
    title,
    body,
    community: "",
  });
  const rows = rank(
    [
      make(
        "category",
        "What happens to vitamin C when cooking?",
        "#nutrition #skincare",
      ),
      make("direct", "Skincare routines in winter", "Gentle moisturizers"),
      make("caption", "Travel tips", "Skincare while travelling #holidays"),
    ],
    { ...base, topics: ["skincare"], diversity: 0, weights: [100, 0, 0, 0, 0] },
    p,
    h,
    0,
  );
  assert.equal(rows.length, 3);
  assert.equal(rows[2].post.id, "category");
  assert.equal(rows[2].tagOnly, true);
  assert.equal(rows[2].prominent, false);
  assert.ok(
    rows.slice(0, 2).every((r) => !r.tagOnly && r.parts[0] > rows[2].parts[0]),
  );
});
test("joined topic names can retrieve spaced titles without expanding strict feeds", () => {
  const post = {
    ...posts[0],
    community: "",
    title: "A short guide to Claude Code",
    body: "",
  };
  const rule = { ...base, topics: ["ClaudeCode"] };
  assert.equal(rank([post], rule, p, h, 0).length, 1);
  assert.equal(rank([post], { ...rule, strict: true }, p, h, 0).length, 0);
  assert.equal(
    rank([post], { ...rule, exclude: ["guide"] }, p, h, 0).length,
    0,
  );
});
