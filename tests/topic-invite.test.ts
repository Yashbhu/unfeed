import assert from "node:assert/strict";
import test from "node:test";
import { invitedTopics, topicInvite } from "../lib/topic-invite";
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
