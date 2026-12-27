import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { original, readerStyle } from "../lib/model";
import { packs, stickerNames, shelf } from "../lib/stickers";
import { Art, Layer, NavbarPins } from "../app/decals";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
test("All sticker packs render unique artwork and older ornaments migrate once", () => {
  assert.deepEqual(
    Object.values(packs).flat().sort(),
    [...stickerNames].sort(),
  );
  assert.equal(
    new Set(
      stickerNames.map((kind) =>
        renderToStaticMarkup(createElement(Art, { kind })),
      ),
    ).size,
    stickerNames.length,
  );
  const old = readerStyle({
    interests: [],
    muted: [],
    theme: { ...original, sticker: "cherry" },
  });
  assert.equal(old.decals?.[0].kind, "Cherries");
  assert.deepEqual(readerStyle({ interests: [], muted: [], theme: old }), old);
});
test(
  "Sticker collection and style are private and persist independently on all reads",
  { skip: !process.env.TEST_DB },
  async () => {
    const send = (b: object, u = "a") => service(u, b) as Promise<any>;
    try {
      await Promise.all(
        ["Ghost", "Headphones"].map((name) =>
          send({ op: "collect", stickers: [name, name] }),
        ),
      );
      await assert.rejects(() => send({ op: "collect", stickers: ["fake"] }));
      const theme = {
        ...original,
        skin: "Mixtape",
        character: "Cat",
        decals: [
          { kind: "Ghost", size: 92, angle: -10, x: 12, y: 55 },
          { kind: "Heart", size: 80, angle: 10, x: 42, y: 23, auto: true },
        ],
      };
      await send({ op: "settings", patch: { theme } });
      for (const view of [
        { home: true },
        { saved: true },
        { featured: true },
        {},
      ]) {
        const { prefs } = await send({ op: "read", ...view });
        assert.deepEqual(readerStyle(prefs), theme);
        assert.deepEqual(shelf(prefs.stickers).slice(-2), [
          "Ghost",
          "Headphones",
        ]);
      }
      await send({
        op: "settings",
        patch: { theme: { ...theme, decals: [] } },
      });
      assert.equal((await send({ op: "read" })).prefs.stickers.length, 2);
      const { prefs } = await send({ op: "read" }, "b");
      assert.ok(!prefs.stickers && !prefs.pins && !prefs.theme);
    } finally {
      await db.end();
    }
  },
);

test("Navbar and page pins render once and preserve their placement", () => {
  const one = { kind: "Heart" as const, x: 77, y: 23, size: 96, angle: 12 };
  const items = [
    { ...one, auto: true },
    { ...one, kind: "Star" as const, auto: false },
    { ...one, kind: "Ghost" as const },
  ];
  const nav = renderToStaticMarkup(createElement(NavbarPins, { items }));
  const free = renderToStaticMarkup(createElement(Layer, { items }));
  assert.equal(nav.match(/<svg/g)?.length, 1);
  assert.match(nav, /data-kind="Heart"/);
  assert.match(nav, /rotate\(12deg\)/);
  assert.equal(free.match(/<svg/g)?.length, 2);
  assert.match(free, /left:77%;top:23%/);
  assert.equal(
    renderToStaticMarkup(createElement(Layer, { items: [items[0]] })),
    "",
  );
  assert.equal(
    renderToStaticMarkup(createElement(NavbarPins, { items: items.slice(1) })),
    "",
  );
});
