-- Apply as owner before switching the Unfeed build.
begin;

-- The lifetime of a room is one friendship, even if the pair reconnects later.
alter table friend_links add column if not exists room uuid not null default gen_random_uuid(),
  add column if not exists sender_topics text[] not null default '{}',
  add column if not exists recipient_topics text[] not null default '{}',
  add column if not exists sender_weights integer[],
  add column if not exists recipient_weights integer[],
  add column if not exists blend_revision int not null default 0,
  add column if not exists blend_updated timestamptz;
create unique index if not exists friend_room on friend_links(room);
create table if not exists friend_messages (
  seq bigint generated always as identity primary key,
  room uuid not null references friend_links(room) on delete cascade,
  author uuid not null references accounts(id) on delete cascade,
  nonce uuid not null,
  body text check (length(body) between 1 and 1200),
  sent timestamptz not null default clock_timestamp(),
  seen boolean not null default false,
  unique(room, author, nonce)
);
-- Old null-body events remain legible. Topic edits keep counts, never a
-- second copy of withdrawn terms. Post previews are resolved on read.
alter table friend_messages
  add column if not exists post_id text,
  add column if not exists reply_to bigint,
  add column if not exists topic_count smallint check(topic_count between 0 and 4);
create index if not exists friend_picks on friend_messages(room,author,seq desc)
  where post_id is not null;
create index if not exists friend_history on friend_messages(room,seq desc);
create index if not exists friend_unread on friend_messages(room,author) where not seen;

do $migrate$ begin
if exists(select from pg_roles where rolname='unfeed_web') then
grant select,insert on friend_messages to unfeed_web;
grant update(seen) on friend_messages to unfeed_web;
end if;
end $migrate$;
commit;
