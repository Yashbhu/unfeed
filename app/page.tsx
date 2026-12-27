import { viewerTag } from "../lib/request-policy";
import { pageViewer, expireIfDue } from "../lib/limits";
import { sessionCookie } from "../lib/session-cookie";
import { options } from "../lib/clerk";
import { googleOptions, forHost } from "../lib/oidc";
import { cookies, headers } from "next/headers";
import { compactResponse } from "../lib/post-transfer";
import { service } from "../lib/service";
import { after } from "next/server";
import { discoverOrder } from "../lib/market";
import type { PreviewSeed, Sample } from "./market";
import { validToken } from "../lib/person";
import Home, { type State } from "./home";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import {
  absolute,
  meta,
  hidden,
  crumbTrail,
  faq,
  catalogItems,
} from "../lib/indexing";
import {
  about,
  answers,
  catalogPath,
  feedPath,
  feedSummary,
  homeTitle,
  marketDescription,
  marketTitle,
  pageTitle,
  privateTitles,
  publicFeed,
  validFeedId,
} from "../lib/public-pages";
import { JsonLd } from "./json-ld";
import type { Metadata } from "next";
type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export const dynamic = "force-dynamic";
// Share the same privacy-filtered snapshot between the HTML and metadata.
// React's memoization ends at the request boundary, including for signed-in readers.
const currentViewer = cache(async () => {
  const token = validToken((await cookies()).get(sessionCookie)?.value);
  // Keep work within the render request, including on slow connections.
  const [person] = await Promise.all([pageViewer(token), expireIfDue()]);
  return person;
});
const snapshot = cache(async (view: string, id: string | undefined) => {
  const data = (await (async () => {
    const person = await currentViewer();
    if (!person) return;
    return {
      ...compactResponse(
        await service(
          person,
          {
            op: "read",
            id,
            directory: ["Discover", "Setup", "Explore"].includes(view),
            saved: view === "Saved",
            likedPosts: view === "Liked",
            home: ["Home", "Similar", "Studio"].includes(view),
            likedOnly: view === "Similar",
          },
          view === "Discover" ? after : undefined,
        ),
        [],
      ),
      viewerTag: viewerTag(person),
    };
  })().catch(() => undefined)) as State | undefined;
  return data;
});
async function resolve(props: Props) {
  const q = await props.searchParams;
  if (q.feed !== undefined && !validFeedId(q.feed)) notFound();
  const id = q.feed;
  const v = q.view;
  const view = id
    ? "Feed"
    : typeof v === "string" &&
        (v === "Discover" || v === "Explore" || Object.hasOwn(privateTitles, v))
      ? v
      : "Discover";
  const data = await snapshot(view, id);
  const active = id ? data?.algos.find((a) => a.id === id) : undefined;
  if (id && data && !active) notFound();
  return { q, id, view, data, active };
}
export async function generateMetadata(props: Props): Promise<Metadata> {
  const { q, id, view, data, active } = await resolve(props);
  if (!data || data.samples || (!id && q.view !== undefined && q.view !== view))
    return hidden("Unfeed");
  if (active) {
    if (!publicFeed(active) || !data.items.length)
      return hidden("Feed · Unfeed");
    return meta(
      feedPath(active.id),
      pageTitle(view, active, data.algos),
      feedSummary(active),
      "feed",
    );
  }
  if (view === "Discover") {
    const home = meta("/", homeTitle, about);
    // This public ownership marker belongs only to the production URL prefix.
    if ((await headers()).get("host") === "unfeed.yaxh.tech") {
      home.verification = {
        google: "L_b_YeFjYNfKU9MrQF3emDAUv8HypI22SfFK_MWw1LE",
      };
    }
    return home;
  }
  if (view === "Explore")
    return meta(catalogPath, marketTitle, marketDescription, "explore");
  return hidden(pageTitle(view));
}
function pageData({
  view,
  active,
  data,
  q,
}: Awaited<ReturnType<typeof resolve>>) {
  if (
    !data ||
    data.samples ||
    (!active && q.view !== undefined && q.view !== view)
  )
    return [];
  const site = absolute("/#website"),
    app = absolute("/#app");
  const root = { name: "Unfeed", path: "/" },
    market = { name: "Discover feeds", path: catalogPath };
  if (view === "Discover")
    return [
      {
        "@type": "WebSite",
        "@id": site,
        url: absolute("/"),
        name: "Unfeed",
        inLanguage: "en",
        description: about,
      },
      {
        "@type": "WebApplication",
        "@id": app,
        name: "Unfeed",
        url: absolute("/"),
        description: about,
        inLanguage: "en",
        applicationCategory: "SocialNetworkingApplication",
        operatingSystem: "Web",
        image: absolute("/share/home"),
        featureList: [
          "Custom feed ranking",
          "Cross-platform reading",
          "Following and remixing public feeds",
        ],
      },
      {
        "@type": "WebPage",
        url: absolute("/"),
        name: homeTitle,
        isPartOf: { "@id": site },
        mainEntity: { "@id": app },
      },
      { ...faq(answers), "@id": absolute("/#questions") },
    ];
  if (view === "Explore")
    return [
      {
        "@type": "CollectionPage",
        name: "Discover feeds",
        url: absolute(catalogPath),
        description: marketDescription,
        isPartOf: { "@id": site },
        mainEntity: catalogItems(discoverOrder(data)),
      },
      crumbTrail([root, market]),
    ];
  if (active && publicFeed(active) && data.items.length) {
    const path = feedPath(active.id);
    return [
      {
        "@type": "CollectionPage",
        name: active.config.name,
        url: absolute(path),
        description: feedSummary(active),
        isPartOf: { "@id": site },
      },
      crumbTrail([root, market, { name: active.config.name, path }]),
    ];
  }
  return [];
}
export default async function Page(props: Props) {
  const [resolved, head] = await Promise.all([resolve(props), headers()]);
  const host = head.get("host");
  const { q, id, view, data } = resolved;
  if (!id && !q.view && data?.handle) redirect("/?view=Home");
  // Start one public preview alongside the page stream. Only send its
  // projection, never the viewer identifier or a personalized ranking.
  let initialPreview: PreviewSeed | undefined;
  if (
    view === "Explore" &&
    data &&
    head.get("sec-ch-ua-mobile") !== "?1" &&
    !/Mobile|Android|iPhone/i.test(head.get("user-agent") ?? "") &&
    head.get("save-data") !== "on"
  ) {
    const first = discoverOrder(data)[0];
    const person = await currentViewer();
    if (first && person) {
      const result = service(person, {
        op: "read",
        showcase: true,
        id: first.id,
      })
        .then((value) =>
          "picks" in value && value.picks ? (value as Sample) : null,
        )
        .catch(() => null);
      initialPreview = { id: first.id, revision: first.revision, result };
    }
  }
  return (
    <>
      {view === "Discover" && (
        <link
          rel="preload"
          href="/lilita.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      )}
      <JsonLd nodes={pageData(resolved)} />
      <Home
        initialData={data}
        initialPreview={initialPreview}
        initialId={id ?? ""}
        initialPage={view}
        clerkEnabled={!!forHost(options(), host)}
        googleEnabled={!!forHost(googleOptions(), host)}
        loginFailed={q.auth === "failed"}
      />
    </>
  );
}
