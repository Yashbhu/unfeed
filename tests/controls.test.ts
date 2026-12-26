import test from "node:test";
import assert from "node:assert/strict";
import { service } from "../lib/service";
import { db } from "../lib/db";
import { original, type Theme } from "../lib/model";
import { layoutOverride, reader } from "../app/memory";
import { freePin } from "../app/decals";
import { discoverTopics } from "../lib/topics";

const heart = { kind: "Heart" as const, x: 98, y: 8, size: 96, angle: -8 };
test("up to ten default pins spread out and a moved sticker reserves its spot", () => {
  const pins: NonNullable<Theme["decals"]> = [heart];
  for (let i = 1; i < 10; i++) {
    const p = freePin(pins);
    assert.ok(
      pins.every((other) => Math.hypot(other.x - p.x, other.y - p.y) > 18),
    );
    pins.push({ ...heart, ...p });
  }
});
test("Discover finds new domains across sources and filters repeated posts by one author", () => {
  const seed = {
    id: "01",
    title: "Sourdough",
    body: "",
    community: "",
    source: "Instagram" as const,
    creator: "maker",
  };
  const same = { ...seed, id: "02" };
  assert.deepEqual(discoverTopics([seed, same]), []);
  assert.deepEqual(
    discoverTopics([seed, { ...same, source: "YouTube", creator: "baker" }]),
    [{ label: "Sourdough", total: 2, platforms: ["Instagram", "YouTube"] }],
  );
});
test(
  "concurrent Light and Studio saves keep pins across views, curate mode and layout revisions",
  { skip: !process.env.TEST_DB },
  async () => {
    const send = (body: object) => service("style-check", body) as Promise<any>;
    const t = { ...original, skin: "Mixtape", decals: [heart] };
    try {
      const [{ updated: a }] = await Promise.all([
        send({ op: "settings", patch: { theme: t } }),
        send({ op: "settings", patch: { influence: "light" } }),
      ]);
      for (const view of [
        { home: true },
        { saved: true },
        { featured: true },
        {},
      ]) {
        const { prefs } = await send({ op: "read", ...view });
        assert.equal(prefs.influence, "light");
        assert.equal(prefs.theme.skin, "Mixtape");
        assert.deepEqual(prefs.pins, [heart]);
        assert.equal(prefs.styleRevision, a.styleRevision);
      }
      const view = reader.parse({ grid: true, styleRevision: a.styleRevision });
      assert.equal(layoutOverride(view, a), true);
      const { updated: curator } = await send({
        op: "settings",
        patch: { theme: null },
      });
      assert.equal(curator.theme, undefined);
      assert.equal(curator.influence, "light");
      assert.deepEqual(curator.pins, [heart]);
      assert.equal(layoutOverride(view, curator), undefined);
      const { updated: empty } = await send({
        op: "settings",
        patch: { theme: { ...original, decals: [] } },
      });
      assert.deepEqual(empty.pins, []);
      await assert.rejects(
        send({
          op: "settings",
          patch: { theme: { ...original, decals: [{ ...heart, x: 130 }] } },
        }),
      );
    } finally {
      await db.end();
    }
  },
);
