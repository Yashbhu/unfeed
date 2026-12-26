import { feedVisible } from "./visibility";
import { listedCard } from "./profile-store";
import type { Card } from "./profile";
import { z } from "zod";
import type { PoolClient } from "pg";
import { db } from "./db";
import { AccountError } from "./account";

export const friendAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("discover"), enabled: z.boolean() }),
  z.object({
    action: z.enum([
      "request",
      "accept",
      "decline",
      "cancel",
      "remove",
      "block",
    ]),
    handle: z.string().trim().min(1).max(120),
  }),
]);
export type Action = z.infer<typeof friendAction>;
export const matchPage = z
  .object({
    filter: z.enum(["top", "algorithms", "interests"]),
    after: z
      .object({
        score: z.number().int().nonnegative().max(2147483647),
        handle: z.string().min(1).max(120),
      })
      .optional(),
  })
  .strict();
export type MatchPage = z.infer<typeof matchPage>;
export type FriendRow = {
  card?: Card | null;
  handle: string;
  state: "match" | "incoming" | "sent" | "friends";
  count: number;
  shared: { id: string; name: string }[];
  topics: string[];
  topicCount: number;
};
export type Roster = {
  enabled: boolean;
  hidden: boolean;
  hasFeeds: boolean;
  hasTopics: boolean;
  people: FriendRow[];
  next: MatchPage["after"] | null;
};
const pageSize = 5;
export const accountSummary = `select a.handle,
 (select h.handle from account_handles h where h.account=a.id and h.initial) as "storageHandle",
 case when card.account is not null then card.details||jsonb_build_object('photo',card.photo_id,'revision',card.revision) end card,
 (select count(*)::int from friend_links l join accounts other on other.id=l.sender
  where l.recipient=a.id and l.status='pending'
  and not exists(select from removed where target='@'||other.handle)) as incoming
 from accounts a left join profile_cards card on card.account=a.id where a.id::text=$1`;

// Matching is directional. Only the viewer can use their own private interests.
// Peers contribute public authorship and listed topics. Follows are visible
// only between two people who explicitly share them. Recheck on every invite.
const overlap = `
viewer as (
 select a.id,p.preferences as prefs, d.account is not null as sharing
 from accounts a left join profiles p on p.person=a.id::text
 left join friend_discovery d on d.account=a.id
 where a.id=$1::text::uuid and not exists(select from removed where target='@'||a.handle)
),
visible as (
 select a.id,a.handle, ${listedCard} card, coalesce(p.preferences->>'hideSuggestions','false')='true' hidden,
 case when p.preferences->>'listed'='true' then p.preferences->'publicTopics' end tags
 from accounts a left join profiles p on p.person=a.id::text
 left join profile_cards card on card.account=a.id where a.id<>$1::text::uuid
 and not exists(select from removed where target='@'||a.handle)
 and not exists(select from subscriptions s where s.mode='block' and
 ((s.person=$1 and s.curator=a.id) or (s.person=a.id::text and s.curator=$1::text::uuid)))
),
published as (
 select a.id,creator.id author,a.config->>'name' title,a.config->'topics' topics
 from algorithms a left join accounts creator on creator.id::text=a.owner
 where a.public
 and ${feedVisible("$1", "a", "creator")}
),
mine as (
 select p.* from published p where p.author=$1::text::uuid or
 exists(select from follows where person=$1 and algorithm=p.id)
),
common as (
 select id,title,author peer from mine where author is not null and author<>$1::text::uuid
 union
 select m.id,m.title,d.account from mine m join follows f on f.algorithm=m.id
 join friend_discovery d on d.account::text=f.person
 where (select sharing and coalesce(prefs->>'hideSuggestions','false')<>'true' from viewer)
 and not exists(select from subscriptions where person=f.person and curator=m.author and mode='block')
),
my_tags as (
 select distinct lower(btrim(regexp_replace(t.name,'[[:space:]]+',' ','g'))) tag
 from (
  select prefs->'interests' tags from viewer where coalesce(prefs->>'paused','false')<>'true'
  union all select prefs->'publicTopics' from viewer where prefs->>'listed'='true'
  union all select topics from mine
 ) source cross join lateral jsonb_array_elements_text(source.tags) t(name)
),
public_tags as (
 select id peer,tags from visible where tags is not null
 union all select author,topics from published where author is not null and author<>$1::text::uuid
),
interests as (
 select pt.peer,mt.tag,min(btrim(t.name)) label
 from public_tags pt cross join lateral jsonb_array_elements_text(pt.tags) t(name)
 join my_tags mt on mt.tag=lower(btrim(regexp_replace(t.name,'[[:space:]]+',' ','g')))
 where mt.tag<>'' group by pt.peer,mt.tag
)`;

const links = `pairs as (
 select case when sender=$1::text::uuid then recipient else sender end peer,
 case when status='pending' then case when sender=$1::text::uuid then 'sent' else 'incoming' end else status end state
 from friend_links where (sender=$1::text::uuid or recipient=$1::text::uuid)
 and (status<>'declined' or changed>now()-interval '7 days')
)`;

