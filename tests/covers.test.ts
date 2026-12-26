import test from "node:test";
import { sessionCookie } from "../lib/session-cookie";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { GET, POST } from "../app/api/covers/route";
import { account, identity } from "../lib/account";
import { service } from "../lib/service";
import { db } from "../lib/db";
import { base } from "../lib/model";
import { storeCover } from "../lib/covers";
import sharp from "sharp";

test(
  "Cover upload, private access, revision-safe rename, adoption and independent remix",
  { skip: !process.env.TEST_DB },
  async () => {
    try {
      const token = randomBytes(32).toString("hex"),
        person = await identity(token);
      const img = readFileSync("public/peeking-mascot.png");
      const url = "http://localhost/api/covers";
      const upload = (origin: string) =>
        POST(
          new NextRequest(url, {
            method: "POST",
            body: new Uint8Array(img),
            headers: {
              host: "localhost",
              origin,
              "content-type": "image/png",
              "content-length": String(img.length),
              cookie: sessionCookie + "=" + token,
            },
          }),
        );
      assert.equal((await upload("http://elsewhere.example")).status, 403);
      await assert.rejects(() => storeCover(person, Buffer.from("<svg/>")));
      const res = await upload("http://localhost");
      assert.equal(res.status, 201);
      const { id: cover } = await res.json();
      const get = (t = "") =>
        GET(
          new NextRequest(url + "?id=" + cover, {
            headers: t ? { cookie: sessionCookie + "=" + t } : {},
          }),
        );
      const privateImage = await get(token);
      assert.equal(privateImage.status, 200);
      const meta = await sharp(
        Buffer.from(await privateImage.arrayBuffer()),
      ).metadata();
      assert.deepEqual(
        [meta.format, meta.width, meta.height],
        ["webp", 960, 540],
      );
      assert.equal((await get()).status, 404);
      const config = {
        ...{ ...base, name: "Reading list" },
        name: "Camera roll",
        cover,
      };
      const save = { op: "save", config, publish: false };
      const { id } = (await service(person, save)) as { id: string };
      await assert.rejects(
        () => service("stranger", { ...save, publish: true }),
        /CoverUnavailable/,
      );
      const signed = await account(token, {
        op: "register",
        handle: "tester_image",
        password: randomBytes(15).toString("hex"),
        adopt: true,
      });
      assert.equal((await get(token)).status, 404);
      assert.equal((await get(signed)).status, 200);
      const owner = await identity(signed);
      await service(owner, {
        ...save,
        id,
        config: { ...config, name: "Renamed" },
        revision: 1,
        publish: true,
      });
      assert.equal((await get()).status, 200);
      await assert.rejects(
        () => service(owner, { ...save, id, revision: 1 }),
        /Conflict/,
      );
      const shared = (await service("stranger", { op: "read", id })) as any;
      assert.equal(shared.algos[0].config.name, "Renamed");
      const remix = (await service("stranger", { ...save, parent: id })) as {
        id: string;
      };
      await service(owner, { ...save, id, revision: 2 });
      assert.equal((await get()).status, 404);
      await service("stranger", {
        ...save,
        id: remix.id,
        revision: 1,
        publish: true,
      });
      assert.equal((await get()).status, 200);
    } finally {
      await db.end();
    }
  },
);
