// GET only. No scripts, third-party resources, analytics, accounts, or imports.
import assert from "node:assert/strict";
const host = new URL(process.argv[2] || "http://127.0.0.1:3173").origin;
const production = "https://unfeed.yaxh.tech";
assert.ok(
  host === production || /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(host),
);
async function get(path, expected = 200) {
  assert.ok(/^\/(?!\/)/.test(path));
  const r = await fetch(host + path, {
    redirect: "manual",
    signal: AbortSignal.timeout(25000),
    headers: { "user-agent": "UnfeedSiteAudit/1.0 (metadata verification)" },
  });
  assert.equal(r.status, expected, path + " returned " + r.status);
  return r;
}
const urls = async (path) => (await get(path)).text();
const robots = await urls("/robots.txt");
assert.match(robots, /User-Agent:\s*\*/i);
assert.ok(robots.includes("Sitemap: " + production + "/sitemap.xml"));
assert.doesNotMatch(robots, /^Disallow:\s*\/\s*$/im);
const map = await urls("/sitemap.xml");
const paths = Array.from(map.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => {
  const url = new URL(m[1].replaceAll("&amp;", "&"));
  assert.equal(url.origin, production);
  const path = url.pathname + url.search;
  assert.match(
    path,
    /^(?:\/|\/\?view=Explore|\/\?feed=[a-z0-9-]+|\/guides(?:\/[a-z0-9-]+)?|\/privacy)$/,
  );
  return path;
});
assert.equal(paths.length, new Set(paths).size);
for (const path of [
  "/",
  "/?view=Explore",
  "/guides",
  "/guides/how-feed-ranking-works",
  "/guides/combine-reddit-youtube-x",
  "/guides/follow-or-remix",
  "/guides/build-a-custom-feed",
  "/privacy",
])
  assert.ok(paths.includes(path), path);
const reader = await urls("/llms.txt");
const images = new Set(),
  titles = new Set(),
  links = new Set();
