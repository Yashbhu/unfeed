import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { service } from "../lib/service";

test(
  "A late import, older edit, removal and rollback change coverage only on commit",
  { skip: !process.env.TEST_DB },
  async () => {
    try {
      const person = randomUUID();
      const read = (ifVersion?: string) =>
        service(person, { op: "read", home: true, ifVersion }) as Promise<{
          unchanged?: boolean;
          syncVersion: string;
          coverage: { total: number }[];
        }>;
      const before = await read();
      assert.ok(before.syncVersion);
      const [, post] = (
        await db.query(
          "select id from posts order by published desc, id limit 2",
        )
      ).rows;
      const c = await db.connect();
      try {
        await c.query("begin");
        await c.query("update posts set fetched=now() where id=$1", [post.id]);
        assert.ok((await read(before.syncVersion)).unchanged);
      } finally {
        await c.query("rollback");
        c.release();
      }
      assert.ok((await read(before.syncVersion)).unchanged);
      await db.query("update posts set fetched=now() where id=$1", [post.id]);
      const edited = await read(before.syncVersion);
      assert.notEqual(edited.syncVersion, before.syncVersion);
      const late = randomUUID();
      await db.query(
        `insert into posts(id,source,published,data) select $1,source,'1990-01-01',jsonb_set(data,'{id}',to_jsonb($1::text)) from posts where id=$2`,
        [late, post.id],
      );
      const next = await read(edited.syncVersion);
      const count = (state: typeof next) =>
        state.coverage.reduce((s, row) => s + row.total, 0);
      assert.equal(count(next), count(before) + 1);
      await db.query("insert into removed(target) values($1)", [late]);
      const hidden = await read(next.syncVersion);
      assert.equal(count(hidden), count(before));
      assert.ok((await read(hidden.syncVersion)).unchanged);
    } finally {
      await db.end();
    }
  },
);
