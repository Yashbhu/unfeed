-- Run as the schema owner. This script is one atomic, repeatable statement.
-- No post data or user data is copied. If a writer rolls back, so does the token.
do $install$
declare
  schema_name text := current_schema();
  relation text;
begin
  perform set_config('lock_timeout','2s',true);
  create table if not exists unfeed_library_revision (
    singleton boolean primary key default true check (singleton),
    version uuid not null default gen_random_uuid()
  );
  insert into unfeed_library_revision(singleton) values(true)
    on conflict(singleton) do update set version = gen_random_uuid();

  create or replace function unfeed_mark_library_change() returns trigger
  language plpgsql security definer set search_path=pg_catalog as $body$
  begin
    execute format('update %I.unfeed_library_revision set version=gen_random_uuid() where singleton',TG_TABLE_SCHEMA);
    return null;
  end
  $body$;
  revoke all on function unfeed_mark_library_change() from public;
  foreach relation in array array['posts','runs','removed','post_semantics'] loop
    if relation='post_semantics' and to_regclass(format('%I.%I',schema_name,relation)) is null then
      continue;
    end if;
    execute format('create or replace trigger unfeed_change after insert or update or delete or truncate on %I.%I
       for each statement execute function %I.unfeed_mark_library_change()',schema_name,relation,schema_name);
  end loop;
  if schema_name='public' and exists(select from pg_roles where rolname='unfeed_web') then
    grant select on unfeed_library_revision to unfeed_web;
  end if;
end
$install$;
