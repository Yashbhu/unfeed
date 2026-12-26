import test from "node:test";
import assert from "node:assert/strict";
import { ReaderSession, viewKey, reflect } from "../lib/reader-session";
test("Screens share only identical reads and keep filter, order, scope and account isolated", () => {
  let time = 0;
  const a = new ReaderSession<string>(() => time);
  const b = new ReaderSession<string>();
  const home = viewKey("Home");
  a.set(home, "home");
  assert.equal(b.get(home), undefined);
  assert.equal(a.get(viewKey("Studio")), "home");
  for (const key of [
    viewKey("Home", "", "latest"),
    viewKey("Home", "", "personal", "X"),
    viewKey("Liked"),
    viewKey("Saved"),
    viewKey("Feed", "a"),
  ])
    assert.equal(a.get(key), undefined);
  assert.notEqual(viewKey("Feed", "a"), viewKey("Feed", "b"));
  assert.equal(viewKey("Discover"), viewKey("Explore"));
  time += 30000;
  assert.equal(a.get(home), undefined);
  for (let i = 0; i < 9; i++) a.set(String(i), String(i));
  assert.equal(a.get("0"), undefined);
  assert.equal(a.get("8"), "8");
  a.clear();
  assert.equal(a.get("8"), undefined);
});
test("Immediate feedback is reversible and opposing reactions stay exclusive", () => {
  const history = { liked: ["a"], saved: ["b"], less: [] as string[] };
  const change = {
    op: "react",
    id: "a",
    scope: "home",
    kind: "less",
    on: true,
  } as const;
  assert.deepEqual(reflect(history, change), {
    liked: [],
    saved: ["b"],
    less: ["a"],
  });
  const added = reflect(history, { ...change, kind: "saved" });
  assert.deepEqual(added.saved, ["b", "a"]);
  assert.deepEqual(
    reflect(added, { ...change, kind: "saved", on: false }),
    history,
  );
  assert.deepEqual(history.liked, ["a"]);
});
