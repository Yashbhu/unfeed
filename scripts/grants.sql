-- Run after migrations, as the owner of the dedicated Unfeed database.
revoke create on schema public from public;
revoke all on all tables in schema public from unfeed_web, unfeed_worker;
grant usage on schema public,unfeed_vectors to unfeed_web,unfeed_worker;
grant select on posts,removed,runs,post_semantics,unfeed_library_revision to unfeed_web;
grant select,insert on accounts,clerk_accounts,versions to unfeed_web;
grant update(id) on accounts to unfeed_web;
grant select,insert,delete on sessions,clerk_flows to unfeed_web;
grant insert on reports,metrics to unfeed_web;
grant select,insert,update,delete on algorithms,follows,profiles,reactions,subscriptions,write_window,auth_limits,friend_discovery,friend_links,feed_covers,profile_cards to unfeed_web;
-- Keep the restricted aggregate equivalent to the local planner.
create or replace view public.feed_sync_demand as 
with choices as (
  select person, preferences->'interests' topics, preferences->'platforms' platforms
    from profiles where preferences->>'paused' is distinct from 'true'
  union all
  select x.person, a.config->'topics', a.config->'sources'
    from algorithms a left join accounts u on u.id::text=a.owner
    cross join lateral (
      select a.owner as person where a.owner<>'system'
      union all select person from follows where algorithm=a.id and a.public
    ) x
    where not exists(select from removed where target=a.id or target='@'||u.handle)
), per_reader as (
  select distinct c.person, sha256(convert_to(lower(btrim(regexp_replace(normalize(term, NFKC),'[[:space:]]+', ' ', 'g'))),'UTF8')) as topic_key, platform
    from choices c
    join accounts reader on reader.id::text=c.person
    join write_window w on w.person='write:'||c.person and w.started>now()-interval '1 day'
    left join profiles p on p.person=c.person
    cross join lateral jsonb_array_elements_text(c.topics) term
    cross join lateral jsonb_array_elements_text(coalesce(c.platforms,'["X","Reddit","YouTube","Instagram","Substack","Medium","TikTok","LinkedIn","Threads","Hacker News","Telegram","Facebook","Pinterest","Lemon8","Rumble","Naver","GitHub","Google News","News","Crypto News","Bilibili","Douyin","Kuaishou","Pipixia","Weibo","WeChat","Xigua","Youku"]'::jsonb)) platform
    where term<>'' and platform<>'' and p.preferences->>'paused' is distinct from 'true'
      and coalesce((p.preferences->'platforms') ? platform,true)
  union
  select distinct w.person, sha256(convert_to(lower(btrim(regexp_replace(normalize(term, NFKC),'[[:space:]]+', ' ', 'g'))),'UTF8')), platform
    from algorithms a left join accounts u on u.id::text=a.owner
    cross join lateral jsonb_array_elements_text(a.config->'topics') term
    cross join lateral jsonb_array_elements_text(a.config->'sources') platform
    join write_window w on w.person='member-refresh:'||a.id||':'||platform
    where a.public and term<>'' and platform<>'' and w.started>now()-interval '2 hours'
      and not exists(select from removed where target=a.id or target='@'||u.handle)
)
select topic_key,platform,count(*)::int as demand from per_reader group by 1,2;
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
grant execute on function public.unfeed_claim_public(text[],boolean), public.unfeed_finish_public(uuid,text,jsonb) to unfeed_web, unfeed_worker;
