import { strict as assert } from "node:assert";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { appearance, paintBeforeHydration } from "../lib/appearance";
import { original } from "../lib/model";
import { lowSignal } from "../lib/post-quality";
import { discover } from "../lib/discovery";

test("public pages restore only the applied palette, including custom colors", () => {
  const boot = (value: string) => {
    const props = new Map<string, string>();
    const root = {
      dataset: {} as Record<string, string>,
      style: { setProperty: (k: string, v: string) => props.set(k, v) },
    };
    const meta = { content: "" };
    runInNewContext(paintBeforeHydration, {
      document: { documentElement: root, querySelector: () => meta },
      localStorage: { getItem: () => value },
      addEventListener: () => {},
    });
    return { skin: root.dataset.siteSkin, props, meta };
  };
  for (const skin of ["Paper", "Carbon", "Mixtape", "Butter"] as const) {
    const choice = appearance({
      ...original,
      skin,
      tint: "#349dda",
      paperTint: "#4056ab",
      character: "Peek",
    });
    const { skin: seen, props, meta } = boot(choice);
    assert.equal(skin, seen);
    assert.equal(props.get("--page-canvas"), meta.content);
    assert.equal(props.get("--site-accent"), choice.split(":")[1]);
    assert.equal(props.get("--site-paper"), choice.split(":")[2]);
    assert.ok(!choice.includes("Peek"));
  }
  assert.equal(boot("Butter:url(bad):#ffffff:#ffffff").props.size, 0);
  assert.equal(boot("").skin, "Butter");
});

test("recommendations omit engagement bait and link or tag dumps without rejecting normal posts", () => {
  const rejected = [
    "follow for follow!",
    "Claim your prize https://example.com",
    "updates https://ex.org https://ex.org https://ex.org",
    "photos #a #b #c #d #e #f #g",
  ];
  const kept = [
    "Warning about a claim your prize scam https://example.com",
    "A new telescope https://example.com",
    "An introduction to engineering",
    "How we mapped the migrating whales around Singapore #a #b #c #d #e #f #g",
  ];
  for (const t of rejected) assert.equal(lowSignal("X", t), true, t);
  for (const t of kept) assert.equal(lowSignal("X", t), false, t);
  const catalog = [...kept, ...rejected].map((excerpt, i) => ({
    id: String(i),
    source: "X" as const,
    author: "a",
    creator: "a",
    url: "https://example.com",
    community: "",
    excerpt,
  }));
  assert.deepEqual(
    discover([], catalog, "").Posts.map((p) => p.excerpt),
    kept,
  );
});
