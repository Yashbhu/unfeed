import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { service } from "../lib/service";
import { base } from "../lib/model";
test(
  "private, publish, follow, fork, preview and reactions",
  { skip: !process.env.TEST_DB },
  async () => {
    const a = (b: object) => service("test-a", b) as Promise<any>,
      b = (x: object) => service("test-b", x) as Promise<any>;
    try {
      const save = {
        op: "save",
        config: { ...base, name: "Reading list" },
        publish: false,
      };
      const { id } = await a(save);
      const read = { op: "read", id };
      assert.equal((await b(read)).items.length, 0);
      await assert.rejects(() => b({ ...save, id, revision: 1 }));
      await a({ ...save, id, revision: 1, publish: true });
      await b({ op: "follow", id, on: true });
      const result = await b(read);
      assert.ok(result.algos[0].following);
      const fork = await b({ ...save, parent: id });
      assert.equal((await b({ ...read, id: fork.id })).algos[0].parent, id);
      await b({
        op: "react",
        kind: "saved",
        id: result.items[0].post.id,
        on: true,
      });
      assert.equal((await b({ ...read, saved: true })).items.length, 1);
      assert.ok(
        (
          await b({
            ...read,
            preview: {
              ...base,
              name: "Narrow",
              topics: ["missing specific phrase"],
            },
          })
        ).items.length < result.items.length,
      );
      const preview = { ...base, name: "New feed", sources: ["Reddit"] };
      const draft = await b({ op: "read", channel: "X", preview });
      assert.ok(draft.items.length > 0);
      assert.ok(
        draft.items.every(
          (item: { post: { source: string } }) => item.post.source === "Reddit",
        ),
      );
      assert.deepEqual(
        (await b({ op: "read", directory: true, ideasOnly: true })).ideas,
        [],
      );
      assert.equal((await a(read)).versions[0].revision, 1);
      await assert.rejects(() => b({ op: "delete", id }));
      await a({ ...save, id, revision: 2 });
      assert.equal((await b(read)).items.length, 0);
      await a({ op: "delete", id });
      assert.equal((await a(read)).items.length, 0);
      assert.equal((await b({ ...read, id: fork.id })).algos[0].parent, null);
    } finally {
      await db.query(
        "delete from reactions where person='test-b';delete from follows where person='test-b';delete from algorithms where owner in ('test-b','test-a')",
      );
      await db.end();
    }
  },
);
