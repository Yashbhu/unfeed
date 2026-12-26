-- Install as owner in a dedicated schema where untrusted roles cannot create objects.
-- Both functions have a fixed search path and grant no direct table writes.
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
  create index if not exists runs_provider_created on runs(provider,created desc);

  create or replace function unfeed_claim_hn() returns uuid
  language plpgsql security definer set search_path=pg_catalog,pg_temp as $claim$
  declare
    ticket uuid := gen_random_uuid();
  begin
    -- Never hold a connection or a lock during HTTP. Failed checks also cool down.
    if not pg_try_advisory_xact_lock(152304) then return null; end if;
    if exists (select from runs where provider='hn-firebase'
               and created>now()-interval '5 minutes') then return null; end if;
    insert into runs(id,slot,source,query,reserved,status,provider)
      values(ticket,'hn:live:'||floor(extract(epoch from now())/300),
             'Hacker News','topstories',0,'pending','hn-firebase')
      on conflict(slot) do nothing;
    if not found then return null; end if;
    return ticket;
  end $claim$;

  create or replace function unfeed_finish_hn(ticket uuid, proof text, stories jsonb) returns int
  language plpgsql security definer set search_path=pg_catalog,pg_temp as $finish$
  declare
    item jsonb;
    added int := 0;
    published_at timestamptz;
    sid text;
  begin
    if stories is null or jsonb_typeof(stories)<>'array' or jsonb_array_length(stories)>2
       or pg_column_size(stories)>16384
       or (proof is null and stories<>'[]'::jsonb)
       or (proof is not null and proof !~ '^topstories:[a-f0-9]{64}$')
    then raise exception 'Invalid story receipt'; end if;
    update runs set job=proof, charged=0, status=case when proof is null then 'failed' else 'completed' end
      where id=ticket and slot like 'hn:live:%' and provider='hn-firebase' and source='Hacker News'
        and query='topstories' and reserved=0 and status='pending' and created>now()-interval '1 minute';
    if not found then raise exception 'Invalid or expired ticket'; end if;
    for item in select value from jsonb_array_elements(stories) loop
      sid := item->>'id';
      published_at := (item->>'date')::timestamptz;
      -- Accept only the projection produced by story(). No other URL, HTML,
      -- platform, optional field or existing row can be supplied or changed.
      if (sid ~ '^Hacker News:[1-9][0-9]{0,15}$'
          and published_at between now()-interval '7 days' and now()+interval '5 minutes'
          and length(trim(item->>'title')) between 1 and 300
          and length(trim(item->>'author')) between 1 and 100
          and item->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$'
          and (item->>'likes')::int >= 0 and (item->>'comments')::int >= 0
          and item=jsonb_build_object(
            'id',sid,'source','Hacker News','date',item->>'date',
            'title',item->>'title','author',item->>'author',
            'creator','Hacker News:'||(item->>'author'),
            'url','https://news.ycombinator.com/item?id='||split_part(sid,':',2),
            'body','','community','','views',0,'shares',0,
            'likes',(item->>'likes')::int,'comments',(item->>'comments')::int)
         ) is not true then raise exception 'Invalid story'; end if;
      insert into posts(id,source,published,data,run)
        select sid,'Hacker News',published_at,item,ticket
        where not exists(select from removed where removed.target=sid)
        on conflict(id) do nothing;
      if found then added := added + 1; end if;
    end loop;
    return added;
  end $finish$;

  foreach target in array array['unfeed_claim_hn()','unfeed_finish_hn(uuid,text,jsonb)'] loop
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
