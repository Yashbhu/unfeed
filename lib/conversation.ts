import { z } from "zod";
import { db } from "./db";
import { AccountError } from "./account";
import { base, schema, type Algo } from "./model";
import { verifiedReceipt } from "./provenance";

const cursor = z.number().int().positive().safe();
export const conversationRequest = z
  .object({
    op: z.literal("conversation"),
    handle: z.string().trim().min(1).max(120),
    room: z.uuid().optional(),
    before: cursor.optional(),
    after: cursor.optional(),
    seen: cursor.optional(),
    change: z
      .discriminatedUnion("kind", [
        z
          .object({
            kind: z.literal("text"),
            nonce: z.uuid(),
            room: z.uuid(),
            body: z.string().trim().min(1).max(1200),
            replyTo: cursor.optional(),
            postId: z.string().trim().min(1).max(512).optional(),
          })
          .strict(),
        z
          .object({
            kind: z.literal("topics"),
            nonce: z.uuid(),
            room: z.uuid(),
            topics: schema.shape.topics.max(4),
            weights: schema.shape.weights
              .refine(
                (values) =>
                  values.reduce((sum, value) => sum + value, 0) === 100,
              )
              .optional(),
            note: z.string().trim().min(1).max(280).optional(),
            revision: z.number().int().nonnegative(),
          })
          .strict(),
      ])
      .optional(),
  })
  .strict();

export type ConversationRequest = z.infer<typeof conversationRequest>;
export type SharedPost = {
  id: string;
  source: string;
  title: string;
  url: string;
  sample?: boolean;
};
export type Quote = { id: number; mine: boolean; body: string | null };
export type BlendPick = Quote & { post: SharedPost };
export type Message = {
  id: number;
  mine: boolean;
  body: string | null;
  sent: string;
  topicCount: number | null;
  reply: Quote | null;
  post: SharedPost | null;
  unavailable: boolean;
};
export type Conversation = {
  room: string;
  weights: Algo["config"]["weights"];
  mine: string[];
  theirs: string[];
  revision: number;
  feed: string | null;
  messages: Message[];
  more: boolean;
  readCount: number;
};
type Pair = {
  room: string;
  handle: string;
  first: boolean;
  sender_topics: string[];
  recipient_topics: string[];
  weights: Conversation["weights"] | null;
  blend_revision: number;
  blend_updated: Date | null;
};

const pair = `select l.room, peer.handle,l.sender=me.id as first,l.sender_topics,l.recipient_topics,
    case when l.sender=me.id then l.sender_weights else l.recipient_weights end weights,
    l.blend_revision,l.blend_updated
  from accounts me join friend_links l on me.id in (l.sender,l.recipient)
  join accounts peer on peer.id=case when me.id=l.sender then l.recipient else l.sender end
  where me.id=$1::uuid and l.status='friends'
  and not exists(select from removed where target in ('@'||me.handle,'@'||peer.handle,'blend-'||l.room))
  and not exists(select from subscriptions s where s.mode='block' and
     ((s.person=me.id::text and s.curator=peer.id) or (s.person=peer.id::text and s.curator=me.id)))`;

function distinct(values: string[]) {
  const unique = new Map<string, string>();
  for (const value of values) {
    const clean = value.replace(/\s+/g, " ").trim();
    const key = clean.toLowerCase();
    if (!unique.has(key)) unique.set(key, clean);
  }
  return [...unique.values()];
}

function blendedTopics(link: Pair) {
  // Alternate contributors, preserving each person's order and equal topic budget.
  return distinct(
    Array.from({ length: 4 }, (_, i) => [
      link.sender_topics[i],
      link.recipient_topics[i],
    ])
      .flat()
      .filter(Boolean),
  );
}

const denied = () =>
  new AccountError(
    "Chat unavailable. Refresh Friends to check the connection.",
  );
const limit = 40;

