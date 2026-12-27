import { topicProviders } from "../lib/direct-sources";
import { contentWords } from "../lib/search-document";
import { searchable } from "../lib/web-sources";
import { channelSubscriptions } from "../lib/channels";
import { verifiedReceipt } from "../lib/provenance";
import { normalTerm, coveredRows, videoTextMatch } from "../lib/topic-coverage";
import { topicReceipt } from "../lib/topic-receipt";

// Prefer channels with verified historical matches. Editorial subscriptions
// bootstrap topics without prior imports. Never read URLs from the caller.
const subscriptions = JSON.stringify(channelSubscriptions).replaceAll(
  "'",
  "''",
);
const videoChannels = `array(
  select '@'||cid from (
    select cid, max(seen) as recent from (
      select p.data->>'creator' as cid, p.published as seen
      from posts p join runs r on r.id=p.run
      where p.source='YouTube' and ${videoTextMatch("t.term")}
       and p.data->>'creator' ~ '^UC[A-Za-z0-9_-]{22}$'
       and ${verifiedReceipt} and not exists(select from removed where target=p.id)
      union all
      select key, null::timestamptz from jsonb_each('${subscriptions}'::jsonb) where value ? t.term
    ) pool group by cid
  ) ranked order by recent desc nulls last,cid limit (case when advancing then 12 else 2 end)
)`;

