-- Dedicated Neon database, run once in a transaction. The owner supplies
-- unfeed.web_password through a bound parameter and then runs grants.sql.
do $$
begin
 if current_schema <> 'public' or current_user <> 'neondb_owner' or
    to_regclass('public.post_semantics') is null or
    coalesce(length(current_setting('unfeed.web_password',true)),0) < 32
 then raise exception 'Wrong database or missing runtime password'; end if;
 create role unfeed_web noinherit nocreatedb nocreaterole;
 create role unfeed_worker nologin noinherit nocreatedb nocreaterole;
 execute format('alter role unfeed_web login password %L',current_setting('unfeed.web_password'));
end $$;