// Use the reader's receipt policy, including the isolated fixture library.
// Never accept an author, title or link supplied by the sender.
const available = `p.id=p.data->>'id' and p.data->>'url' like 'https://%'
  and not exists(select from removed where target=p.id)
  and ((p.run is null and not exists(select from posts where run is not null))
    or (${verifiedReceipt}))`;
const preview = `json_build_object('id',p.id,'source',p.source,'url',p.data->>'url',
  'sample',p.run is null,'title',left(coalesce(nullif(p.data->>'title',''),p.data->>'body',''),150))`;
const sharedPost = `select ${preview} as post from posts p left join runs r on r.id=p.run
  where p.id=m.post_id and ${available} limit 1`;

export async function conversation(
  person: string,
  input: ConversationRequest,
): Promise<Conversation> {
  if (!z.uuid().safeParse(person).success) throw denied();
  const { handle, before, after, seen, change } = input;
  if (before && (after || change || seen))
    throw new AccountError("Choose one chat page.");
  const client = await db.connect();
  try {
    await client.query("begin");
    const {
      rows: [link],
    } = await client.query<Pair>(
      pair +
        " and peer.handle=$2" +
        (change ? " for update of l" : " for share of l"),
      [person, handle],
    );
    if (
      !link ||
      (input.room && link.room !== input.room) ||
      (change && link.room !== change.room)
    )
      throw denied();
    const ownTopics = link.first ? "sender_topics" : "recipient_topics";
    const ownWeights = link.first ? "sender_weights" : "recipient_weights";
    const topics =
      change?.kind === "topics" ? distinct(change.topics) : undefined;
    // A private adjustment must not create a message or change the other
    // participant's ranking. The row lock and revision also cover retries.
    if (
      change?.kind === "topics" &&
      change.weights &&
      !change.note &&
      JSON.stringify(link[ownTopics]) === JSON.stringify(topics)
    ) {
      if (!blendedTopics(link).length)
        throw new AccountError("Add a topic first.");
      if (
        JSON.stringify(link.weights ?? base.weights) !==
        JSON.stringify(change.weights)
      ) {
        if (change.revision !== link.blend_revision)
          throw new AccountError(
            "Blend changed. Check your settings and save again.",
          );
        await client.query(
          `update friend_links set ${ownWeights}=$2::integer[],blend_revision=blend_revision+1,
             blend_updated=now() where room=$1`,
          [link.room, change.weights],
        );
        link.weights = change.weights;
        link.blend_revision++;
      }
    } else if (change) {
      const text = change.kind === "text" ? change : undefined;
      const inserted = await client.query(
        `insert into friend_messages(room,author,nonce,body,reply_to,post_id,topic_count)
         values($1,$2,$3,$4,$5,$6,$7)
         on conflict(room,author,nonce) do nothing returning seq`,
        [
          link.room,
          person,
          change.nonce,
          change.kind === "text" ? change.body : (change.note ?? null),
          text?.replyTo,
          text?.postId,
          topics?.length,
        ],
      );
      if (inserted.rowCount && text?.replyTo) {
        const parent = await client.query(
          "select 1 from friend_messages where seq=$1 and room=$2 and seq<$3",
          [text.replyTo, link.room, inserted.rows[0].seq],
        );
        if (!parent.rowCount)
          throw new AccountError("That message isn’t in this chat.");
      }
      if (inserted.rowCount && text?.postId) {
        if (!blendedTopics(link).length)
          throw new AccountError("Add a topic before sending a pick.");
        const post = await client.query(
          `select 1 from posts p left join runs r on r.id=p.run where p.id=$1 and ${available}`,
          [text.postId],
        );
        if (!post.rowCount)
          throw new AccountError("That post is no longer available.");
      }
      if (change.kind === "topics" && inserted.rowCount && topics) {
        if (change.revision !== link.blend_revision)
          throw new AccountError(
            "The blend changed. Check both picks and save again.",
          );
        if (JSON.stringify(link[ownTopics]) === JSON.stringify(topics))
          throw new AccountError("Change your picks before saving.");
        await client.query(
          `update friend_links set ${ownTopics}=$2::text[], ${ownWeights}=$3::integer[], blend_revision=blend_revision+1,
          blend_updated=now() where room=$1`,
          [link.room, topics, change.weights ?? link.weights],
        );
        link[ownTopics] = topics;
        link.weights = change.weights ?? link.weights;
        link.blend_revision++;
      }
    }
    const read = seen
      ? await client.query(
          "update friend_messages set seen=true where room=$1 and author<>$2 and not seen and seq<=$3",
          [link.room, person, seen],
        )
      : undefined;
    const { rows } = await client.query<Message>(
      `with page as materialized (
         select * from friend_messages where room=$1 and seq ${after ? ">" : "<"} $3::bigint
         order by seq ${after ? "asc" : "desc"} limit $4
       )
       select m.seq::float8 id,m.author=$2 as mine,m.body,m.sent,m.topic_count as "topicCount",
         case when q.seq is not null then json_build_object(
           'id',q.seq,'mine',q.author=$2,'body',left(q.body,150)) end as reply,
         item.post,m.post_id is not null and item.post is null as unavailable
       from page m left join friend_messages q on q.room=m.room and q.seq=m.reply_to
       left join lateral (${sharedPost}) item on m.post_id is not null
       order by m.seq ${after ? "asc" : "desc"}`,
      [
        link.room,
        person,
        after ?? before ?? Number.MAX_SAFE_INTEGER,
        limit + 1,
      ],
    );
    await client.query("commit");
    const messages = rows.slice(0, limit);
    return {
      room: link.room,
      weights: link.weights ?? base.weights,
      revision: link.blend_revision,
      mine: link.first ? link.sender_topics : link.recipient_topics,
      theirs: link.first ? link.recipient_topics : link.sender_topics,
      feed: blendedTopics(link).length ? "blend-" + link.room : null,
      messages: after ? messages : messages.reverse(),
      more: rows.length > limit,
      readCount: read?.rowCount ?? 0,
    };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

// A private virtual feed is resolved only when a participant opens its own URL.
// No algorithm owner, public listing, background sync or provider request.
export async function readBlend(
  person: string,
  id: string,
): Promise<Algo | undefined> {
  const room = id.slice("blend-".length);
  if (!z.uuid().safeParse(person).success || !z.uuid().safeParse(room).success)
    return;
  const {
    rows: [link],
  } = await db.query<Pair & { picks: BlendPick[] }>(
    `with link as (${pair} and l.room=$2::uuid)
     select link.*,array(
       select json_build_object('id',m.seq,'mine',m.author=$1,
         'body',left(m.body,160),'post',item.post)
       from friend_links f
       cross join lateral (values(f.sender),(f.recipient)) person(id)
       cross join lateral (
         select seq,author,body,post_id from friend_messages
         where room=f.room and author=person.id and post_id is not null
         order by seq desc limit 1
       ) m
       cross join lateral (${sharedPost}) item
       where f.room=link.room
       order by m.author=$1
     ) picks from link`,
    [person, room],
  );
  if (!link) return;
  const topics = blendedTopics(link);
  if (!topics.length) return;
  return {
    id,
    blendWith: link.handle,
    blendTopics: {
      mine: link.first ? link.sender_topics : link.recipient_topics,
      theirs: link.first ? link.recipient_topics : link.sender_topics,
    },
    picks: link.picks,
    mine: false,
    public: false,
    following: false,
    followers: 0,
    collection: false,
    curator: null,
    parent: null,
    revision: link.blend_revision,
    updatedAt: link.blend_updated?.getTime() ?? 0,
    config: schema.parse({
      ...base,
      weights: link.weights ?? base.weights,
      name: "Blend with @" + link.handle,
      description: topics.join(" · ").slice(0, 160),
      topics,
      topicSearch: false,
    }),
  };
}
