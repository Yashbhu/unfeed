import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { base } from "../lib/model";
import { saveProfile, loadPhoto, StaleProfile } from "../lib/profile-store";
import { profileInput } from "../lib/profile";
import { allowRequest, cleanCounters } from "../lib/limits";
import {
  changedViewer,
  cookieOptions,
  trustedOrigin,
  viewerTag,
} from "../lib/request-policy";
import { storeCover, loadCover } from "../lib/covers";

const edit = {
  revision: null,
  details: { name: "Mx Orbit", bio: "Old films", tint: "Rose", sticker: null },
  listed: false,
  hideSuggestions: false,
  photo: "remove",
  publicTopics: ["Cinema"],
};
test("Profile input separates display identity from login and private settings", () => {
  assert.equal(profileInput.parse(edit).details.name, "Mx Orbit");
  assert.equal(
    profileInput.parse({ ...edit, handle: "Different" }).handle,
    "different",
  );
  for (const item of [
    { handle: "bad handle" },
    { details: { ...edit.details, handle: "different" } },
    { details: { ...edit.details, name: "x".repeat(41) } },
    { details: { ...edit.details, bio: "x".repeat(161) } },
    { publicTopics: Array(13).fill("film") },
    { photo: "" },
  ])
    assert.equal(profileInput.safeParse({ ...edit, ...item }).success, false);
});
test("Trusted origins and cookie lifetimes agree across local and managed sign-in", () => {
  const site = "https://reader.example";
  assert.equal(trustedOrigin("reader.example", site), site);
  assert.equal(trustedOrigin("reader.example:8080", site), undefined);
  assert.equal(
    trustedOrigin("reader.example", "http://reader.example"),
    undefined,
  );
  assert.equal(trustedOrigin("localhost:3140", ""), "http://localhost:3140");
  assert.equal(cookieOptions(site, true).maxAge, 30 * 86400);
  assert.equal(cookieOptions(site, true).secure, true);
  assert.equal(cookieOptions("http://localhost", false).secure, false);
  const tab = new Request(site, {
    headers: { "X-Unfeed-Viewer": viewerTag("one") },
  });
  assert.equal(changedViewer(tab, "one"), false);
  assert.equal(changedViewer(tab, "two"), true);
});
test(
  "Cards, photos, links, moderation, and read budgets stay scoped to the viewer",
  { skip: !process.env.TEST_DB },
  async () => {
    const a = randomUUID(),
      b = randomUUID();
    const [first, second] = [a, b].map((id) => "user" + id.slice(0, 7));
    const read = async (person: string) =>
      (await service(person, { op: "read", directory: true })) as any;
    try {
      await db.query(
        "insert into accounts(id,handle,salt,verifier) values($1,$2,'',''),($3,$4,'','')",
        [a, first, b, second],
      );
      const image = await sharp({
        create: { width: 100, height: 100, channels: 3, background: "yellow" },
      })
        .png()
        .toBuffer();
      await service(a, {
        op: "settings",
        patch: { interests: ["Personal"], paused: true },
      });
      const { card, prefs } = await saveProfile(a, {
        ...edit,
        photo: image.toString("base64"),
      });
      assert.deepEqual(prefs.interests, ["Personal"]);
      assert.equal(prefs.paused, true);
      assert.ok(card.photo);
      assert.equal((await read(a)).handle, first);
      assert.equal((await read(a)).card.name, "Mx Orbit");
      assert.equal((await read(b)).people.length, 0);
      assert.equal(await loadPhoto(card.photo, b), undefined);
      assert.equal(
        (await sharp(await loadPhoto(card.photo, a)).metadata()).width,
        384,
      );
      await assert.rejects(saveProfile(a, edit), StaleProfile);
      const listing = await saveProfile(a, {
        ...edit,
        revision: card.revision,
        photo: "keep",
        listed: true,
      });
      const row = (await read(b)).people.find((r: any) => r.handle === first);
      assert.equal(row.card.name, "Mx Orbit");
      assert.equal(row.card.photo, card.photo);
      assert.equal(row.card.revision, undefined);
      assert.ok(await loadPhoto(card.photo, b));
      await service(b, { op: "settings", patch: { interests: ["Cinema"] } });
      const friends = (await service(b, { op: "friends" })) as any;
      assert.equal(friends.people[0].card.name, "Mx Orbit");
      const cover = await storeCover(a, image);
      const save = {
        op: "save",
        publish: true,
        config: { ...base, name: "Collection" },
      };
      const { id } = (await service(a, {
        ...save,
        config: { ...save.config, cover },
      })) as any;
      const fork = (await service(b, { ...save, parent: id })) as any;
      const parent = async () =>
        (await read(b)).algos.find((feed: any) => feed.id === fork.id).parent;
      assert.equal(await parent(), id);
      const hidden = async () => {
        assert.equal(
          (await read(b)).algos.some((r: any) => r.id === id),
          false,
        );
        assert.equal(await parent(), null);
        assert.equal(await loadCover(cover, b), undefined);
        await service(b, { op: "follow", id, on: true });
        assert.equal(
          (
            await db.query(
              "select from follows where person=$1 and algorithm=$2",
              [b, id],
            )
          ).rowCount,
          0,
        );
        await assert.rejects(service(b, { ...save, parent: id }), /Conflict/);
      };
      await service(a, { op: "connect", mode: "block", handle: second });
      await hidden();
      assert.equal(await loadPhoto(card.photo, b), undefined);
      await service(a, { op: "connect", mode: "off", handle: second });
      assert.equal(await parent(), id);
      await db.query("insert into removed(target) values($1)", [id]);
      await hidden();
      await saveProfile(a, { ...edit, revision: listing.card.revision });
      assert.equal(await loadPhoto(card.photo, a), undefined);
      const requests = await Promise.all(
        Array.from({ length: 42 }, () => allowRequest(a, "preview")),
      );
      assert.equal(requests.filter(Boolean).length, 40);
      assert.ok(await allowRequest(b, "preview"));
      assert.ok(await allowRequest(a, "read"));
      await db.query(
        "update write_window set started=now()-interval '2 days' where person=$1",
        ["preview:" + a],
      );
      await cleanCounters();
      assert.ok(await allowRequest(a, "preview"));
    } finally {
      await db.end();
    }
  },
);
