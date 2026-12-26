// Opt-in integration test against an isolated snapshot. Never use main profiles.
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { indexMissing } from "../lib/embed-posts";
import { branches } from "../lib/personal";
import { randomUUID } from "node:crypto";
import { original, readerStyle } from "../lib/model";
import { account, identity } from "../lib/account";
import type { State } from "../app/home";
import { randomBytes } from "node:crypto";
async function check() {
  const schema = (await db.query("select current_schema() as name")).rows[0]
    ?.name;
  assert.match(schema || "", /^unfeed_graph_[a-f0-9]{32}$/);
  const n = await indexMissing();
  assert.equal(n, 0, "Indexing a second time should be a no-op");
  const anon = randomBytes(32).toString("hex");
  const a = await identity(anon);
  const b = randomUUID();
  const read = async (id = a, options = {}) =>
    (await service(id, { op: "read", home: true, ...options })) as State;
  await service(a, { op: "collect", stickers: ["Cat nap", "Headphones"] });
  await service(a, {
    op: "settings",
    patch: {
      theme: {
        ...original,
        skin: "Mixtape",
        character: "Cat",
        decals: [
          { kind: "Headphones", x: 0, y: 60, angle: -8, auto: true, size: 96 },
        ],
      },
    },
  });
  const handle = "t_" + a.slice(0, 13),
    password = randomBytes(28).toString("hex");
  const token = await account(anon, {
    op: "register",
    handle,
    password,
    adopt: true,
  });
  const u = await identity(token);
  await service(u, {
    op: "settings",
    // Exercise the retained graph, including neighbors outside the Home window.
    patch: { homeHours: 0, interests: ["free software contributions"] },
  });
  const feed = await read(u);
  assert(feed.semantic && feed.items.length);
  assert(
    branches(feed.items, feed.prefs.interests, true).find(
      (x) => x.label === "free software contributions",
    )?.posts.length,
  );
  const style = readerStyle(feed.prefs);
  assert.equal(style.character, "Cat");
  assert.equal(style.decals?.[0].auto, true);
  assert.deepEqual(feed.prefs.stickers, ["Cat nap", "Headphones"]);
  const other = await read(b);
  assert(!other.prefs.theme && !other.prefs.stickers);
  assert(!other.items.some((item) => item.taste));
  const pair = await db.query(
    "select l.post as seed, r.post as match, p.source as channel from post_semantics l join post_semantics r on l.post<>r.post join posts p on p.id=r.post order by l.embedding operator(public.<=>) r.embedding,l.post,r.post limit 1",
  );
  const { seed, match, channel } = pair.rows[0];
  await service(u, { op: "settings", patch: { interests: [] } });
  await service(u, {
    op: "react",
    id: seed,
    kind: "liked",
    on: true,
    scope: "home",
  });
  const liked = await read(u, { channel });
  assert(
    liked.items.some(
      (r) =>
        r.post.id === match &&
        r.taste?.kind === "liked" &&
        r.taste.strength > 0,
    ),
  );
  assert(!(await read(b)).items.some((r) => r.taste));
  await service(u, {
    op: "react",
    id: seed,
    kind: "less",
    on: true,
    scope: "home",
  });
  assert(
    (await read(u, { channel })).items.some(
      (r) => r.post.id === match && r.taste && r.taste.strength < 0,
    ),
  );
  await service(u, { op: "settings", patch: { paused: true } });
  assert(!(await read(u)).items.some((r) => r.taste || r.evidence?.length));
  const guest = await account(token, { op: "logout" });
  const signed = await account(guest, { op: "login", handle, password });
  assert.deepEqual(
    readerStyle((await read(await identity(signed))).prefs),
    style,
  );
  assert(!(await read(await identity(guest))).prefs.stickers);
  console.log(
    "Pass: local embeddings, private graph, signed feedback, pause, guest adoption, logout and sign-in",
  );
}
check().finally(() => db.end());
