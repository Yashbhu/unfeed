import { pickIds, sharedPicks } from "./shared-picks";
import { deckRequest, mixRequest, twinDeck, twinMix } from "./twin-library";
import { twinFeed } from "./twin-feed";
import { validPicks } from "./twins";
import { AccountError } from "./account";
import { searchIndex } from "./index-search";
import { lookupSources } from "./live-mindcase";
import { requestSources } from "./source-selection";
import { findPosts } from "./find-posts";
import { safeKeyword } from "./topics";
import { isAccountViewer } from "./person";
import { refreshLibrary } from "./refresh-library";
import { verifiedReceipt } from "./provenance";
import { libraryTopics, recentExamples } from "./tour";
import { markAvailable, recentEntries } from "./directory-evidence";
import { computeRanking, defaultHome, emptyHistory } from "./feed-ranking";
import { neutralReader, publicRanks, rankingWindow } from "./public-ranks";
import { lowSignal } from "./post-quality";
import { allowedImage } from "./media";
import type { Entry } from "./discovery";
import { layoutRows } from "./graph-layout";
import { defaults, previewSchema, type Mix } from "./tuning";
import { listedCard } from "./profile-store";
import { feedVisible } from "./visibility";
import {
  summaryQuery,
  friends,
  friendAction,
  matchPage,
  searchFriends,
} from "./friends";
import { conversationRequest, conversation, readBlend } from "./conversation";
import { savedVectors } from "./retrieve";
import { postGraph } from "./vectors";
import type { Feedback } from "./graph";
import { createHash, randomUUID } from "node:crypto";
import { record } from "./events";
import { validateLanguage } from "./language";
import { db } from "./db";
import {
  schema,
  base,
  preferences,
  theme,
  type Config,
  type Pref,
  type Algo,
} from "./model";
import { likedTopics, topicKeys } from "./rank";
import { sources, type Post } from "./content";
import { z } from "zod";
const key = z.string().min(1).max(120);
const depth = z
  .union([z.literal(60), z.literal(120), z.literal(180), z.literal(240)])
  .optional();
const readerView = z
  .object({
    id: key.optional(),
    take: depth,
    channel: z.enum(sources).optional(),
    likedOnly: z.boolean().optional(),
    order: z.enum(["latest", "relevance", "personal"]).optional(),
  })
  .strict();
const tastePicks = z.array(z.string().max(24)).length(3).refine(validPicks);
const request = z.discriminatedUnion("op", [
  z.object({ op: z.literal("pickPreview"), ids: pickIds }).strict(),
  deckRequest,
  mixRequest,
  z
    .object({
      op: z.literal("twinFeed"),
      picks: tastePicks,
      friend: tastePicks.optional(),
    })
    .strict(),
  conversationRequest,
  z
    .object({
      op: z.literal("friendSearch"),
      query: z.string().trim().min(2).max(64),
    })
    .strict(),
  z
    .object({
      op: z.literal("indexSearch"),
      term: z.string().trim().min(2).max(80),
      source: z.enum(sources).optional(),
    })
    .strict(),
  z
    .object({
      op: z.literal("findPosts"),
      term: z
        .string()
        .trim()
        .max(50)
        .refine((term) => !!safeKeyword(term)),
      sources: z.array(z.enum(sources)).min(1).max(sources.length),
      once: z.literal(true),
    })
    .strict(),
  z.object({ op: z.literal("checkTopics") }).strict(),
  z.object({ op: z.literal("compare"), draft: previewSchema }).strict(),
  z
    .object({
      op: z.literal("friends"),
      change: friendAction.optional(),
      page: matchPage.optional(),
    })
    .strict(),
  z.object({
    op: z.literal("collect"),
    stickers: preferences.shape.stickers.unwrap().min(1),
  }),
  z.object({ op: z.literal("reset"), scope: key }),
  z.object({
    op: z.literal("event"),
    event: z.enum([
      "visitor",
      "read",
      "referred",
      "share",
      "open",
      "useful",
      "build_empty",
      "build_matches",
      "guest_landing",
      "guest_build",
      "guest_matches",
      "topic_share",
      "topic_open",
      "topic_matches",
      "picks_open",
      "picks_done",
      "picks_share",
      "picks_visit",
      "picks_start",
      "picks_matches",
    ]),
    id: key.optional(),
  }),
  z.object({
    op: z.literal("connect"),
    handle: key,
    mode: z.enum(["follow", "block", "off"]),
  }),
  z.object({ op: z.literal("delete"), id: key }),
  z.object({
    op: z.literal("report"),
    id: key,
    reason: z.string().trim().min(3).max(300),
  }),
  z.object({
    op: z.literal("read"),
    take: depth,
    refresh: z.union([z.boolean(), z.enum(["active", "scroll"])]).optional(),
    ifVersion: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    id: key.optional(),
    preview: schema.optional(),
    showcase: z.boolean().optional(),
    saved: z.boolean().optional(),
    likedPosts: z.boolean().optional(),
    channel: z.enum(sources).optional(),
    home: z.boolean().optional(),
    featured: z.boolean().optional(),
    directory: z.boolean().optional(),
    ideasOnly: z.boolean().optional(),
    likedOnly: z.boolean().optional(),
    order: z.enum(["latest", "relevance", "personal"]).optional(),
  }),
  z.object({
    op: z.literal("save"),
    config: schema,
    id: key.optional(),
    parent: key.optional(),
    publish: z.boolean(),
    revision: z.number().int().optional(),
  }),
  z.object({ op: z.literal("follow"), id: key, on: z.boolean() }),
  z.object({ op: z.literal("prefs"), prefs: preferences }),
  z.object({
    op: z.literal("settings"),
    quick: z.boolean().optional(),
    reader: readerView.optional(),
    patch: preferences
      .omit({ styleRevision: true, pins: true, stickers: true })
      .partial()
      .extend({ theme: theme.nullable().optional() })
      .strict(),
  }),
  z.object({
    op: z.literal("react"),
    id: key,
    scope: key.default("home"),
    kind: z.enum(["liked", "saved", "hidden", "less"]),
    reader: readerView.optional(),
    on: z.boolean(),
  }),
]);
const query = (sql: string, args: unknown[] = []) => db.query(sql, args);
type Defer = (task: () => Promise<void>) => void;
let directory:
  { version: string; entries: Entry[]; expires: number } | undefined;
