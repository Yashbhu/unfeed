-- Only channel IDs from verified imports can enter the rotation.
-- Run as owner in the same trusted schema as shared-refresh.sql.
do $install$
declare
  ns text := current_schema();
  target text;
begin
  perform set_config('lock_timeout','2s',true);
  if exists (select from pg_namespace n,
               aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) acl
             where n.nspname=ns and acl.grantee=0 and acl.privilege_type='CREATE')
  then raise exception 'Use a schema without public CREATE privileges'; end if;
  create index if not exists runs_atom_channel on runs(query,created desc) where provider='youtube-atom';

  create or replace function unfeed_claim_videos() returns table(ticket uuid,channel text)
  language plpgsql security definer set search_path=pg_catalog,pg_temp as $claim$
  begin
    if not pg_try_advisory_xact_lock(152306) then return; end if;
    if exists(select from runs where provider='youtube-atom' and created>now()-interval '1 minute')
      then return; end if;
    return query
    with channels as (
      select p.data->>'creator' cid, max(p.published) latest
      from posts p join runs r on r.id=p.run and p.source=r.source
      where p.source='YouTube' and r.status='completed' and r.job is not null
        and (r.provider='mindcase' or (r.reserved=0 and r.charged=0
          and p.data->>'source'=p.source and p.data->>'id'=p.id and (
            (r.provider='topic-search' and r.job ~ '^topic:[0-9a-f]{64}$' and r.query ~ '^q:[0-9a-f]{64}$'
              and split_part(r.slot,':',3)='')
            -- Channel-feed results cannot renew their own subscription after
            -- the original seed is removed. Only independent evidence counts.
            or (r.provider='collection' and r.job ~ '^snapshot:[a-f0-9]{64}$'
              and r.query ~ '^https://raw[.]githubusercontent[.]com/[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+/[a-f0-9]{40}/([A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+[.]json$'
              and r.slot='collection:'||encode(sha256(convert_to(r.query,'UTF8')),'hex')||':YouTube')
          )))
        and p.data->>'creator' ~ '^UC[A-Za-z0-9_-]{22}$'
        and p.id ~ '^YouTube:[A-Za-z0-9_-]{11}$'
        and p.data->>'url'='https://www.youtube.com/watch?v='||split_part(p.id,':',2)
        and not exists(select from removed where removed.target=p.id)
      group by 1 order by 2 desc,1 limit 300
    ), due as (
      select c.cid
      from channels c left join lateral (
        select created from runs where source='YouTube'
          and ((provider='youtube-atom' and query=c.cid)
             or (provider='topic-search' and split_part(slot,':',3)='@'||c.cid))
          order by created desc limit 1
      ) last_check on true
      where last_check.created is null or last_check.created<=now()-interval '5 minutes'
      order by last_check.created asc nulls first,c.latest desc,c.cid limit 3
    )
    insert into runs(id,slot,source,query,reserved,status,provider)
      select gen_random_uuid(),'yt:feed:'||floor(extract(epoch from now())/60)||':'||cid,
        'YouTube',cid,0,'pending','youtube-atom' from due
      on conflict(slot) do nothing returning id,query;
  end $claim$;

  create or replace function unfeed_finish_video(ticket uuid,proof text,item jsonb) returns int
  language plpgsql security definer set search_path=pg_catalog,pg_temp as $finish$
  declare
    channel text;
    published_at timestamptz;
    sid text;
  begin
    if (proof is null and item is not null) or (proof is not null and proof !~ '^atom:[a-f0-9]{64}$')
       or pg_column_size(item)>8192 then raise exception 'Invalid channel receipt'; end if;
    update runs set job=proof, charged=0, status=case when proof is null then 'failed' else 'completed' end
      where id=ticket and slot like 'yt:feed:%' and provider='youtube-atom' and source='YouTube'
        and reserved=0 and status='pending' and created>now()-interval '1 minute'
      returning query into channel;
    if not found then raise exception 'Invalid or expired channel ticket'; end if;
    if item is null then return 0; end if;
    sid := item->>'id';
    published_at := (item->>'date')::timestamptz;
    if (sid ~ '^YouTube:[A-Za-z0-9_-]{11}$'
        and channel ~ '^UC[A-Za-z0-9_-]{22}$'
        and published_at between now()-interval '7 days' and now()+interval '5 minutes'
        and length(trim(item->>'title')) between 1 and 450
        and length(trim(item->>'author')) between 1 and 180
        and item->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$'
        and (item->>'views')::bigint between 0 and 9007199254740991
        and item=jsonb_build_object(
          'id',sid,'source','YouTube','date',item->>'date',
          'title',item->>'title','author',item->>'author','creator',channel,
          'url','https://www.youtube.com/watch?v='||split_part(sid,':',2),
          'body','','community','','views',(item->>'views')::bigint,'shares',0,'likes',0,'comments',0)
       ) is not true then raise exception 'Invalid channel video'; end if;
    insert into posts(id,source,published,data,run)
      select sid,'YouTube',published_at,item,ticket
      where not exists(select from removed where removed.target=sid)
      on conflict(id) do nothing;
    return case when found then 1 else 0 end;
  end $finish$;

  foreach target in array array['unfeed_claim_videos()','unfeed_finish_video(uuid,text,jsonb)'] loop
    execute format('alter function %I.%s set search_path=pg_catalog,%I,pg_temp',ns,target,ns);
    execute format('revoke all on function %I.%s from public',ns,target);
    if ns='public' then
      if exists(select from pg_roles where rolname='unfeed_web') then
        execute format('grant execute on function public.%s to unfeed_web',target);
      end if;
      if exists(select from pg_roles where rolname='unfeed_worker') then
        execute format('grant execute on function public.%s to unfeed_worker',target);
      end if;
    end if;
  end loop;
end $install$;
