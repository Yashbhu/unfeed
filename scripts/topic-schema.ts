import { choices, coveredRows } from "../lib/topic-coverage";
import { topicReceipt } from "../lib/topic-receipt";

// A signed-in reader can claim a small number of searches for their saved
// selections. The restricted web role never gets INSERT on runs or posts.
// All interpolations below are fixed application SQL, never request text.
export const topicSchema = `
do $install$
declare ns text:=current_schema(); signature text;
begin
 perform set_config('lock_timeout','2s',true);
 if exists(select from pg_namespace n, aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a
   where n.nspname=ns and a.grantee=0 and a.privilege_type='CREATE')
 then raise exception 'Unsafe schema'; end if;
 create index if not exists topic_checks on runs(source,query,created desc) where provider='topic-search';

 create or replace function unfeed_topic_claim(viewer text,scope_key text,eligible text[],target_count int)
 returns table(ticket uuid,network text,keyword text,remaining int)
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $claim$
 declare job record; quota int; n int:=0; audit text;
 begin
  if viewer is null or scope_key is null or target_count is null or target_count not between 1 and 12
    or cardinality(eligible) not between 1 and 8
    or not exists(select from accounts where id::text=viewer)
    or (exists(select from posts) and not exists(select from posts where run is not null))
  then return; end if;
  if not pg_try_advisory_xact_lock(152318) then return; end if;
  audit:='free-search:'||viewer;
  select coalesce((select 12-hits from write_window where person=audit and started>now()-interval '10 minutes'),12) into quota;
  if quota<=0 then return;end if;
  for job in
   with eligible_topics as materialized (
    select c.platform,c.term,'q:'||encode(sha256(convert_to(c.term,'UTF8')),'hex') digest,
      case when c.scope='home' then coalesce((prefs.preferences->>'homeHours')::int,168)
        else coalesce((recipe.config->>'windowHours')::int,168) end age,
      case when c.scope='home' then prefs.preferences->'interests' else recipe.config->'topics' end terms
    from (${choices}) c
    left join profiles prefs on prefs.person=c.person
    left join algorithms recipe on c.scope='feed-'||recipe.id and recipe.owner=c.person
    where c.person=viewer and c.scope=scope_key
     and (case when c.scope='home' then prefs.preferences else recipe.config end)->>'topicSearch'='true'
     and c.platform=any(eligible)
     and c.platform in ('Instagram','Pinterest','Threads','YouTube','GitHub','Hacker News','Medium','Google News')
     and length(c.term) between 2 and 48 and c.term ~ '^[[:alpha:]][[:alnum:]]*([ -][[:alnum:]]+){0,4}$' and c.term !~ '[0-9]{4}'
   ), gaps as (
     select c.*, target_count-${coveredRows("c.platform", "c.term", "target_count", "(c.age=0 or p.published>=now()-c.age*interval '1 hour')")} wanted
     from eligible_topics c
     where not exists(select from runs where provider='topic-search' and source=c.platform and query=c.digest
      and created>now()-case when status='failed' then interval '15 minutes' else interval '4 hours' end)
   ) select *,row_number() over(partition by platform order by strpos(lower(terms::text),term),term) as position
     from gaps where wanted>0 order by position,array_position(eligible,platform),term
  loop
   exit when n>=least(quota,8);
   if job.position>2 or (select count(*) from runs where provider='topic-search' and source=job.platform and created>now()-interval '1 minute')>=5
     or (select count(*) from runs where provider='topic-search' and source=job.platform and created>now()-interval '24 hours')>=(case when job.platform='YouTube' then 80 else 240 end)
   then continue; end if;
   if job.platform='Instagram' and not exists(select from runs where provider='topic-search' and source='Instagram' and query=job.digest and created>now()-interval '7 days')
     and (select count(distinct query) from runs where provider='topic-search' and source='Instagram' and created>now()-interval '7 days')>=30 then continue;end if;
   ticket:=gen_random_uuid();network:=job.platform;keyword:=job.term;remaining:=job.wanted;
   insert into runs(id,slot,source,query,reserved,status,provider) values(ticket,'topic:'||ticket::text,network,job.digest,0,'pending','topic-search');
   n:=n+1; return next;
  end loop;
  if n>0 then
   insert into write_window values(audit,now(),n) on conflict(person) do update set
    started=case when write_window.started<=now()-interval '10 minutes' then now() else write_window.started end,
    hits=12-quota+n;
  end if;
 end $claim$;

 create or replace function unfeed_topic_finish(ticket uuid,proof text,items jsonb) returns int
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $finish$
 declare item jsonb; added int:=0; published_at timestamptz; sid text; platform text;
 begin
  if items is null or jsonb_typeof(items)<>'array' or jsonb_array_length(items)>12
    or pg_column_size(items)>120000 or (proof is null and items<>'[]'::jsonb)
    or (proof is not null and proof !~ '^topic:[a-f0-9]{64}$')
  then raise exception 'Invalid topic receipt'; end if;
  update runs set job=proof,charged=0,status=case when proof is null then 'failed' else 'completed' end
   where id=ticket and slot='topic:'||ticket::text and provider='topic-search'
     and reserved=0 and status='pending' and created>now()-interval '1 minute'
   returning source into platform;
  if not found then raise exception 'Invalid or expired topic ticket'; end if;
  for item in select value from jsonb_array_elements(items) loop
    sid:=item->>'id';
    published_at:=(item->>'date')::timestamptz;
    if (length(sid) between 3 and 120 and length(item->>'url') between 12 and 2048
       and length(trim(item->>'author')) between 1 and 140
       and length(trim(item->>'creator')) between 1 and 150
       and item->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$'
       and published_at between now()-interval '7 days 1 minute' and now()+interval '5 minutes'
       and jsonb_typeof(item->'body')='string' and length(item->>'body')<=1800
       and jsonb_typeof(item->'title')='string' and length(item->>'title')<=450
       and length(trim((item->>'title')||(item->>'body')))>0
       and jsonb_typeof(item->'community')='string'
       and (item->>'likes')::bigint between 0 and 9007199254740991
       and (item->>'comments')::bigint between 0 and 9007199254740991
       and item->>'shares'='0' and item->>'views'='0'
       and (not(item?'dateBasis') or (platform='Pinterest' and item->>'dateBasis'='discovered'))
       and item-array['dateBasis','id','source','date','url','title','author','creator','body','community','views','shares','comments','likes','media']='{}'::jsonb
       and (not(item?'media') or (jsonb_typeof(item->'media'->'images')='array' and jsonb_array_length(item->'media'->'images')<=4
          and not exists(select from jsonb_array_elements_text(item->'media'->'images') x(url)
             where x.url !~ '^https://[a-zA-Z0-9.-]+[.](pinimg[.]com|cdninstagram[.]com|fbcdn[.]net|ytimg[.]com)/')))
       and exists(select from runs r cross join lateral (select sid id,platform source,item data) p
         where r.id=ticket and ${topicReceipt})
    ) is not true then raise exception 'Invalid topic post'; end if;
    insert into posts(id,source,published,data,run)
     select sid,platform,published_at,item,ticket
     where not exists(select from removed where target=sid)
     on conflict(id) do nothing;
    if found then added:=added+1; end if;
  end loop;
  return added;
 end $finish$;
 foreach signature in array array['unfeed_topic_claim(text,text,text[],integer)','unfeed_topic_finish(uuid,text,jsonb)'] loop
  execute format('alter function %I.%s set search_path=pg_catalog,%I,pg_temp',ns,signature,ns);
  execute format('revoke all on function %I.%s from public',ns,signature);
  if ns='public' and exists(select from pg_roles where rolname='unfeed_web') then
    execute format('grant execute on function %I.%s to unfeed_web',ns,signature);
  end if;
 end loop;
end $install$;`;