// Keep the old exact digest until the owner's transactional version is installed.
// A partial migration must never let an unchanged stamp authorize stale results.
type Capabilities = { vectors: boolean; versioned: boolean; chat: boolean };
let probe: Promise<Capabilities> | undefined;
let totals: { revision: string; json: string } | undefined;
function capabilities(): Promise<Capabilities> {
  return (probe ??= query(
    `with available as (
       select to_regclass('post_semantics') as vectors, to_regclass('unfeed_library_revision') as revisions
     )
     select vectors is not null as vectors,
       coalesce(has_table_privilege(to_regclass('friend_messages'),'select'),false)
       and (select count(*)=3 from pg_attribute
         where attrelid=to_regclass('friend_messages') and not attisdropped
           and attname in ('post_id','reply_to','topic_count'))
       and (select count(*)=2 from pg_attribute
         where attrelid=to_regclass('friend_links') and not attisdropped
           and attname in ('sender_weights','recipient_weights')) as chat,
       revisions is not null and has_table_privilege(revisions, 'select') and
       not exists (
         select 1 from unnest(array[to_regclass('posts'), to_regclass('runs'), to_regclass('removed'), vectors]) t(rel)
         where t.rel is not null and not exists (
           select 1 from pg_trigger where tgrelid=t.rel and tgname='unfeed_change' and tgenabled in ('A','O')
         )
       ) as versioned
     from available`,
  )
    .then(({ rows }) => rows[0] as Capabilities)
    .catch((error) => {
      probe = undefined;
      throw error;
    }));
}

export class RefreshLoginRequired extends Error {
  constructor() {
    super("Sign in to refresh your feed.");
  }
}

