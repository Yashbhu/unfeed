-- Keep the extension outside per-test search paths.
create extension if not exists vector with schema public;
create table if not exists post_semantics (
  post text primary key references posts(id) on update cascade on delete cascade,
  model text not null,
  embedding public.vector(384) not null
);
create index if not exists semantic_neighbors on post_semantics using hnsw (embedding public.vector_cosine_ops);
-- A re-import can change engagement without changing the text.
create or replace function invalidate_semantic() returns trigger language plpgsql
set search_path from current as $$
begin
 if tg_table_name='removed' then
   delete from post_semantics where post=new.target;
 elsif (old.data->>'title',old.data->>'body',old.data->>'community',old.run is null)
       is distinct from (new.data->>'title',new.data->>'body',new.data->>'community',new.run is null) then
   delete from post_semantics where post=old.id;
 end if;
 return new;
end $$;
create or replace trigger semantic_content after update of data,run on posts
 for each row execute function invalidate_semantic();
create or replace trigger semantic_removed after insert or update of target on removed
 for each row execute function invalidate_semantic();