// Rank before limiting. The extra row signals another page. Keyset paging
// stays stable when someone higher up the list moves into Requests.
async function roster(person: string, page: MatchPage): Promise<Roster> {
  const result = await db.query(
    `with ${overlap},${links},
 feeds as (
  select peer,count(*)::int n,
   (array_agg(jsonb_build_object('id',id,'name',title) order by lower(title),id))[1:4] shared
  from common group by peer
 ),
 tags as (
  select peer,count(*)::int n,(array_agg(label order by tag))[1:6] topics
  from interests group by peer
 ),
 candidates as (
  select v.handle collate "C" as handle,v.card, coalesce(p.state,'match') state,
   coalesce(f.n,0) as count,coalesce(t.n,0) as "topicCount",
   coalesce(to_jsonb(f.shared),'[]'::jsonb) shared, coalesce(to_jsonb(t.topics),'[]'::jsonb) topics
  from visible v left join pairs p on p.peer=v.id
  left join feeds f on f.peer=v.id left join tags t on t.peer=v.id
  where p.state in ('friends','incoming','sent') or
   (p.state is null and not v.hidden and (f.n>0 or t.n>0))
 ),
 scored as (
  select c.*,case $2::text
    when 'algorithms' then count
    when 'interests' then "topicCount"
    else count*4+least("topicCount",12) end as score
  from candidates c where state='match'
 ),
 suggestions as (
  select * from scored where score>0 and
   ($3::int is null or score<$3 or (score=$3 and handle>$4::text))
  order by score desc,handle limit $5
 )
 select sharing as enabled, coalesce(prefs->>'hideSuggestions','false')='true' hidden,
  exists(select from mine) as "hasFeeds",exists(select from my_tags) as "hasTopics",
  coalesce((select jsonb_agg(c order by c.handle) from candidates c where state<>'match'),'[]'::jsonb) people,
  coalesce((select jsonb_agg(s order by s.score desc,s.handle) from suggestions s),'[]'::jsonb) picks
 from viewer`,
    [
      person,
      page.filter,
      page.after?.score ?? null,
      page.after?.handle ?? "",
      pageSize + 1,
    ],
  );
  const row = result.rows[0] as
    | (Omit<Roster, "next"> & { picks: (FriendRow & { score: number })[] })
    | undefined;
  if (!row) throw new AccountError("Sign in to use Friends.");
  const { picks, ...data } = row;
  const last = picks[pageSize - 1];
  const next =
    picks.length > pageSize ? { score: last.score, handle: last.handle } : null;
  return {
    ...data,
    next,
    people: [
      ...data.people,
      ...picks.slice(0, pageSize).map(({ score, ...p }) => p),
    ].map(({ card, ...row }) => (card ? { ...row, card } : row)),
  };
}
const missing = () =>
  new AccountError("This connection changed. Refresh Friends and try again.");
async function mutate(c: PoolClient, person: string, cmd: Action) {
  const target = cmd.action === "discover" ? null : cmd.handle;
  // Order the locks for reciprocal requests and opt-out races.
  const locked = await c.query(
    `select id::text,handle from accounts
 where (id=$1::uuid or handle=$2) and not exists(select from removed where target='@'||handle)
 order by id for update`,
    [person, target],
  );
  if (!locked.rows.some((row) => row.id === person))
    throw new AccountError("Sign in to use Friends.");
  if (cmd.action === "discover") {
    if (cmd.enabled)
      await c.query(
        "insert into friend_discovery(account) values($1) on conflict do nothing",
        [person],
      );
    else {
      await c.query("delete from friend_discovery where account=$1", [person]);
      await c.query(
        "delete from friend_links where (sender=$1 or recipient=$1) and status='pending'",
        [person],
      );
    }
    return;
  }
  const peer = locked.rows.find((row) => row.id !== person)?.id;
  if (!peer) throw missing();
  if (cmd.action === "block") {
    await c.query(
      "insert into subscriptions(person,curator,mode) values($1,$2,'block') on conflict(person,curator) do update set mode='block'",
      [person, peer],
    );
    await c.query(
      "delete from friend_links where (sender=$1 and recipient=$2) or (sender=$2 and recipient=$1)",
      [person, peer],
    );
    return;
  }
  if (cmd.action === "request") {
    const sent = await c.query(
      `with ${overlap}
   insert into friend_links(sender,recipient,status)
   select $1::text::uuid,v.id,'pending' from visible v
   where v.id=$2::uuid and not v.hidden and (exists(select from common where peer=v.id) or exists(select from interests where peer=v.id))
   and (select count(*) from friend_links where (sender=$1::text::uuid or recipient=$1::text::uuid) and status<>'declined') < 100
   and (select count(*) from friend_links where (sender=v.id or recipient=v.id) and status<>'declined') < 100
   on conflict (least(sender,recipient),greatest(sender,recipient)) do update
    set sender=excluded.sender,recipient=excluded.recipient,status='pending',changed=now()
    where friend_links.status='declined' and friend_links.changed<=now()-interval '7 days'`,
      [person, peer],
    );
    if (!sent.rowCount)
      throw new AccountError(
        "Request unavailable. Refresh your matches or check pending requests.",
      );
    return;
  }
  const clause =
    cmd.action === "accept" || cmd.action === "decline"
      ? `update friend_links set status='${cmd.action === "accept" ? "friends" : "declined"}',changed=now() where recipient=$1 and sender=$2 and status='pending'`
      : cmd.action === "cancel"
        ? "delete from friend_links where sender=$1 and recipient=$2 and status='pending'"
        : "delete from friend_links where ((sender=$1 and recipient=$2) or (sender=$2 and recipient=$1)) and status='friends'";
  const result = await c.query(clause, [person, peer]);
  if (!result.rowCount) throw missing();
}
export async function friends(
  person: string,
  action?: Action,
  page: MatchPage = { filter: "top" },
) {
  if (!z.uuid().safeParse(person).success)
    throw new AccountError("Sign in to use Friends.");
  if (action) {
    const client = await db.connect();
    try {
      await client.query("begin");
      await mutate(client, person, action);
      await client.query("commit");
    } catch (e) {
      await client.query("rollback");
      throw e;
    } finally {
      client.release();
    }
  }
  return roster(person, page);
}
