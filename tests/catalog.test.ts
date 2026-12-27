import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SourcePicker } from "../app/source-picker";
import { db } from "../lib/db";
import { normalize } from "../lib/content";
import {
  type PaidSource as Source,
  paidSources as sources,
} from "../lib/platforms";
import { platforms } from "../lib/platforms";
import {
  batches,
  checkContract,
  parameters,
  refresh,
  workerSources,
  cost,
} from "../lib/worker";
import { service } from "../lib/service";
import contracts from "./contracts.json";
import samples from "./samples.json";

const date = "2024-01-02T15:30:00Z";
const article = {
  url: "https://studio.substack.com/p/field-notes?utm_source=test",
  title: "Field notes",
  domain: "studio.substack.com",
  publishedDate: "2024-01-02",
};
const essay = {
  postId: "123aeb",
  title: "Street art",
  authorName: "Editor",
  authorHandle: "editor",
  postUrl: "https://medium.com/@editor/caf%C3%A9-123aeb",
  memberOnly: false,
  postedDate: date,
};
const schema = (s: Source) =>
  contracts[platforms[s].endpoint as keyof typeof contracts];

test("bounded catalog rotation, parameter and price drift, public Substack links only", () => {
  const plans = batches(workerSources("all"), 3);
  assert.deepEqual(new Set(plans.flatMap((p) => p.sources)), new Set(sources));
  assert.ok(plans.every((p) => p.sources.length <= 6));
  assert.equal(plans[0].micros, 39200);
  assert.equal(
    plans.reduce((t, p) => t + p.micros, 0),
    425200,
  );
  assert.equal(
    batches(["Instagram", "Medium", "Substack"], 10)[0].micros,
    53000,
  );
  assert.deepEqual(parameters("Substack", "street art", 10), {
    query: ["street art"],
    includeDomains: ["substack.com"],
    maxResults: 10,
  });
  assert.deepEqual(parameters("Medium", "street art", 10), {
    queries: ["street art"],
    maxResults: 10,
  });
  assert.throws(() => parameters("Instagram", "@private", 1));
  for (const s of sources) {
    const contract = schema(s);
    checkContract(s, contract, 3);
    assert.throws(() =>
      checkContract(s, {
        ...contract,
        price_per_record: contract.price_per_record + 0.00001,
      }),
    );
    assert.throws(() => checkContract(s, { ...contract, output_schema: [] }));
    assert.throws(() => checkContract(s, { ...contract, input_modes: [] }));
    assert.throws(() => checkContract(s, { ...contract, parameters: {} }));
    const params = parameters(s, "street art", 3);
    assert.equal(params[platforms[s].limit ?? "maxResults"], 3);
    for (const name in params)
      assert.ok(Object.hasOwn(contract.parameters, name), s + ":" + name);
  }
  const web = schema("Substack");
  assert.throws(() =>
    checkContract("Substack", {
      ...web,
      parameters: { ...web.parameters, includeDomains: undefined },
    }),
  );
  const item = normalize("Substack", article);
  assert.equal(item.url, "https://studio.substack.com/p/field-notes");
  assert.equal(item.body, "");
  assert.equal(
    item.id,
    normalize("Substack", { ...article, url: item.url }).id,
  );
  for (const patch of [
    { publishedDate: null },
    { publishedDate: "2024-02-31" },
    { domain: "other.substack.com" },
    { url: "https://studio.substack.com.evil.org/p/foo" },
    { url: "https://studio.substack.com/about" },
    { url: "https://studio.substack.com/p/../about" },
    { url: "https://studio.substack.com@evil.org/p/story" },
  ])
    assert.throws(() => normalize("Substack", { ...article, ...patch }));
  assert.ok(normalize("Medium", essay).url.includes("caf%C3%A9"));
  for (const patch of [
    { memberOnly: true },
    { authorHandle: "alternative" },
    { postUrl: "https://medium.com/@editor/%2Fbad-123aeb" },
  ])
    assert.throws(() => normalize("Medium", { ...essay, ...patch }));
});

test("future imports are distinct from the three populated sources", () => {
  const html = renderToStaticMarkup(
    createElement(SourcePicker, {
      value: ["Reddit"],
      imported: ["X", "Reddit", "YouTube"],
      change: () => {},
    }),
  );
  const [live, pending] = html.split('aria-label="For future imports"');
  assert.doesNotMatch(live, /Instagram|Substack|Medium/);
  for (const source of ["Instagram", "Substack", "Medium"])
    assert.ok(pending.includes(source));
  assert.match(html, /Select all/);
});

test(
  "concurrent workers share one reservation per source, 100 readers cause zero outbound fetches",
  { skip: !process.env.TEST_DB },
  async () => {
    const prev = global.fetch;
    const batch = ["Instagram", "Substack", "Medium"] as const;
    const recent = new Date(Date.now() - 86400000).toISOString();
    const rows = {
      Instagram: { ...samples.Instagram[0], posted: recent },
      Substack: { ...article, publishedDate: recent.slice(0, 10) },
      Medium: { ...essay, postedDate: recent },
    };
    const sent: string[] = [];
    let requests = 0;
    try {
      global.fetch = async (url, init) => {
        requests++;
        const path = String(url).split("/v1/")[1];
        if (path === "balance") return Response.json({ usd_remaining: 20 });
        const source = batch.find((s) =>
          path.startsWith("data/" + platforms[s].endpoint),
        );
        assert.ok(source);
        if (!init?.body) return Response.json(schema(source));
        assert.deepEqual(
          JSON.parse(String(init.body)).params,
          parameters(source, "street art", 10),
        );
        sent.push(source);
        return Response.json({
          job_id: new Headers(init.headers).get("Idempotency-Key"),
          agent: platforms[source].endpoint,
          status: "completed",
          data: [rows[source]],
          row_count: 1,
          usd_charged: cost(source, 1) / 1e6,
        });
      };
      await Promise.all(
        Array.from({ length: 4 }, () =>
          refresh("fixture", "street art", "shared", 10, undefined, batch),
        ),
      );
      assert.deepEqual(sent.sort(), [...batch].sort());
      const before = requests;
      const result = await Promise.all(
        Array.from({ length: 100 }, (_, i) =>
          service("visitor" + i, { op: "read", home: true }),
        ),
      );
      assert.equal(requests, before);
      for (const data of result) {
        assert.ok("items" in data && data.items);
        assert.deepEqual(
          new Set(data.items.map((r: any) => r.post.source)),
          new Set(batch),
        );
      }
      assert.equal(
        (await db.query("select sum(reserved)::int n from runs")).rows[0].n,
        53000,
      );
    } finally {
      global.fetch = prev;
      await db.end();
    }
  },
);
