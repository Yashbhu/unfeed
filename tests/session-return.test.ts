import test from "node:test";
import assert from "node:assert/strict";
import { watchViewer } from "../app/session";
import { setImmediate as tick } from "node:timers/promises";
test("tab return coalesces focus, keeps private content covered during outages and retries automatically", async (t) => {
  const manual = new EventTarget();
  const dialog = Object.assign(new EventTarget(), {
    open: false,
    querySelector: () => manual,
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
  });
  const doc = Object.assign(new EventTarget(), {
    hidden: false,
    documentElement: { dataset: {} as Record<string, string> },
    querySelector: () => dialog,
    querySelectorAll: () => [dialog],
  });
  const win = new EventTarget();
  const previous = global.fetch;
  let changed = 0,
    requests = 0;
  Object.assign(globalThis, {
    window: win,
    document: doc,
    location: {
      replace() {
        changed++;
      },
    },
  });
  global.fetch = async () => {
    requests++;
    if (requests === 1 || requests === 3) throw Error("offline");
    return Response.json({ viewer: requests > 4 ? "other" : "same" });
  };
  const stop = watchViewer("same");
  const flip = (hidden: boolean) => {
    doc.hidden = hidden;
    doc.dispatchEvent(new Event("visibilitychange"));
  };
  try {
    flip(true);
    assert.ok(dialog.open);
    assert.equal(requests, 0);
    flip(false);
    win.dispatchEvent(new Event("focus"));
    await tick();
    assert.equal(requests, 1);
    assert.equal(doc.documentElement.dataset.checking, "offline");
    await new Promise((r) => setTimeout(r, 1150));
    assert.equal(requests, 2);
    assert.ok(!dialog.open);
    assert.equal(doc.documentElement.dataset.checking, undefined);
    flip(true);
    flip(false);
    await tick();
    assert.equal(doc.documentElement.dataset.checking, "offline");
    manual.dispatchEvent(new Event("click"));
    await tick();
    assert.ok(!dialog.open);
    win.dispatchEvent(
      Object.assign(new Event("pageshow"), { persisted: true }),
    );
    await tick();
    assert.equal(changed, 1);
    assert.equal(doc.documentElement.dataset.checking, "session");
  } finally {
    stop();
    global.fetch = previous;
    for (const key of ["window", "document", "location"])
      Reflect.deleteProperty(globalThis, key);
  }
});
