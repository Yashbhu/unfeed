create table if not exists runs(
 id uuid primary key, slot text unique not null, source text not null, query text not null,
 reserved int not null check(reserved>=0), charged numeric, status text not null, job text, created timestamptz default now());
create table if not exists posts(
 id text primary key, source text not null, published timestamptz not null, data jsonb not null,
 run uuid references runs, fetched timestamptz default now(),
 document tsvector generated always as (to_tsvector('simple', (data->>'title')||' '||(data->>'body')||' '||(data->>'community')||' '||(data->>'author'))) stored);
create index if not exists documents on posts using gin(document);
create index if not exists recent on posts(source,published desc);
create table if not exists algorithms(
 id text primary key, owner text not null, config jsonb not null, public boolean not null default false,
 parent text references algorithms, revision int default 1, updated timestamptz default now());
create table if not exists follows(person text, algorithm text references algorithms, primary key(person,algorithm));
create table if not exists reactions(person text, post text references posts, kind text, updated timestamptz default now(),primary key(person,post,kind));
create table if not exists profiles(person text primary key, preferences jsonb not null);
create index if not exists posts_creator on posts ((data->>'creator'),published desc);
create index if not exists follows_counts on follows(algorithm);
create index if not exists reactions_history on reactions(person,updated desc);
create table if not exists write_window(person text primary key,started timestamptz not null, hits integer not null);
create table if not exists versions(feed text references algorithms on delete cascade,revision int,config jsonb not null,created timestamptz default now(),primary key(feed,revision));
create or replace function archive_algorithm() returns trigger language plpgsql as $$
begin
insert into versions(feed,revision,config) values (new.id,new.revision,new.config) on conflict do nothing;
return new;
end $$;
create or replace trigger archive_version after insert or update on algorithms for each row execute function archive_algorithm();
insert into versions(feed,revision,config) select id,revision,config from algorithms on conflict do nothing;
create table if not exists reports(person text,target text,reason text,created timestamptz default now(),primary key(person,target));
create table if not exists removed(target text primary key,created timestamptz default now());
create table if not exists accounts(id uuid primary key, handle text unique not null, salt bytea not null, verifier bytea not null, created timestamptz default now());
create table if not exists sessions(digest text primary key, account uuid references accounts on delete cascade, expires timestamptz not null);
-- One server-owned crop per account. Only the current random photo ID resolves.
create table if not exists profile_cards (
  account uuid primary key references accounts on delete cascade,
  revision uuid not null, details jsonb not null, photo_id uuid unique, photo bytea,
  check ((photo is null)=(photo_id is null)),
  check (octet_length(photo)<=262144)
);

create index if not exists session_expiry on sessions(expires);
create table if not exists auth_limits(bucket text primary key, attempts int not null, until_time timestamptz not null);
create index if not exists auth_limits_expiry on auth_limits(until_time);
create index if not exists write_window_expiry on write_window(started);
alter table reactions add column if not exists scope text not null default 'home';
do $$ begin
 if not exists(select from pg_constraint where conrelid='reactions'::regclass and conname='scoped_reaction') then
 alter table reactions drop constraint reactions_pkey;
 alter table reactions add constraint scoped_reaction primary key(person,post,kind,scope);
 end if;
end $$;
create table if not exists metrics(reader text,day date default (now() at time zone 'utc')::date,event text,feed text default '',primary key(reader,day,event,feed));
create table if not exists subscriptions(person text,curator uuid references accounts on delete cascade,mode text check(mode in ('follow','block')),primary key(person,curator));
alter table runs add column if not exists provider text not null default 'mindcase';
delete from reactions a using reactions b where a.kind='saved' and b.kind='saved' and a.person=b.person and a.post=b.post and (a.updated,a.scope)<(b.updated,b.scope);
create unique index if not exists unique_bookmark on reactions(person,post) where kind='saved';

-- Shared extension, including when running in an isolated test schema.
create schema if not exists unfeed_vectors;
create extension if not exists cube with schema unfeed_vectors;
create or replace function feed_embedding(words tsvector) returns unfeed_vectors.cube
language plpgsql immutable strict as $$
declare
 v float8[] := array_fill(0::float8,array[96]);
 token text; slot int; length2 float8 := 0;
