import assert from "node:assert/strict";
import test from "node:test";
import {
  invitedTopics,
  topicInvite,
  inviteExamples,
} from "../lib/topic-invite";
test("recipients can preview shared terms without any account or feed identifier in the URL", () => {
  const topics = ["C++", "R&B", "日本", "a#b"];
  const url = new URL(topicInvite(topics)!, "https://example.org/");
  assert.equal(url.search, "?view=Discover");
  assert.equal(invitedTopics(url.hash), topics.join(", "));
  assert.equal(topicInvite([]), undefined);
});
test("ignore bad or oversized inbound topics", () => {
  for (const hash of [
    "#directory",
    "#topics=%ZZ",
    "#topics=a,b,c,d,e,f,g,h,i",
    "#topics=a%00b",
    "#topics=" + "a".repeat(51),
  ])
    assert.equal(invitedTopics(hash), undefined);
});

test("shared links show the subject in the visible excerpt and diversify sources and topics", () => {
  const item = (
    source: "X" | "YouTube" | "Reddit",
    excerpt: string,
    id: string,
  ) => ({
    source,
    excerpt,
    id,
    community: "Makeup",
    author: "author",
    creator: "creator",
    url: "https://example.org/" + id,
  });
  const posts = [
    item("X", "Everything on my mind today #makeup", "tag"),
    item("X", "A post matching only via community", "other"),
    item("X", "My favorite Makeup video. Use my promo code.", "ad"),
    item("X", "Makeup and spoilers", "muted"),
    item("YouTube", "Makeup tips for today", "makeup"),
    item("YouTube", "More makeup tips", "again"),
    item("Reddit", "Cats at home", "cats"),
    item("X", "My cats", "kitten"),
  ];
  const found = inviteExamples(
    posts,
    ["Makeup", "Cats"],
    ["X", "Reddit", "YouTube"],
    ["spoilers"],
  );
  assert.deepEqual(
    found.map((p) => p.id),
    ["cats", "makeup", "kitten"],
  );
  assert.equal(
    inviteExamples(posts, ["Makeup"], ["X", "Reddit"], ["spoilers"]).length,
    0,
  );
  assert.equal(
    inviteExamples([item("X", "The best C tools", "C")], ["C++"], ["X"], [])
      .length,
    0,
  );
});