// A signed-in reader can claim a small number of searches for saved selections
// or one explicitly submitted Discover term. The restricted web role never gets INSERT on runs or posts.
// All interpolations below are fixed application SQL, never request text.
export const topicSchema = `
do $install$
declare ns text:=current_schema(); signature text;
begin
 perform set_config('lock_timeout','2s',true);
 if exists(select from pg_namespace n, aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a
   where n.nspname=ns and a.grantee=0 and a.privilege_type='CREATE')
 then raise exception 'Unsafe schema'; end if;
 create index if not exists post_words on posts using gin ((${contentWords("data")}));
 create index if not exists topic_imports on posts(run) where run is not null;
 create index if not exists topic_checks on runs(source,query,created desc) where provider='topic-search';

 create index if not exists topic_quotas on runs(source,created desc) where provider='topic-search';
 -- Short-lived provider cursors belong to the shared query, not the reader.
 create table if not exists topic_pages(
  platform text, digest text, pointer text not null, expires timestamptz not null,
  depth int not null, primary key(platform,digest));
 revoke all on topic_pages from public;
 create or replace function unfeed_claim_internal(viewer text,scope_key text,eligible text[],target_count int,advancing boolean,approved text[])
 returns table(ticket uuid,network text,keyword text,remaining int,page_cursor text)
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $claim$
 declare job record; quota int; n int:=0; audit text;
 begin
  if (approved is null and (viewer is null or scope_key is null or not exists(select from accounts where id::text=viewer)))
    or (approved is not null and (viewer is not null or cardinality(approved) not between 1 and 8))
    or target_count is null or target_count not between 1 and 100 or advancing is null
    or cardinality(eligible) not between 1 and ${topicProviders.length}
    or (exists(select from posts) and not exists(select from posts where run is not null))
  then return; end if;
  perform pg_advisory_xact_lock(152318);
  if (select count(*) from runs where provider='topic-search' and created>now()-interval '1 minute')>=40 then return; end if;
  audit:='free-search:'||coalesce(viewer,'public-worker');
  select coalesce((select 12-hits from write_window where person=audit and started>now()-interval '10 minutes'),12) into quota;
  if approved is not null then quota:=10; end if;
  if quota<=0 then return;end if;
  delete from topic_pages where expires<=now();
  for job in
   with selection as (
    select p.preferences prefs, case
      when scope_key='home' then p.preferences
      -- An explicit, single-use search shares the same quotas and digest as
      -- saved topics. Never persist it as an interest or advance its cursor.
      when left(scope_key,5)='once:' and not advancing and target_count=25
       and p.preferences->>'topicSearch' is distinct from 'false'
       then jsonb_build_object('topicSearch',true,'topics',jsonb_build_array(substr(scope_key,6)))
      else a.config end opts
    from (select viewer who) v left join profiles p on p.person=v.who
    left join algorithms a on scope_key='feed-'||a.id and a.owner=v.who
    where approved is null and p.preferences->>'paused' is distinct from 'true'
     and not exists(select from removed where target=a.id)
    union all
    select '{}'::jsonb,jsonb_build_object('topicSearch',true,'topics',to_jsonb(approved)) where approved is not null
   ), eligible_topics as materialized (
    select distinct platform,term,ord,desk, 'q:'||encode(sha256(convert_to(term||desk,'UTF8')),'hex') digest,
      coalesce((opts->>'homeHours')::int,(opts->>'windowHours')::int,168) age
    from selection
    cross join lateral jsonb_array_elements_text(coalesce(opts->'interests',opts->'topics')) with ordinality as raw(word,ord)
    cross join lateral (select ${normalTerm("word")} term) t
    cross join unnest(eligible) as source_option(input_source)
    cross join lateral (select case when input_source='YouTube:channels' then 'YouTube' else input_source end platform) normalized
    cross join lateral unnest(case when platform='News' then
      array[${searchable.map((d) => "'@" + d.host + "'").join(",")}]
      when input_source='YouTube:channels' then ${videoChannels}
      else array[''] end) desks(desk)
    where opts->>'topicSearch'='true' and ord<=8
     and coalesce((prefs->'platforms') ? platform,true) and coalesce((opts->'sources') ? platform,true)
     and platform in (${topicProviders.map((s) => "'" + s.replaceAll("'", "''") + "'").join(",")})
     and length(term) between 2 and 48 and term ~ '^[[:alpha:]][[:alnum:]]*([ -][[:alnum:]]+){0,4}$' and term !~ '[0-9]{4}'
     and not exists(select from jsonb_array_elements_text(coalesce(prefs->'muted','[]')||coalesce(opts->'exclude','[]')) muted
       where ${normalTerm("muted")}<>'' and strpos(' '||replace(term,'-',' ')||' ',' '||replace(${normalTerm("muted")},'-',' ')||' ')>0)
   ), gaps as (
     select c.*, page.pointer,
        case when advancing and page.pointer is not null then
          (select count(*) from posts prev join runs old on prev.run=old.id
           where old.provider='topic-search' and old.source=c.platform and old.query=c.digest
             and old.created>now()-interval '4 hours')
        else 0 end as prior_hits,
        target_count-${coveredRows("c.platform", "c.term", "target_count", "p.published>=now()-least(coalesce(nullif(c.age,0),168),case when advancing then 168 else 24 end)*interval '1 hour'")} wanted
     from (select distinct on (platform,term,desk) * from eligible_topics order by platform,term,desk,ord) c
     left join topic_pages page on advancing and page.platform=c.platform and page.digest=c.digest
       and page.expires>now() and page.depth<8
     where not exists(select from runs recent where provider='topic-search' and source=c.platform and query=c.digest
      and created>now()-interval '4 hours'
      and created>now()-case
        when status='pending' then interval '1 minute'
        when status='completed' and page.pointer is not null then interval '0 seconds'
        when status='completed' and exists(select from posts imported where imported.run=recent.id) then interval '4 hours'
        else interval '15 minutes' end)
     and not exists(select from write_window where person='provider-backoff:'||c.platform||c.desk and started>now())
   ), ordered as (
    select *,row_number() over(partition by term,platform order by desk) as channel_number from gaps where wanted>0
   ) select *,row_number() over(partition by term order by prior_hits desc,case when desk in ('','@globalvoices.org') then 0 else 1 end,array_position(eligible,case when platform='YouTube' and desk<>'' then 'YouTube:channels' else platform end),desk) as position
     from ordered where (platform<>'YouTube' or channel_number<=2)
      order by position,ord desc,term
  loop
   exit when n>=least(quota,10) or (select count(*) from runs where provider='topic-search' and created>now()-interval '1 minute')>=40;
   if (select count(*) from runs where provider='topic-search' and source=job.platform and created>now()-interval '1 minute')>=8
     or (select count(*) from runs where provider='topic-search' and source=job.platform and created>now()-interval '24 hours')>=(case when job.platform='YouTube' then 80 else 240 end)
   then continue; end if;
   if job.platform='Instagram' and not exists(select from runs where provider='topic-search' and source='Instagram' and query=job.digest and created>now()-interval '7 days')
     and (select count(distinct query) from runs where provider='topic-search' and source='Instagram' and created>now()-interval '7 days')>=30 then continue;end if;
   -- One claim per site. Preserve the existing account, batch and provider limits.
   if job.platform='YouTube' and job.desk<>'' and exists(
     select from runs where source='YouTube' and created>now()-interval '5 minutes'
       and ((provider='youtube-atom' and query=substring(job.desk from 2)) or
         (provider='topic-search' and split_part(slot,':',3)=job.desk))) then continue; end if;
   if job.platform='News' and job.desk<>'' and exists(select from write_window where person='publisher-visit:'||substring(job.desk from 2)
       and started>now()-interval '10 seconds') then continue; end if;
   if job.desk<>'' and exists(select from runs where provider='topic-search' and source='News'
     and split_part(slot,':',3)=job.desk and created>now()-interval '15 seconds') then continue; end if;
   ticket:=gen_random_uuid();network:=job.platform||job.desk;keyword:=job.term;
   -- Keep the complete validated page so a later reader doesn't pay to fetch its tail.
   remaining:=25;page_cursor:=job.pointer;
   insert into runs(id,slot,source,query,reserved,status,provider) values(ticket,'topic:'||ticket::text||case when job.desk='' then '' else ':'||job.desk end,job.platform,job.digest,0,'pending','topic-search');
   n:=n+1; return next;
  end loop;
  if n>0 and approved is null then
   insert into write_window values(audit,now(),n) on conflict(person) do update set
    started=case when write_window.started<=now()-interval '10 minutes' then now() else write_window.started end,
    hits=12-quota+n;
  end if;
 end $claim$;

 create or replace function unfeed_page_finish(ticket uuid,proof text,items jsonb,next_key text) returns int
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $finish$
 <<receipt>>
 declare item jsonb; added int:=0; published_at timestamptz; sid text; platform text; channel_slot text; search_digest text;
 begin
  if items is null or jsonb_typeof(items)<>'array' or jsonb_array_length(items)>25
    or (next_key is not null and (length(next_key) not between 1 and 1024 or next_key ~ '[[:cntrl:]]' or proof is null))
    or pg_column_size(items)>200000 or (proof is null and items<>'[]'::jsonb)
    or (proof is not null and proof !~ '^topic:[a-f0-9]{64}$')
  then raise exception 'Invalid topic receipt'; end if;
  update runs set job=proof,charged=0,status=case when proof is null then 'failed' else 'completed' end
   where id=ticket and (slot='topic:'||ticket::text or (source in ('News','YouTube') and slot like 'topic:'||ticket::text||':@%')) and provider='topic-search'
     and reserved=0 and status='pending' and created>now()-interval '1 minute'
   returning source,split_part(slot,':',3),query into platform,channel_slot,search_digest;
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
       and item->>'shares'='0'
       and case when platform='YouTube' and channel_slot<>'' then
         channel_slot='@'||(item->>'creator') and jsonb_typeof(item->'views')='number'
         and (item->>'views')::bigint between 0 and 9007199254740991
         and item->>'likes'='0' and item->>'comments'='0' and item->>'body'=''
         and item->>'community'='' and not (item?'media')
       when platform='PeerTube' then jsonb_typeof(item->'views')='number'
         and (item->>'views')::bigint between 0 and 9007199254740991
       else item->>'views'='0' end
       and (not(item?'dateBasis') or (platform in ('Pinterest','Art Institute of Chicago','Wikimedia Commons') and item->>'dateBasis'='discovered'))
       and item-array['dateBasis','id','source','date','url','title','author','creator','body','community','views','shares','comments','likes','media']='{}'::jsonb
       and (not(item?'media') or (jsonb_typeof(item->'media'->'images')='array' and jsonb_array_length(item->'media'->'images')<=4
          and not exists(select from jsonb_array_elements_text(item->'media'->'images') x(url)
             where platform not in ('Art Institute of Chicago','Wikimedia Commons') and x.url !~ '^https://[a-zA-Z0-9.-]+[.](pinimg[.]com|cdninstagram[.]com|fbcdn[.]net|ytimg[.]com)/')))
       and exists(select from runs r cross join lateral (select sid id,platform source,item data) p
         where r.id=ticket and ${topicReceipt})
    ) is not true then raise exception 'Invalid topic post'; end if;
    insert into posts(id,source,published,data,run)
     select sid,platform,published_at,item,ticket
     where not exists(select from removed where target=sid)
     on conflict(id) do nothing;
    if found then added:=added+1; end if;
  end loop;
  if proof is not null then
   if next_key is null then
    delete from topic_pages t where t.platform=receipt.platform and t.digest=search_digest;
   else
    insert into topic_pages values(platform,search_digest,next_key,now()+interval '4 hours',1)
    on conflict on constraint topic_pages_pkey do update set
     pointer=excluded.pointer,depth=case when topic_pages.expires<=now() then 1 else topic_pages.depth+1 end,
     expires=case when topic_pages.expires<=now() then excluded.expires else topic_pages.expires end;
   end if;
  end if;
  return added;
 end $finish$;
 -- Separate entry points. Only the operator can supply literal public topics.
 create or replace function unfeed_page_claim(viewer text,scope_key text,eligible text[],target_count int,advancing boolean)
 returns table(ticket uuid,network text,keyword text,remaining int,page_cursor text)
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $web$
   begin return query select * from unfeed_claim_internal(viewer,scope_key,eligible,target_count,advancing,null); end
 $web$;
 create or replace function unfeed_library_claim(approved text[],eligible text[],advancing boolean)
 returns table(ticket uuid,network text,keyword text,remaining int,page_cursor text)
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $worker$
   begin return query select * from unfeed_claim_internal(null,null,eligible,25,advancing,approved); end
 $worker$;
 create or replace function unfeed_library_pause(token uuid,until_at timestamptz) returns void
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $pause$
 begin
   insert into write_window(person,started,hits)
   select 'provider-backoff:'||source||split_part(slot,':',3),until_at,1 from runs
    where id=token and provider='topic-search' and status='pending' and created>now()-interval '1 minute'
     and until_at>now()
   on conflict(person) do update set started=greatest(write_window.started,excluded.started);
 end $pause$;
 -- Previous clients can finish in-flight requests during a rolling deploy.
 create or replace function unfeed_topic_claim(viewer text,scope_key text,eligible text[],target_count int)
 returns table(ticket uuid,network text,keyword text,remaining int)
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $old$
   begin return query select c.ticket,c.network,c.keyword,c.remaining from unfeed_page_claim(viewer,scope_key,eligible,target_count,false) c; end
 $old$;
 create or replace function unfeed_topic_finish(ticket uuid,proof text,items jsonb) returns int
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $old$
   begin return unfeed_page_finish(ticket,proof,items,null); end
 $old$;
 foreach signature in array array['unfeed_claim_internal(text,text,text[],integer,boolean,text[])','unfeed_library_claim(text[],text[],boolean)','unfeed_library_pause(uuid,timestamptz)','unfeed_page_claim(text,text,text[],integer,boolean)','unfeed_page_finish(uuid,text,jsonb,text)','unfeed_topic_claim(text,text,text[],integer)','unfeed_topic_finish(uuid,text,jsonb)'] loop
  execute format('alter function %I.%s set search_path=pg_catalog,%I,pg_temp',ns,signature,ns);
  execute format('revoke all on function %I.%s from public',ns,signature);
  if ns='public' and (signature like 'unfeed_library_%' or signature like 'unfeed_page_finish(%')
    and exists(select from pg_roles where rolname='unfeed_worker') then
    execute format('grant execute on function %I.%s to unfeed_worker',ns,signature);
  end if;
  -- Hosted sync can be a separate login without inherited worker grants.
  -- Match the publisher grant checks, never just the login name.
  if ns='public' and (signature like 'unfeed_library_%' or signature like 'unfeed_page_finish(%')
     and exists(select from pg_roles where rolname='unfeed_sync'
       and has_function_privilege(rolname,'public.unfeed_claim_videos()','execute')
       and has_table_privilege(rolname,'public.posts','insert')
       and has_table_privilege(rolname,'public.runs','insert')
       and not has_table_privilege(rolname,'public.accounts','select')
       and not has_table_privilege(rolname,'public.profiles','select')) then
    execute format('grant execute on function %I.%s to unfeed_sync',ns,signature);
  end if;
  if ns='public' and signature not like 'unfeed_library_%' and signature not like 'unfeed_claim_internal(%'
    and exists(select from pg_roles where rolname='unfeed_web') then
    execute format('grant execute on function %I.%s to unfeed_web',ns,signature);
  end if;
 end loop;
end $install$;`;
