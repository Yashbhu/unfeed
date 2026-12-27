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
      style: {
        setProperty: (k: string, v: string) => props.set(k, v),
        getPropertyValue: (key: string) => props.get(key),
      },
    };
    const meta = { content: "" };
    runInNewContext(paintBeforeHydration, {
      document: { documentElement: root, querySelector: () => meta },
      localStorage: { getItem: () => value },
      addEventListener: () => {},
    });
    return {
      skin: root.dataset.siteSkin,
      butter: root.dataset.butterAccent,
      props,
      meta,
    };
  };
  for (const skin of ["Paper", "Carbon", "Mixtape", "Butter"] as const) {
    const choice = appearance({
      ...original,
      skin,
      tint: "#349dda",
      paperTint: "#4056ab",
      character: "Peek",
    });
    const { skin: seen, butter, props, meta } = boot(choice);
    assert.equal(butter, "false");
    assert.equal(
      boot(appearance({ ...original, skin, accent: "butter" })).butter,
      "true",
    );
    assert.equal(skin, seen);
    assert.equal(props.get("--page-canvas"), meta.content);
    assert.equal(props.get("--site-accent"), choice.split(":")[1]);
    assert.equal(props.get("--site-paper"), choice.split(":")[2]);
    assert.ok(!choice.includes("Peek"));
  }
  const carbon = appearance({ ...original, skin: "Carbon", paper: "white" });
  const legacyCarbon = boot("Carbon:#ffef90:#ffffff:#232222");
  assert.equal(carbon.split(":")[3], "#efeeec");
  assert.equal(legacyCarbon.props.get("--page-canvas"), "#efeeec");
  assert.equal(legacyCarbon.meta.content, "#efeeec");
  assert.equal(legacyCarbon.props.get("--site-paper"), "#ffffff");
  assert.equal(legacyCarbon.skin, "Carbon");
  assert.equal(boot("Butter:url(bad):#ffffff:#ffffff").props.size, 0);
  assert.equal(boot("").skin, "Butter");
});

test("pitch black restores before hydration and follows the device without resetting Studio", () => {
  const values = new Map([
    ["unfeed.palette.v1", appearance({ ...original, skin: "Paper" })],
    ["unfeed.dark.v1", "1"],
  ]);
  const props = new Map<string, string>();
  const root = {
    dataset: {} as Record<string, string>,
    style: {
      setProperty: (key: string, value: string) => props.set(key, value),
      getPropertyValue: (key: string) => props.get(key),
    },
  };
  const meta = { content: "" };
  const events = new Map<string, (event: object) => void>();
  runInNewContext(paintBeforeHydration, {
    document: {
      documentElement: root,
      querySelector: (sel: string) => (sel === ".shell" ? {} : meta),
    },
    localStorage: { getItem: (key: string) => values.get(key) },
    addEventListener: (event: string, cb: (event: object) => void) =>
      events.set(event, cb),
  });
  assert.equal(root.dataset.mode, "pitch");
  assert.equal(root.dataset.siteSkin, "Paper");
  assert.equal(meta.content, "#000000");
  root.style.setProperty("--page-canvas", "#fceafd");
  values.set("unfeed.dark.v1", "0");
  events.get("storage")!({ key: "unfeed.dark.v1" });
  assert.equal(root.dataset.mode, "light");
  assert.equal(meta.content, "#fceafd");
  values.set("unfeed.dark.v1", "1");
  events.get("pageshow")!({ persisted: true });
  assert.equal(meta.content, "#000000");
  values.clear();
  events.get("storage")!({ key: null });
  assert.equal(root.dataset.mode, "light");
  assert.equal(meta.content, "#fceafd");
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
