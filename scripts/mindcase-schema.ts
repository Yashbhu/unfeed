import { paidSources, platforms } from "../lib/platforms";
import { coveredRows, normalTerm } from "../lib/topic-coverage";
import { startsPerMinute } from "../lib/mindcase";

// Generated from the reviewed contracts, never from a request or provider response.
const rates = JSON.stringify(
  paidSources.map((network) => {
    const { price, fee } = platforms[network];
    return { platform: network, price, fee };
  }),
).replaceAll("'", "''");

export const mindcaseSchema = `
do $install$
declare ns text:=current_schema(); signature text;
begin
 perform set_config('lock_timeout','2s',true);
 if exists(select from pg_namespace n, aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a
   where n.nspname=ns and a.grantee=0 and a.privilege_type='CREATE')
 then raise exception 'Unsafe schema'; end if;

 -- Without a digest this only quotes gaps. After free contract checks,
 -- repeat all eligibility checks under the same lock as scheduled imports.
 create or replace function unfeed_live_claim(viewer text, scope_key text, eligible text[], daily int,
   wanted text, expected text, row_cap int)
 returns table(ticket uuid, network text, keyword text, digest text, remaining int, amount int)
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $claim$
 declare budget int; quota int; pick record; audit text:='live-search:'||viewer;
 begin
  if viewer is null or scope_key is null or daily is null or daily<=0
    or row_cap is null or row_cap not between 1 and 3
    or (wanted is null)<>(expected is null)
    or not exists(select from accounts where id::text=viewer)
    or (exists(select from posts) and not exists(select from posts where run is not null))
  then return; end if;
  if wanted is not null then perform pg_advisory_xact_lock(152303); end if;
  select case when bool_or(status='overrun') or
      count(*) filter(where provider='mindcase' and created>now()-interval '1 minute')>=${startsPerMinute}
    then 0 else least(250000-coalesce(sum(reserved),0),
       least(21200,daily)-coalesce(sum(reserved) filter(where created>=(date_trunc('day',now() at time zone 'utc') at time zone 'utc')),0)) end
    into budget from runs;
  select coalesce((select 4-hits from write_window where person=audit and started>now()-interval '10 minutes'),4)
    into quota;
  if budget<=0 or quota<=0 then return; end if;
  for pick in
    with selection as (
      select p.preferences prefs,case when scope_key='home' then p.preferences
        when left(scope_key,5)='once:' and p.preferences->>'topicSearch' is distinct from 'false'
          then jsonb_build_object('topicSearch',true,'topics',jsonb_build_array(substr(scope_key,6)))
        else a.config end opts
      from (select viewer who) v left join profiles p on p.person=v.who
      left join algorithms a on scope_key='feed-'||a.id and a.owner=v.who
      where p.preferences->>'paused' is distinct from 'true' and not exists(select from removed where target=a.id)
    ), candidates as materialized (
      select distinct on (platform,term) platform,term,price,fee,ord,
        coalesce((opts->>'homeHours')::int,(opts->>'windowHours')::int,168) age,
        'q:'||encode(sha256(convert_to(case when platform='Instagram' then replace(term,' ','') else term end,'UTF8')),'hex') fingerprint
      from selection
      cross join lateral jsonb_array_elements_text(coalesce(opts->'interests',opts->'topics')) with ordinality as raw(word,ord)
      cross join lateral (select replace(${normalTerm("word")},'-',' ') term) t
      cross join jsonb_to_recordset('${rates}'::jsonb) as rate(platform text,price int,fee int)
      where opts->>'topicSearch'='true' and ord<=8 and platform=any(eligible) and price+fee<=budget
        and (wanted is null or platform=wanted)
        and coalesce((prefs->'platforms') ? platform,true) and coalesce((opts->'sources') ? platform,true)
        and length(term) between 2 and 48 and term ~ '^[[:alpha:]][[:alnum:]]*( [[:alnum:]]+){0,4}$' and term !~ '[0-9]{4}'
        and not exists(select from jsonb_array_elements_text(coalesce(prefs->'muted','[]')||coalesce(opts->'exclude','[]')) muted
          where ${normalTerm("muted")}<>'' and strpos(' '||term||' ',' '||replace(${normalTerm("muted")},'-',' ')||' ')>0)
      order by platform,term,ord
    ), gaps as materialized (
      select c.*, 3-${coveredRows("c.platform", "c.term", "3", "c.age=0 or p.published>=now()-c.age*interval '1 hour'")} shortage
      from candidates c where (expected is null or expected=c.fingerprint)
        and not exists(select from runs r where r.source=c.platform and r.provider='mindcase'
          and (r.status in ('pending','queued','running') or r.created>now()-interval '2 hours')
          and (r.query=c.fingerprint or case when c.platform='Instagram'
            then replace(${normalTerm("r.query")},' ','')=replace(c.term,' ','')
            else ${normalTerm("r.query")}=c.term end))
    )
    select * from gaps where shortage>0
    order by shortage desc,ord,price*shortage+fee,platform
    limit least(quota,case when wanted is null then 2 else 1 end)
  loop
   remaining:=least(row_cap,pick.shortage,(budget-pick.fee)/pick.price);
   if remaining<1 then continue; end if;
   network:=pick.platform; keyword:=pick.term; digest:=pick.fingerprint;
   amount:=pick.fee+remaining*pick.price;
   if wanted is not null then
     ticket:=gen_random_uuid();
     insert into runs(id,slot,source,query,reserved,status,provider)
       values(ticket,'live:'||ticket,network,digest,amount,'pending','mindcase');
     insert into write_window(person,started,hits) values(audit,now(),1)
       on conflict(person) do update set hits=5-quota,started=case when quota=4 then now() else write_window.started end;
   end if;
   budget:=budget-amount;
   return next;
  end loop;
 end $claim$;

 -- Preserve a recoverable job ID on timeout. Finish atomically so a post
 -- cannot become visible without its corresponding verified receipt.
 create or replace function unfeed_live_finish(token uuid,jid text,state text,billed numeric,items jsonb)
 returns int language plpgsql security definer set search_path=pg_catalog,pg_temp as $finish$
 declare receipt record; n int; rate record;
 begin
  select * into receipt from runs where id=token and provider='mindcase' and slot='live:'||token
    and status='pending' and (job is null or job=jid) for update;
  if not found or jid is null or jid !~ '^[a-zA-Z0-9_-]{1,120}$' or state is null
    or state not in ('pending','completed','failed','overrun') then return 0; end if;
  select * into strict rate from jsonb_to_recordset('${rates}'::jsonb) as rates(platform text,price int,fee int)
    where platform=receipt.source;
  if billed*1000000>receipt.reserved or jsonb_array_length(items)>(receipt.reserved-rate.fee)/rate.price
    then state:='overrun'; end if;
  if state='completed' and (billed is null or billed<0 or items is null) then state:='failed'; end if;
  update runs set job=jid,status=state,charged=billed where id=token;
  if state<>'completed' then return 0; end if;
  insert into posts(id,source,published,data,run)
    select item->>'id',receipt.source,(item->>'date')::timestamptz,item,token
    from jsonb_array_elements(items) item
    where item->>'source'=receipt.source and item->>'id' like receipt.source||':%' and item->>'url' like 'https://%'
      and not exists(select from removed where target=item->>'id')
    on conflict(id) do nothing;
  get diagnostics n=row_count;
  return n;
 end $finish$;
 foreach signature in array array['unfeed_live_claim(text,text,text[],integer,text,text,integer)','unfeed_live_finish(uuid,text,text,numeric,jsonb)'] loop
   execute format('alter function %I.%s set search_path=pg_catalog,%I,pg_temp',ns,signature,ns);
   execute format('revoke all on function %I.%s from public',ns,signature);
   if ns='public' and exists(select from pg_roles where rolname='unfeed_web') then
     execute format('grant execute on function %I.%s to unfeed_web',ns,signature);
   end if;
 end loop;
end $install$;`;