export async function service(
  person: string,
  input: unknown,
  warmHome?: Defer,
) {
  const b = request.parse(input);
  if (b.op === "pickPreview") return { picks: await sharedPicks(b.ids) };
  const buildSources = (
    person: string,
    feed?: string,
    search: boolean | null = false,
  ) => requestSources(person, feed, search, undefined, false, true, warmHome);
  if (b.op === "twinDeck") return twinDeck(person, b.page);
  if (b.op === "twinMix")
    return twinMix(person, b.picks, b.friend, b.diversity);
  if (b.op === "twinFeed") return twinFeed(person, b.picks, b.friend);
  if (b.op === "indexSearch")
    return { entries: await searchIndex(b.term, b.source) };
  // Reject before the upstream failure fallback, including conditional requests.
  if (
    (b.op === "findPosts" ||
      b.op === "checkTopics" ||
      (b.op === "read" && b.refresh)) &&
    !isAccountViewer(person)
  )
    throw new RefreshLoginRequired();
  if (b.op === "findPosts") return findPosts(person, b.term, b.sources);
  if (b.op === "checkTopics") {
    // The browser never supplies search terms or sources here. Recheck consent
    // even if preferences changed after the first, library-only response.
    const { rowCount } = await query(
      `select 1 from profiles where person=$1
       and preferences->>'topicSearch'='true'
       and preferences->>'paused' is distinct from 'true'
       and jsonb_array_length(preferences->'interests')>0`,
      [person],
    );
    return {
      selection: rowCount
        ? await buildSources(person, undefined, true)
        : undefined,
    };
  }
  if (b.op === "compare") {
    const now = Date.now();
    const run = async (draft?: Mix) => {
      const feed = await readFeed(
        person,
        { op: "read", home: true, order: "personal" },
        draft,
        now,
        undefined,
        true,
      );
      if (!("items" in feed) || !feed.items) throw Error("Unavailable");
      return {
        samples: feed.samples,
        semantic: !!("semantic" in feed && feed.semantic),
        rows: feed.items.map((r, i) => ({
          id: r.post.id,
          title: (r.post.title || r.post.body || r.post.author).slice(0, 150),
          source: r.post.source,
          // Keep the full rank order for position changes, details only for
          // the ten visible rows. Use the same breakdown as "Why this post?".
          ...(i < 10 && {
            url: r.post.url,
            author: r.post.author,
            ...("parts" in r && {
              breakdown: {
                parts: r.parts,
                adjustments: r.adjustments,
                score: r.score,
                penalty: r.penalty,
              },
            }),
          }),
          score: "score" in r ? r.score - r.penalty : 0,
        })),
      };
    };
    const before = await run(),
      after = await run(b.draft);
    return { before, after };
  }
  if (
    (b.op === "friends" ||
      b.op === "friendSearch" ||
      b.op === "conversation") &&
    !(await capabilities()).chat
  ) {
    throw new AccountError(
      "Friends needs a database update. Your feeds are still available.",
    );
  }
  if (b.op === "friends") return friends(person, b.change, b.page);
  if (b.op === "conversation") return conversation(person, b);
  if (b.op === "friendSearch") return searchFriends(person, b.query);
  if (b.op === "event") {
    if (b.event.startsWith("guest_")) {
      if (!isAccountViewer(person)) await record(person, b.event);
    } else if (/^(build|topic|picks)_/.test(b.event)) {
      await record(person, b.event);
    } else await record(person, b.event, b.id);
    return {};
  }
  if (b.op === "reset") {
    await query(
      "with cleared as (delete from reactions where person=$1 and scope=$2 and kind<>'saved') update reactions set scope='library' where person=$1 and scope=$2 and kind='saved'",
      [person, b.scope],
    );
    return {};
  }
  if (b.op === "connect") {
    if (b.mode === "block" && z.uuid().safeParse(person).success) {
      await friends(person, { action: "block", handle: b.handle });
      return {};
    }
    await query(
      b.mode === "off"
        ? "delete from subscriptions where person=$1 and curator=(select id from accounts where handle=$2)"
        : `insert into subscriptions select $1,a.id,$3 from accounts a join profiles p on p.person=a.id::text where a.handle=$2 and a.id::text<>$1 and (p.preferences->>'listed'='true' or $3='block')
          and not exists(select from removed where target='@'||a.handle)
          and not exists(select from subscriptions s where s.mode='block' and ((s.person=$1 and s.curator=a.id) or (s.person=a.id::text and s.curator::text=$1)))
          on conflict(person,curator) do update set mode=excluded.mode`,
      b.mode === "off" ? [person, b.handle] : [person, b.handle, b.mode],
    );
    return {};
  }
  if (b.op === "report") {
    await query(
      "insert into reports(person,target,reason) values($1,$2,$3) on conflict do nothing",
      [person, b.id, b.reason],
    );
    return {};
  }
  if (b.op === "delete") {
    const c = await db.connect();
    try {
      await c.query("begin");
      const found = await c.query(
        "select id from algorithms where owner=$1 and id=$2 for update",
        [person, b.id],
      );
      if (!found.rowCount) throw Error("Conflict");
      await c.query("update algorithms set parent=null where parent=$1", [
        b.id,
      ]);
      await c.query("delete from follows where algorithm=$1", [b.id]);
      await c.query("delete from algorithms where id=$1", [b.id]);
      await c.query("commit");
      return {};
    } catch (e) {
      await c.query("rollback");
      throw e;
    } finally {
      c.release();
    }
  }
  if (b.op === "save") {
    const id = b.id ?? randomUUID();
    let sourcesChanged = !b.id;
    const client = await db.connect();
    try {
      await client.query("begin");
      if (b.config.cover) {
        // A cover may be inherited only from the actual parent or an owned revision.
        const ok = await client.query(
          `select c.id from feed_covers c
          where c.id=$1::uuid and (c.person=$2
           or exists(select from versions v join algorithms a on a.id=v.feed where a.owner=$2 and v.config->>'cover'=c.id::text)
           or exists(select from algorithms a left join accounts u on a.owner=u.id::text
             where a.id=$3 and ${feedVisible("$2")} and a.config->>'cover'=c.id::text))
          for share of c`,
          [b.config.cover, person, b.id ? null : (b.parent ?? null)],
        );
        if (!ok.rowCount) throw Error("CoverUnavailable");
      }
      const r = b.id
        ? await client.query(
            `update algorithms set config=$3,public=$4,updated=now(),revision=revision+1 where owner=$1 and id=$2 and revision=$5
             returning not exists(select from versions v where v.feed=$2 and v.revision=$5
               and v.config->'sources'=$3::jsonb->'sources' and v.config->'topics'=$3::jsonb->'topics'
               and (v.config->'topicSearch') is not distinct from ($3::jsonb->'topicSearch')
               and (v.config->'windowHours') is not distinct from ($3::jsonb->'windowHours')) as changed`,
            [person, id, b.config, b.publish, b.revision],
          )
        : await client.query(
            `insert into algorithms(owner,id,config,public,parent) select $1,$2,$3,$4,$5::text where $5::text is null or exists(select from algorithms a left join accounts u on u.id::text=a.owner where a.id=$5 and ${feedVisible("$1")})`,
            [person, id, b.config, b.publish, b.parent ?? null],
          );
      if (!r.rowCount) throw Error("Conflict");
      if (b.id) sourcesChanged = r.rows[0].changed;
      await client.query("commit");
    } catch (e) {
      await client.query("rollback");
      throw e;
    } finally {
      client.release();
    }
    await record(
      person,
      b.id ? "edit" : b.parent ? "remix" : "create",
      b.parent ?? id,
    );
    if (b.publish) await record(person, "publish", id);
    return {
      id,
      selection: sourcesChanged
        ? await buildSources(
            person,
            id,
            b.config.topicSearch === false
              ? null
              : !!b.config.topicSearch && !!b.config.topics.length,
          )
        : undefined,
    };
  }
  if (b.op === "collect") {
    const { rows } = await query(
      `insert into profiles(person,preferences) values($1,
      jsonb_build_object('interests','[]'::jsonb,'muted','[]'::jsonb,'stickers',$2::jsonb))
      on conflict(person) do update set preferences=jsonb_set(profiles.preferences,'{stickers}',
       (select jsonb_agg(distinct value order by value) from jsonb_array_elements(coalesce(profiles.preferences->'stickers','[]'::jsonb)||$2::jsonb)))
      returning preferences`,
      [person, JSON.stringify([...new Set(b.stickers)])],
    );
    return { updated: preferences.parse(rows[0].preferences) };
  }
  if (b.op === "settings") {
    // Merge at the row lock so a second tab cannot overwrite an unrelated setting.
    await validateLanguage(b.patch.language);
    const delta: Record<string, unknown> = { ...b.patch };
    if ("theme" in b.patch) {
      delta.styleRevision = randomUUID();
      // Keep personal pins even when switching back to curator styles.
      if (b.patch.theme) {
        const { decals, ...style } = b.patch.theme;
        delta.theme = style;
        if (decals !== undefined) delta.pins = decals;
      }
    }
    const result = await query(
      `insert into profiles(person,preferences) values($1,
      jsonb_strip_nulls('{"interests":[],"muted":[]}'::jsonb || $2::jsonb))
      on conflict(person) do update set preferences=jsonb_strip_nulls(
        jsonb_build_object('pins',profiles.preferences#>'{theme,decals}') ||
        profiles.preferences || $2::jsonb)
      returning preferences`,
      [person, delta],
    );
    const updated = preferences.parse(result.rows[0].preferences);
    // Render the first ranked window before waiting for any external source.
    // Synchronous clients still receive the original save-and-search response.
    const quick =
      b.quick &&
      b.reader &&
      !b.reader.id &&
      !b.reader.likedOnly &&
      b.patch.interests &&
      updated.interests.length &&
      updated.topicSearch &&
      !updated.paused &&
      isAccountViewer(person);
    const selection = quick
      ? { checking: true, missing: [] }
      : b.patch.platforms ||
          b.patch.interests ||
          b.patch.topicSearch === true ||
          (updated.topicSearch && b.patch.homeHours !== undefined)
        ? await buildSources(
            person,
            undefined,
            updated.topicSearch === false
              ? null
              : !!updated.topicSearch && !!updated.interests.length,
          )
        : undefined;
    // Save and rerank in a single browser request, using the same read path
    // as reload. Nothing is written to the shared algorithm.
    if (
      b.reader &&
      (b.patch.interests ||
        b.patch.language ||
        b.patch.homeHours !== undefined ||
        b.patch.qualityOnly !== undefined)
    ) {
      const reader = await readFeed(person, {
        op: "read",
        home: !b.reader.id,
        ...b.reader,
      });
      return { updated, reader, selection };
    }
    return { updated, selection };
  }
  if (b.op === "prefs") {
    await validateLanguage(b.prefs.language);
    await query(
      // Older clients replace feed preferences without sending visibility.
      `insert into profiles(person,preferences) values($1,$2)
       on conflict(person) do update set preferences=
       jsonb_strip_nulls(jsonb_build_object('listed',profiles.preferences->'listed'))
       || excluded.preferences`,
      [person, b.prefs],
    );
    return {
      selection: await buildSources(
        person,
        undefined,
        b.prefs.topicSearch === false
          ? null
          : !!b.prefs.topicSearch && !!b.prefs.interests.length,
      ),
    };
  }
  if (b.op === "follow") {
    const result = await query(
      b.on
        ? `insert into follows select $1,a.id from algorithms a left join accounts u on u.id::text=a.owner where a.id=$2 and a.public and a.owner<>$1 and ${feedVisible("$1")} on conflict do nothing`
        : "delete from follows where person=$1 and algorithm=$2",
      [person, b.id],
    );
    if (b.on && result.rowCount) {
      await record(person, "follow", b.id);
      return { selection: await buildSources(person, b.id) };
    }
    return {};
  }
  if (b.op === "react") {
    await setReaction(person, b);
    if (!b.reader) return {};
    // A failed refresh must not undo or repeat an already committed vote.
    // Older clients and the saved library can still use a separate read.
    try {
      return {
        reader: await readFeed(person, {
          op: "read",
          home: !b.reader.id,
          ...b.reader,
        }),
      };
    } catch {
      console.warn("Could not refresh after reaction");
      return {};
    }
  }
  let background = false;
  if (
    b.refresh &&
    !b.id?.startsWith("blend-") &&
    !b.preview &&
    !b.directory &&
    !b.showcase &&
    !b.featured &&
    !b.saved &&
    !b.likedPosts &&
    !b.likedOnly &&
    (b.home ? !b.id : !!b.id)
  ) {
    try {
      background = !!(await refreshLibrary(
        person,
        b.id,
        b.channel,
        b.refresh === true,
        b.refresh === "scroll",
        warmHome,
      ));
    } catch {
      console.warn("Source check unavailable. Serving the shared library.");
      return {
        ...(await readFeed(person, b, undefined, Date.now(), warmHome)),
        refreshUnavailable: true,
      };
    }
  }
  const reader = await readFeed(person, b, undefined, Date.now(), warmHome);
  return background ? { ...reader, refreshPending: true } : reader;
}
async function readFeed(
  person: string,
  b: Extract<z.output<typeof request>, { op: "read" }>,
  draft?: Mix,
  now = Date.now(),
  warmHome?: Defer,
  scoresOnly = false,
) {
  const { vectors, versioned, chat } = await capabilities();
  const includeVectorStamp = vectors && !versioned;
  const cached = versioned ? totals : undefined;
  const revisionSQL = versioned
    ? "(select version::text from unfeed_library_revision where singleton)"
    : "null::text";
  const stampSQL = versioned
    ? "library.revision"
    : `bit_xor(hashtextextended(concat_ws('/',p.id,p.tableoid,p.xmin,p.ctid,r.xmin,r.ctid
           ${includeVectorStamp ? ",v.xmin,v.ctid" : ""}),0))::text`;
  // Hold the exact directory reference corresponding to the stamp sent to
  // PostgreSQL. Concurrent requests can replace the module-level entry.
  const prior =
    b.directory && directory && directory.expires > now ? directory : undefined;
  // One snapshot and one round trip for the reader shell. Keep the query
  // scoped to this person and never cache profile data on the server.
  const {
    rows: [snapshot],
  } = await query(
    `with library as (select exists(select from posts where run is null) and not exists(select from posts where run is not null) as samples, ${revisionSQL} as revision),
     visible_feeds as (select case when a.owner='system' then 'Unfeed' else u.handle end curator,a.owner='system' collection,a.catalog_rank as "catalogRank",(extract(epoch from a.updated)*1000)::float8 as "updatedAt",a.id,a.config,a.public,a.revision,a.owner=$1 mine,
 case when ${feedVisible("$1", "p", "parent_author")} then p.id end parent,
 exists(select from follows where algorithm=a.id and person=$1) following,
 (select count(*)::int from follows where algorithm=a.id) followers
 from algorithms a left join accounts u on a.owner=u.id::text left join algorithms p on a.parent=p.id left join accounts parent_author on parent_author.id::text=p.owner where ${feedVisible("$1")} and (not $3::boolean or (a.id=$2 and a.public))
 and (a.owner<>'system' or a.catalog_rank is not null or a.id=$2 or exists(select from follows where algorithm=a.id and person=$1))
 
 order by (a.id=$2) desc,(a.owner=$1) desc,following desc,(a.owner='system') asc,
 a.catalog_rank nulls last, a.updated desc,a.id limit 250),
     visible_people as (select a.handle,s.mode,case when s.mode is distinct from 'block' then ${listedCard} end card, case when s.mode is distinct from 'block' and p.preferences->>'listed'='true' then coalesce(p.preferences->'publicTopics','[]'::jsonb) else '[]'::jsonb end topics
 from accounts a left join profiles p on p.person=a.id::text left join profile_cards card on card.account=a.id left join subscriptions s on s.curator=a.id and s.person=$1
 where a.id::text<>$1 and (p.preferences->>'listed'='true' or s.mode is not null) and not exists(select from removed where target='@'||a.handle) and (s.mode='block' or not exists(select from subscriptions rev where rev.person=a.id::text and rev.curator::text=$1 and rev.mode='block'))
 order by s.mode nulls last,a.handle limit 100),
     coverage as (
       select p.source, count(*)::int total, max(p.fetched) fetched,
         ${stampSQL} stamp
       from posts p ${versioned ? "" : "left join runs r on r.id=p.run"}
       ${includeVectorStamp ? "left join post_semantics v on v.post=p.id" : ""}
       cross join library
       where (p.run is null)=library.samples and not exists(select from removed where target=p.id)
       group by p.source, library.revision
     ), corpus as materialized (
       select case when revision=$8::text then $9::json
         else (select json_agg(c order by c.source) from coverage c) end as coverage
       from library
     )
     select samples, library.revision, corpus.coverage,
       -- Aging past the default window changes membership without a write.
       -- Reuse the per-source index and invalidate the shared result and
       -- private refresh token at precisely the same boundary.
       case when $10::timestamptz is not null then (
         select min(edge.published) from unnest($6::text[]) s(name)
         cross join lateral (
           select published from posts where source=s.name and published >= $10::timestamptz
           order by published limit 1
         ) edge
       ) end as week_edge,
       case when $5::boolean and not samples and corpus.coverage::jsonb::text is distinct from $7 then (
         select json_agg(to_jsonb(d)-'published' order by d.published desc,d.id)
         from (${recentEntries("$6")}) d
       ) end as entries,
       case when not $3 then (select row_to_json(a) from (${summaryQuery(chat)}) a) end as viewer,
       case when not $3 then (select preferences from profiles where person=$1) end as prefs,
       case when not $3 then (select json_agg(p) from visible_people p) end as people,
       case when $5 then corpus.coverage::jsonb::text end as directory_version,
       case when $4 then (select json_build_array(count(*),max(updated),
          bit_xor(hashtextextended(concat_ws('/',post,kind,scope,xmin),0))::text)
          from reactions where person=$1 and kind<>'opened') end as feedback,
       (select json_agg(a) from visible_feeds a) as algos from library cross join corpus`,
    [
      person,
      b.id ?? "",
      !!b.showcase,
      !!(b.home || b.id) &&
        !b.preview &&
        !b.directory &&
        !b.saved &&
        !b.likedPosts &&
        !b.showcase,
      !!b.directory && !b.showcase,
      (b.directory || b.home) && !b.showcase ? sources : [],
      prior?.version ?? null,
      cached?.revision ?? null,
      cached?.json ?? null,
      (b.home || b.directory) && !b.showcase && !b.preview
        ? new Date(now - defaultHome.windowHours * 36e5)
        : null,
    ],
  );
  if (snapshot.revision && snapshot.revision !== cached?.revision) {
    totals = {
      revision: snapshot.revision,
      json: JSON.stringify(snapshot.coverage),
    };
  }
  const { viewer, samples } = snapshot;
  const handle = viewer?.handle ?? null;
  const people = snapshot.people ?? [];
  const algos: Algo[] = snapshot.algos ?? [];
  if (chat && !b.showcase && b.id?.startsWith("blend-")) {
    const blend = await readBlend(person, b.id);
    if (blend) algos.unshift(blend);
  }
  for (const a of algos) a.config = schema.parse(a.config);
  const prefs: Pref = preferences.parse(
    snapshot.prefs ?? { interests: [], muted: [] },
  );
  const coverage = (snapshot.coverage ?? []).map(
    (r: { source: string; total: number; fetched: string }) => ({
      source: r.source,
      total: r.total,
      fetched: new Date(r.fetched).toISOString(),
    }),
  );
  const history = emptyHistory();
  const corpus =
    !samples && snapshot.coverage ? JSON.stringify(snapshot.coverage) : "";
  const homeCorpus = corpus
    ? corpus + "|" + (snapshot.week_edge?.getTime() ?? "")
    : "";
  const featured = b.featured
    ? (algos.find((a) => a.public && a.collection) ??
      algos.find((a) => a.public))
    : undefined;
  const active = featured ?? algos.find((a) => a.id === b.id);
  if (b.showcase) {
    if (
      !active?.public ||
      active.id !== b.id ||
      b.saved ||
      b.likedPosts ||
      b.featured ||
      b.channel ||
      b.order
    )
      return { picks: null };
    b.preview = active.config;
  }
  const scope = b.preview
    ? "preview"
    : b.home && b.likedOnly
      ? "personal:liked"
      : (active?.id ?? b.id ?? "home");
  const tuning =
    b.home &&
    !b.id &&
    !b.preview &&
    !b.likedOnly &&
    !b.showcase &&
    (!b.order || b.order === "personal")
      ? (draft?.tuning ?? prefs.tuning)
      : undefined;
  const rawConfig =
    b.preview ??
    (b.home || (b.featured && !featured)
      ? {
          ...defaultHome,
          windowHours: b.likedOnly
            ? 0
            : (prefs.homeHours ?? (samples ? 0 : defaultHome.windowHours)),
          sources: prefs.platforms ?? base.sources,
          topics: prefs.paused ? [] : prefs.interests.slice(0, 8),
          weights: (tuning ?? defaults).weights,
          diversity: (tuning ?? defaults).diversity,
        }
      : active?.config);
  const c = rawConfig ? { ...rawConfig } : undefined;
  if (c && !b.preview && prefs.platforms)
    c.sources = c.sources.filter((s) => prefs.platforms!.includes(s));
  if (c && !b.preview && b.channel)
    c.sources = c.sources.filter((s) => s === b.channel);
  // A private change token, never a shared cache of ranked results. Evaluate
  // visibility before matching. Explicit windows outside the shared Home path recheck expiry.
  const syncVersion =
    c &&
    snapshot.feedback &&
    (!c.windowHours || (b.home && c.windowHours === defaultHome.windowHours))
      ? createHash("sha256")
          .update(
            JSON.stringify([
              person,
              scope,
              c,
              b.order ?? "personal",
              b.take ?? 60,
              b.channel ?? "",
              prefs,
              viewer,
              samples,
              algos,
              people,
              snapshot.coverage,
              snapshot.feedback,
              c.windowHours ? snapshot.week_edge : null,
              Math.floor(now / rankingWindow),
            ]),
          )
          .digest("hex")
      : undefined;
  if (syncVersion && b.ifVersion === syncVersion)
    return { unchanged: true, syncVersion };
  const versions =
    !b.showcase && active?.mine
      ? (
          await query(
            "select revision,config from versions where feed=$1 and revision<$2 order by revision desc limit 20",
            [active.id, active.revision],
          )
        ).rows.map((v) => ({ ...v, config: schema.parse(v.config) }))
      : [];
  const empty = {
    topicProviders: lookupSources(),
    syncVersion,
    day: Math.floor(Date.now() / 86_400_000),
    handle,
    storageHandle: viewer?.storageHandle ?? null,
    card: viewer?.card ?? null,
    friendRequests: viewer?.incoming ?? 0,
    friendUnread: viewer?.unread ?? 0,
    featured: featured?.id,
    people,
    versions,
    coverage,
    algos,
    prefs,
    history,
    samples,
    items: [],
  };
  // Public discovery is a projection of the shared corpus, never an ingestion job.
  if (b.directory && !b.showcase) {
    const version: string | null = snapshot.directory_version;
    let entries: Entry[] = (snapshot.entries ?? []).filter(
      (p: Entry) => !lowSignal(p.source, p.excerpt),
    );
    for (const entry of entries) {
      if (!allowedImage(entry.source, entry.thumbnail)) delete entry.thumbnail;
    }
    if (version && !samples) {
      if (prior?.version === version) entries = structuredClone(prior.entries);
      else if (Buffer.byteLength(JSON.stringify(entries)) <= 2 * 1024 * 1024)
        directory = {
          version,
          entries: structuredClone(entries),
          expires: now + rankingWindow,
        };
      if (!b.ideasOnly && warmHome && !handle && neutralReader(prefs)) {
        warmHome(async () => {
          try {
            await publicRanks(homeCorpus, now, undefined, true, vectors);
          } catch {
            // Best effort only. A reader can retry through normal retrieval.
          }
        });
      }
    }
    if (b.ideasOnly) {
      const eligible = recentExamples(entries, now, prefs.homeHours).filter(
        (e) => !prefs.platforms || prefs.platforms.includes(e.source),
      );
      const ideas = samples
        ? []
        : libraryTopics(eligible, algos, empty.day, prefs.muted).slice(0, 48);
      return { ...empty, entries: [], ideas, asOf: now };
    }
    if (!samples) {
      // A timeout checking older posts must not take down the landing page.
      try {
        await markAvailable(algos, entries, prefs, now, version);
      } catch (error) {
        if ((error as { code?: string }).code !== "57014") throw error;
      }
    }
    return { ...empty, entries, asOf: now };
  }
  // A collection is a private list of originals, never a ranked reader.
  // Keep feedback per feed for ranking and collapse duplicate likes here.
  if ((b.likedPosts || b.saved) && !b.preview) {
    const { rows } = await query(
      `with marks as (
        select post, bool_or(kind='liked') liked, bool_or(kind='saved') saved,
          max(updated) filter (where kind=$2) marked
        from reactions where person=$1 and kind in ('saved','liked') and scope<>'preview'
        group by post having bool_or(kind=$2)
      )
      select p.data,m.liked,m.saved from marks m join posts p on p.id=m.post
      left join runs r on r.id=p.run
      where not exists(select from removed where target=p.id)
        and (case when $3::boolean then p.run is null else ${verifiedReceipt} end)
      order by m.marked desc, p.id limit 1000`,
      [person, b.likedPosts ? "liked" : "saved", samples],
    );
    const items = rows.map(({ data, liked, saved }) => {
      if (liked) history.liked.push(data.id);
      if (saved) history.saved.push(data.id);
      return { post: data as Post };
    });
    const posts = items.map((item) => item.post);
    const network = postGraph(
      posts,
      samples ? undefined : await savedVectors(posts),
    );
    return { ...empty, items: layoutRows(items, network.links), ...network };
  }
  if (!c) return empty;
  // A preview represents the public recipe, independent of the viewer.
  const reactions =
    b.preview || snapshot.feedback?.[0] === 0
      ? { rows: [] }
      : await query(
          `select scope,kind,data,updated from reactions join posts on post=id where person=$1 and kind<>'opened' and (scope=$3 or kind='saved') and not exists(select from removed where target=id) and (run is null)=$2 order by updated desc,post,kind limit 1000`,
          [person, samples, scope],
        );
  const words = new Set<string>();
  for (const { kind, data, scope: origin } of reactions.rows as {
    scope: string;
    kind: "liked" | "saved" | "hidden" | "less";
    data: Post;
  }[]) {
    history[kind]!.push(data.id);
    if (
      origin !== scope ||
      prefs.paused ||
      b.preview ||
      (b.order && b.order !== "personal") ||
      !c?.weights[2]
    )
      continue;
    if (kind === "less") continue;
    if (kind !== "hidden" && history.authors.length < 30) {
      history.authors.push(data.creator);
      for (const t of topicKeys(data)) words.add(t);
    }
  }
  history.words = [...words];
  const originals = new Set<string>();
  if (b.likedOnly && b.home && !b.preview) {
    if (prefs.paused) return empty;
    const likes = await query(
      `select data from reactions join posts on post=id where person=$1 and kind='liked' and scope<>'preview' and (run is null)=$2 and not exists(select from removed where target=id) order by updated desc,post limit 50`,
      [person, samples],
    );
    for (const row of likes.rows) originals.add(row.data.id);
    c.topics = likedTopics(likes.rows.map((r) => r.data));
    if (!c.topics.length) return empty;
    c.strict = true;
  }

  const feedback =
    prefs.paused ||
    b.preview ||
    (b.order && b.order !== "personal") ||
    !c.weights[2]
      ? []
      : (reactions.rows.filter(
          (r) =>
            r.scope === scope && ["liked", "less", "saved"].includes(r.kind),
        ) as Feedback[]);
  // Never forward user-provided configuration to the shared cache.
  // Even a cache hit follows fresh visibility, follows and history checks.
  const shared =
    b.showcase ||
    ((!b.take || b.take === 60) &&
      !draft &&
      !b.preview &&
      !b.channel &&
      !b.likedOnly &&
      !b.featured &&
      (!b.order || b.order === "personal") &&
      neutralReader(prefs) &&
      !reactions.rows.length &&
      (b.home ? !b.id : active?.public))
      ? publicRanks(
          b.home && !b.showcase ? homeCorpus : corpus,
          now,
          b.showcase || !b.home ? active : undefined,
          false,
          vectors,
        )
      : undefined;
  const ranked = shared
    ? await shared
    : (
        await computeRanking(
          c,
          now,
          samples,
          {
            prefs: b.preview
              ? { interests: [], muted: [] }
              : prefs.paused
                ? { ...prefs, interests: [] }
                : draft
                  ? { ...prefs, influence: draft.influence }
                  : prefs,
            history,
            feedback,
            originals,
            order: b.order,
            tuning,
            preview: !!b.preview,
            scoresOnly,
            take: !b.preview && !b.showcase ? b.take : undefined,
            discovery:
              !!b.home &&
              !b.likedOnly &&
              !b.preview &&
              !b.id &&
              !prefs.paused &&
              // Keep focused searches on-topic, including empty results.
              !(
                c.topics.length &&
                (prefs.topicSearch ||
                  b.channel ||
                  (c.sources.length === 1 && !samples))
              ),
          },
          vectors,
        )
      ).result;
  const { items } = ranked;
  if (b.showcase)
    return {
      picks: items.slice(0, 3).map(({ post }) => ({
        id: post.id,
        source: post.source,
        author: post.community || post.author,
        text: (post.title || post.body).slice(0, 240),
        url: post.url,
      })),
      total: items.length,
      samples,
      revision: active!.revision,
    };
  return { ...empty, ...ranked };
}

