-- Run after migrations, as the owner of the dedicated Unfeed database.
revoke create on schema public from public;
revoke all on all tables in schema public from unfeed_web, unfeed_worker;
grant usage on schema public,unfeed_vectors to unfeed_web,unfeed_worker;
grant select on posts,removed,runs,post_semantics,unfeed_library_revision to unfeed_web;
grant select,insert on accounts,clerk_accounts,versions to unfeed_web;
grant update(id) on accounts to unfeed_web;
-- BEGIN handles
grant select,insert on account_handles to unfeed_web;
grant update(handle) on accounts to unfeed_web;
-- END handles
grant select,insert,delete on sessions,clerk_flows to unfeed_web;
grant insert on reports,metrics to unfeed_web;
grant select,insert,delete on product_feedback to unfeed_web;
grant select,insert,delete on feedback_access to unfeed_web;
grant select,insert,update,delete on algorithms,follows,profiles,reactions,subscriptions,write_window,auth_limits,friend_discovery,friend_links,feed_covers,profile_cards to unfeed_web;
-- BEGIN friend chat
grant select,insert on friend_messages to unfeed_web;
grant update(seen) on friend_messages to unfeed_web;
-- END friend chat
-- Keep the restricted aggregate equivalent to the local planner.
create or replace view public.feed_sync_demand as 
with choices as (
  select distinct reader.id::text person, c.scope, platform,
    lower(btrim(regexp_replace(normalize(term, NFKC),'[[:space:]]+', ' ', 'g'))) term,
    'pick:'||reader.id||':'||c.scope||':'||platform||':'||
      encode(sha256(convert_to(lower(btrim(regexp_replace(normalize(term, NFKC),'[[:space:]]+', ' ', 'g'))),'UTF8')),'hex') marker
  from accounts reader
  left join profiles p on p.person=reader.id::text
  cross join lateral (
    select 'home' scope, p.preferences->'interests' topics, p.preferences->'platforms' platforms
      where p.preferences is not null
    union all
    select 'feed-'||a.id, a.config->'topics', a.config->'sources'
      from algorithms a left join accounts u on u.id::text=a.owner
      where (a.owner=reader.id::text or exists(select from follows f where f.person=reader.id::text and f.algorithm=a.id))
        and ((a.public or a.owner=reader.id::text)
 and not exists(select from removed where target=a.id or target='@'||u.handle)
 and not exists(select from subscriptions s where s.mode='block' and
 ((s.person=reader.id::text and s.curator=u.id) or
 (s.person=u.id::text and s.curator::text=reader.id::text))))
  ) c
  cross join lateral jsonb_array_elements_text(case when jsonb_array_length(c.topics)>0 then c.topics else '[""]'::jsonb end) term
  cross join lateral jsonb_array_elements_text(coalesce(c.platforms,'["X","Reddit","YouTube","Instagram","Substack","Medium","TikTok","LinkedIn","Threads","Hacker News","Telegram","Facebook","Pinterest","Lemon8","Rumble","Naver","GitHub","Google News","News","Crypto News","Bilibili","Douyin","Kuaishou","Pipixia","Weibo","WeChat","Xigua","Youku"]'::jsonb)) platform
  where p.preferences->>'paused' is distinct from 'true'
    and coalesce((p.preferences->'platforms') ? platform,true)
    and (c.platforms is not null or exists(select from posts stored where stored.source=platform and stored.run is not null))
    and not exists (select from jsonb_array_elements_text(p.preferences->'muted') muted
      where lower(btrim(regexp_replace(normalize(muted, NFKC),'[[:space:]]+', ' ', 'g')))=lower(btrim(regexp_replace(normalize(term, NFKC),'[[:space:]]+', ' ', 'g'))))
    and reader.id::text in (
      select split_part(person,':',2) from write_window
      where person like 'pick:%' and started>now()-interval '2 hours'
    )
), per_reader as (
  select distinct c.person, sha256(convert_to(c.term,'UTF8')) as topic_key, platform
    from choices c join write_window w on w.person=c.marker
    where w.started>now()-interval '2 hours'
  union
  select distinct w.person, sha256(convert_to(lower(btrim(regexp_replace(normalize(term, NFKC),'[[:space:]]+', ' ', 'g'))),'UTF8')), platform
    from algorithms a left join accounts u on u.id::text=a.owner
    cross join lateral jsonb_array_elements_text(case when jsonb_array_length(a.config->'topics')>0 then a.config->'topics' else '[""]'::jsonb end) term
    cross join lateral jsonb_array_elements_text(a.config->'sources') platform
    join write_window w on w.person='member-refresh:'||a.id||':'||platform
    where a.public and platform<>'' and w.started>now()-interval '2 hours'
      and not exists(select from removed where target=a.id or target='@'||u.handle)
)
select topic_key,platform,count(*)::int as demand, true as selection_v1 from per_reader group by 1,2;
grant select on feed_sync_demand to unfeed_worker;
create or replace view public.worker_catalog as
  select id,owner,config,public,catalog_rank,revision,updated from public.algorithms
  where owner='system' and public and id like 'topic-%' with local check option;
grant select,insert,update on worker_catalog to unfeed_worker;
-- Archive generated revisions without giving the importer write access to
-- other readers' history. Only the existing algorithms trigger needs this.
create or replace function public.archive_algorithm() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $archive$
begin
  if tg_relid <> 'public.algorithms'::regclass then raise exception 'Unexpected archive target'; end if;
  insert into public.versions(feed,revision,config) values (new.id,new.revision,new.config) on conflict do nothing;
  return new;
end $archive$;
revoke execute on function public.archive_algorithm() from public;
grant select,insert,update on runs,posts to unfeed_worker;
grant select on removed to unfeed_worker;
grant select,insert,update,delete on post_semantics to unfeed_worker;
grant execute on function public.unfeed_claim_hn(), public.unfeed_finish_hn(uuid,text,jsonb) to unfeed_web, unfeed_worker;
grant execute on function public.unfeed_claim_videos(), public.unfeed_finish_video(uuid,text,jsonb) to unfeed_web, unfeed_worker;
grant execute on function public.unfeed_publisher_window(text,timestamptz) to unfeed_web, unfeed_worker;
grant execute on function public.unfeed_claim_public(text[],boolean), public.unfeed_finish_public(uuid,text,jsonb) to unfeed_web, unfeed_worker;

grant execute on function public.unfeed_library_claim(text[],text[],boolean), public.unfeed_library_pause(uuid,timestamptz), public.unfeed_page_finish(uuid,text,jsonb,text) to unfeed_worker;

grant execute on function public.unfeed_live_claim(text,text,text[],integer,text,text,integer), public.unfeed_live_finish(uuid,text,text,numeric,jsonb) to unfeed_web;
