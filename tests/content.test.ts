import test from "node:test";
import assert from "node:assert/strict";
import samples from "./samples.json";
import { normalize } from "../lib/content";
for (const s of Object.keys(samples) as (keyof typeof samples)[])
  test(s + " provider samples and provenance", () => {
    for (const r of samples[s])
      assert.ok(normalize(s, r).id.startsWith(s + ":"));
    assert.throws(() =>
      normalize(s, {
        ...samples[s][0],
        tweetUrl: "https://x.com.attacker.org",
        redditUrl: "https://reddit.com.invalid",
        postUrl: "https://instagram.com.invalid",
        videoUrl: "https://youtube.com.invalid",
      }),
    );
  });