async function setReaction(
  person: string,
  b: Extract<z.output<typeof request>, { op: "react" }>,
) {
  if (!b.on) {
    await query(
      "delete from reactions where person=$1 and post=$2 and kind=$3 and (scope=$4 or kind='saved' or (kind='liked' and $4='library' and scope<>'preview'))",
      [person, b.id, b.kind, b.scope],
    );
    return;
  }
  const insert = `insert into reactions(person,post,kind,scope)
    select $1,id,$3,$4 from posts where id=$2 and not exists(select from removed where target=id)
    on conflict do nothing`;
  const args = [person, b.id, b.kind, b.scope];
  if (b.kind === "liked" || b.kind === "less") {
    // The lock must precede the vote statement so a waiting writer sees
    // its predecessor's committed vote in a fresh READ COMMITTED snapshot.
    const client = await db.connect();
    try {
      await client.query("begin");
      await client.query(
        "select pg_advisory_xact_lock(hashtextextended($1,0))",
        [JSON.stringify([person, b.id, b.scope])],
      );
      await client.query(
        `with cleared as (delete from reactions where person=$1 and post=$2 and scope=$4 and kind=$5) ${insert}`,
        [...args, b.kind === "liked" ? "less" : "liked"],
      );
      await client.query("commit");
    } catch (e) {
      await client.query("rollback");
      throw e;
    } finally {
      client.release();
    }
  } else {
    // Bookmark and hide have no opposite vote to serialize.
    await query(insert, args);
  }
  await record(person, b.kind, b.scope);
}