const feeds = paths.filter((p) => p.startsWith("/?feed="));
const sample = [
  ...paths.filter((p) => !feeds.includes(p)),
  ...feeds.slice(0, 60),
];
let badgePages = 0;
function checkBadge(r, raw, path) {
  const csp = r.headers.get("content-security-policy") || "";
  assert.match(
    csp,
    /script-src [^;]*https:\/\/api\.mindcase\.co\/badge\.js(?:;| )/,
    path,
  );
  assert.match(
    csp,
    /frame-src https:\/\/api\.mindcase\.co\/badge\/frame;/,
    path,
  );
  const embeds =
    raw.match(
      /<script [^>]*src="https:\/\/api\.mindcase\.co\/badge\.js"[^>]*>/g,
    ) ?? [];
  assert.equal(embeds.length, 1, path);
  assert.match(embeds[0], /data-key="[a-z0-9]+"/i, path);
  badgePages++;
}
async function verify(path, canonical = path) {
  const r = await get(path);
  assert.doesNotMatch(r.headers.get("x-robots-tag") || "", /noindex/i);
  const raw = await r.text();
  checkBadge(r, raw, path);
  const html = raw
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style>/gi, "");
  const head = html.split("</head>")[0];
  const title = head.match(/<title>([^<]+)<\/title>/)?.[1];
  assert.ok(title && title.includes("Unfeed"), path + " title");
  assert.equal((html.match(/<h1\b/g) || []).length, 1, path + " main heading");
  assert.doesNotMatch(head, /<meta name="robots"[^>]*noindex/);
  assert.match(head, /<meta name="description" content="[^"]+"/);
  assert.match(head, /<meta name="twitter:card" content="summary_large_image"/);
  for (const key of ['rel="canonical" href="', 'property="og:url" content="']) {
    const values = head.split(key);
    assert.equal(values.length, 2, path + " " + key);
    assert.equal(
      new URL(values[1].split('"')[0]).href,
      production + canonical,
      path,
    );
  }
  const image = new URL(
    head.match(/property="og:image" content="([^"]+)/)?.[1],
  );
  assert.equal(image.origin, production);
  assert.match(image.pathname, /^\/share\/[a-z]+$/);
  images.add(image.pathname);
  const graph = [
    ...raw.matchAll(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
    ),
  ].flatMap((m) => JSON.parse(m[1])["@graph"]);
  if (canonical !== "/privacy")
    assert.ok(graph.length, path + " structured data");
  if (canonical === "/") {
    if (host === production)
      assert.match(
        head,
        /<meta name="google-site-verification" content="[^"]+"/,
      );
    assert.match(head, /<link[^>]*rel="preload"[^>]*href="\/lilita.woff2"/);
    const questions = graph.find((e) => e["@type"] === "FAQPage").mainEntity;
    for (const q of questions)
      assert.ok(
        html.includes(q.name) && html.includes(q.acceptedAnswer.text),
        q.name,
      );
    assert.ok(questions.length >= 3);
  }
  if (canonical === "/?view=Explore" && feeds.length) {
    const list = graph.find((e) => e["@type"] === "CollectionPage")?.mainEntity;
    assert.equal(list?.["@type"], "ItemList");
    for (const item of list.itemListElement) {
      const address = new URL(item.url);
      assert.equal(address.origin, production);
      assert.ok(
        html.includes('href="' + address.pathname + address.search + '"'),
        "Only visible feeds in ItemList",
      );
    }
  }
  if (canonical.startsWith("/guides/")) {
    assert.ok(reader.includes(production + canonical));
    assert.ok(graph.some((g) => g["@type"] === "Article"));
  }
  if (path === canonical) {
    assert.ok(!titles.has(title), path + " duplicate title");
    if (path.includes("?feed="))
      assert.ok(html.includes("data-post="), path + " empty public page");
    titles.add(title);
    for (const m of html.matchAll(/<a\b[^>]* href="(\/[^"]*)"/g))
      links.add(m[1]);
  }
}
for (const p of sample) await verify(p);
for (const path of sample)
  assert.ok(links.has(path), "No internal link to " + path);
if (feeds.length) {
  assert.ok(
    feeds.some((p) => links.has(p)),
    "No links to public feeds",
  );
  await verify(feeds[0] + "&utm_source=qa", feeds[0]);
}
for (const path of images) {
  const r = await get(path);
  assert.match(r.headers.get("content-type"), /^image\/png/);
  const png = Buffer.from(await r.arrayBuffer());
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
}
for (const view of [
  "Saved",
  "Home",
  "Profile",
  "Studio",
  "Login",
  "Join",
  "Setup",
  "Liked",
  "Similar",
  "My feeds",
  "People",
]) {
  const r = await get("/?view=" + encodeURIComponent(view));
  const html = await r.text();
  checkBadge(r, html, view);
  assert.match(html, /<meta name="robots" content="noindex/);
  assert.doesNotMatch(
    html,
    /<link rel="canonical"|<script type="application\/ld\+json"/,
  );
}
const feedback = await get("/feedback");
checkBadge(feedback, await feedback.text(), "/feedback");
assert.equal(feedback.headers.get("referrer-policy"), "no-referrer");
assert.match(feedback.headers.get("x-robots-tag") || "", /noindex/);
const inbox = await get("/feedback/inbox");
assert.doesNotMatch(
  inbox.headers.get("content-security-policy") || "",
  /mindcase/,
);
for (const path of [
  "/?feed=missing-feed-for-search-test",
  "/?feed=invalid%2Ffeed",
  "/guides/unavailable",
]) {
  const r = await get(path, 404);
  assert.match(await r.text(), /<meta name="robots" content="noindex/);
}
console.log(
  "Passed",
  host,
  sample.length,
  "of",
  paths.length,
  "sitemap pages,",
  feeds.length,
  "published feeds,",
  titles.size,
  "distinct titles,",
  images.size,
  "share images, FAQs, guides, private views and 404s. Badge markup and CSP on",
  badgePages,
  "responses.",
);
