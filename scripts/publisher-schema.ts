import { publishers } from "../lib/web-sources";
import { publicFeeds, publicSources, publicReceipt } from "../lib/public-feeds";

// Install as schema owner. Keep the DB constraints and fetch allowlist in sync.
// No runtime or user input is used to construct this migration.
const quote = (s: string) => "'" + s.replaceAll("'", "''") + "'";
const endpoints = publicSources
  .flatMap((source) =>
    publicFeeds[source].urls.map(
      (url) => "(" + quote(source) + "," + quote(url) + ")",
    ),
  )
  .join(",\n");
export const publisherSchema = `
do $install$
declare
 ns text:=current_schema();
 signature text;
begin
 perform set_config('lock_timeout','2s',true);
 if exists(select from pg_namespace n, aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a
   where n.nspname=ns and a.grantee=0 and a.privilege_type='CREATE')
 then raise exception 'Unsafe schema'; end if;
 create index if not exists runs_public_checks on runs(source,created desc) where provider='public-feed';

 -- The background worker has no direct access to reader counters.
 create or replace function unfeed_publisher_window(site text, retry_at timestamptz)
 returns boolean language plpgsql security definer set search_path=pg_catalog,pg_temp as $visit$
 begin
  if site is null or site not in (${publishers.map((p) => quote(p.host)).join(",")})
    then raise exception 'Unknown publisher'; end if;
  if retry_at is null then
    insert into write_window(person,started,hits) values('publisher-visit:'||site,now(),1)
     on conflict(person) do update set started=now(),hits=1
     where write_window.started<now()-interval '10 seconds';
  else
    update write_window set started=greatest(started,least(retry_at,now()+interval '7 days'))
      where person='publisher-visit:'||site;
  end if;
  return found;
 end $visit$;
 create or replace function unfeed_claim_public(eligible text[], background boolean)
 returns table(ticket uuid,platform text,endpoint text,started timestamptz)
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $claim$
 begin
  if not pg_try_advisory_xact_lock(152307) then return; end if;
  if not background and not exists(select from runs where provider='public-feed' and status='completed')
  then return; end if;
  if not background and exists(select from runs where provider='public-feed' and created>now()-interval '1 minute')
  then return; end if;
  return query
  with feeds(name,address) as (values ${endpoints}),
  candidates as (
    select distinct on (name) name,address,last_check
    from feeds
    left join lateral (
      select max(created) last_check,max(created) filter(where query=address) last_url
      from runs where provider='public-feed' and source=name and created>now()-interval '1 day'
    ) recent on true
    where name=any(eligible) and (name<>'News' or not exists(select from write_window where person='publisher-visit:'||split_part(address,'/',3)
       and write_window.started>now()-interval '10 seconds')) and (last_check is null or last_check<=now()-interval '3 minutes')
    order by name,last_url nulls first, case when address='https://www.nasa.gov/feed/' then 0 else 1 end,address
  )
  insert into runs(id,slot,source,query,reserved,status,provider)
   select gen_random_uuid(),'public:'||name||':'||floor(extract(epoch from now())/180),
          name,address,0,'pending','public-feed'
   from candidates order by last_check nulls first,name
   limit case when background then 6 else 2 end
   on conflict(slot) do nothing returning id,source,query,created;
 end $claim$;

 create or replace function unfeed_finish_public(ticket uuid,proof text,items jsonb) returns int
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $finish$
 declare item jsonb; added int:=0; published_at timestamptz; sid text; platform text;
 begin
  if items is null or jsonb_typeof(items)<>'array' or jsonb_array_length(items)>8
    or pg_column_size(items)>24576 or (proof is null and items<>'[]'::jsonb)
    or (proof is not null and proof !~ '^feed:[a-f0-9]{64}$')
  then raise exception 'Invalid feed receipt'; end if;
  update runs set job=proof,charged=0,status=case when proof is null then 'failed' else 'completed' end
   where id=ticket and slot like 'public:%' and provider='public-feed'
     and reserved=0 and status='pending' and created>now()-interval '1 minute'
   returning source into platform;
  if not found then raise exception 'Invalid or expired feed ticket'; end if;
  if platform<>'News' and jsonb_array_length(items)>2 then raise exception 'Publisher limit exceeded'; end if;
  for item in select value from jsonb_array_elements(items) loop
    sid:=item->>'id';
    published_at:=(item->>'date')::timestamptz;
    if (length(sid) between 3 and 120 and length(item->>'url') between 12 and 2048
       and length(trim(item->>'author')) between 1 and 140
       and length(trim(item->>'title')) between 1 and 450
       and length(trim(item->>'creator')) between 1 and 150
       and item->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$'
       and published_at between now()-interval '7 days 1 minute' and now()+interval '5 minutes'
       and jsonb_typeof(item->'body')='string' and length(item->>'body')<=1800
       and (item->>'likes')::bigint between 0 and 9007199254740991
       and (platform='GitHub' or (item->>'body'='' and item->>'likes'='0'))
       and item=jsonb_build_object(
         'id',sid,'source',platform,'date',item->>'date','url',item->>'url',
         'title',item->>'title','author',item->>'author','creator',item->>'creator',
         'media',jsonb_build_object('kind',case when platform='GitHub' then 'repository' else 'article' end,'images','[]'::jsonb),
         'body',item->>'body','community','','views',0,'shares',0,'comments',0,'likes',(item->>'likes')::bigint)
       and exists(select from runs r cross join lateral (select sid id,platform source,item data) p
         where r.id=ticket and ${publicReceipt})
    ) is not true then raise exception 'Invalid publisher post'; end if;
    insert into posts(id,source,published,data,run)
     select sid,platform,published_at,item,ticket
     where not exists(select from removed where target=sid)
     on conflict(id) do nothing;
    if found then added:=added+1; end if;
  end loop;
  return added;
 end $finish$;

 foreach signature in array array['unfeed_publisher_window(text,timestamptz)','unfeed_claim_public(text[],boolean)','unfeed_finish_public(uuid,text,jsonb)'] loop
  execute format('alter function %I.%s set search_path=pg_catalog,%I,pg_temp',ns,signature,ns);
  execute format('revoke all on function %I.%s from public',ns,signature);
  if ns='public' then
   if exists(select from pg_roles where rolname='unfeed_web') then
    execute format('grant execute on function %I.%s to unfeed_web',ns,signature); end if;
   if exists(select from pg_roles where rolname='unfeed_worker') then
    execute format('grant execute on function %I.%s to unfeed_worker',ns,signature); end if;
   -- Some hosted workers have a separate restricted login instead of
   -- inheriting unfeed_worker. Never grant based on its name alone.
   if exists(select from pg_roles where rolname='unfeed_sync'
     and has_function_privilege(rolname,'public.unfeed_claim_videos()','execute')
     and has_table_privilege(rolname,'public.posts','insert')
     and not has_table_privilege(rolname,'public.accounts','select')) then
    execute format('grant execute on function %I.%s to unfeed_sync',ns,signature); end if;
  end if;
 end loop;
end $install$;`;