begin
 foreach token in array tsvector_to_array(words) loop
   if char_length(token) between 3 and 40 and token not in
     ('the','with','this','for','are','that','and','was','you','from','have','your','our','not','https','www','com','but','what','they','how','just','all','can','out','new','now','has','about') then
     slot := 1 + (get_byte(decode(md5(token),'hex'),0)*256+get_byte(decode(md5(token),'hex'),1))%96;
     length2 := length2 + 2*v[slot]+1;
     v[slot] := v[slot]+1;
   end if;
 end loop;
 return unfeed_vectors.cube(array(select x/sqrt(greatest(length2,1)) from unnest(v) x));
end $$;
alter table posts add column if not exists embedding unfeed_vectors.cube generated always as
 (feed_embedding(to_tsvector('english',coalesce(data->>'title','')||' '||left(coalesce(data->>'body',''),1800)||' '||coalesce(data->>'community','')))) stored;
create index if not exists posts_vector on posts using gist(embedding);

-- Managed sign-in is separate from local handle/password credentials.
create table if not exists clerk_accounts(
  issuer text not null, subject text not null,
  account uuid unique not null references accounts on delete cascade,
  primary key(issuer,subject)
);
create table if not exists clerk_flows(
  state_hash text primary key, browser_hash text not null, verifier text not null,
  nonce text not null, adopt boolean not null, expires timestamptz not null
);
create index if not exists clerk_expiry on clerk_flows(expires);
create index if not exists scoped_history on reactions(person,scope,updated desc);

-- Keep image bytes out of every feed payload. Versions reference stable image ids.
create table if not exists feed_covers (
 id uuid primary key, person text not null, content bytea not null
   check(octet_length(content) between 1 and 524288),
 created timestamptz not null default now()
);
create index if not exists covers_created on feed_covers(created);
create index if not exists covers_owner on feed_covers(person);
create index if not exists algorithms_cover on algorithms ((config->>'cover'));
create index if not exists version_cover on versions ((config->>'cover'));

-- Keep old links working when a topic rotates out of Discover.
alter table algorithms add column if not exists catalog_rank integer;

-- Friends. Match discovery is separate from the public People directory.
create table if not exists friend_discovery (
 account uuid primary key references accounts(id) on delete cascade
);
create table if not exists friend_links (
 sender uuid not null references accounts(id) on delete cascade,
 recipient uuid not null references accounts(id) on delete cascade,
 status text not null check(status in ('pending','friends','declined')),
 changed timestamptz not null default now(),
 check(sender<>recipient),
 primary key(sender,recipient)
);
create unique index if not exists friend_pair on friend_links(least(sender,recipient),greatest(sender,recipient));
create index if not exists friend_inbox on friend_links(recipient,status);


-- BEGIN handles
-- Keep each handle bound to one account, including after a rename. The
-- initial handle also keeps the original browser draft keys working.
create table if not exists account_handles (
  handle text primary key,
  account uuid not null references accounts(id) on delete cascade,
  initial boolean not null
);
create unique index if not exists account_initial_handle on account_handles(account) where initial;
create or replace function unfeed_claim_handle() returns trigger
language plpgsql set search_path from current as $claim$
begin
  insert into account_handles(handle, account, initial)
    values(lower(new.handle),new.id,tg_op='INSERT')
    on conflict(handle) do nothing;
  if not found and not exists(
    select from account_handles where handle=lower(new.handle) and account=new.id
  ) then
    raise unique_violation using constraint='account_handles_pkey', message='Handle unavailable';
  end if;
  return null;
end $claim$;
create or replace trigger claim_account_handle after insert or update of handle on accounts
for each row execute function unfeed_claim_handle();
insert into account_handles(handle,account,initial)
  select lower(a.handle),a.id,true from accounts a
  where not exists(select from account_handles h where h.account=a.id and h.initial)
  on conflict(handle) do nothing;
-- END handles

-- BEGIN friend chat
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
-- END friend chat
