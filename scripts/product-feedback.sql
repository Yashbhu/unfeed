-- Owner migration. Reapply safely in the dedicated application schema.
create table if not exists product_feedback (
  id uuid primary key,
  created timestamptz not null default clock_timestamp(),
  category text not null check (category in ('idea','issue','other')),
  message text not null check (length(message)<=2000),
  contact text check (contact ~ '^[A-Za-z0-9_.-]{1,50}$'),
  verified boolean not null default false,
  media_type text check (media_type in ('image/webp','video/mp4','video/webm','video/quicktime')),
  attachment bytea check (octet_length(attachment) between 1 and 4000000),
  check ((attachment is null)=(media_type is null)),
  check (length(trim(message))>0 or attachment is not null)
);
create index if not exists feedback_by_date on product_feedback(created desc,id desc);
create table if not exists feedback_access (
  digest text primary key, expires timestamptz not null
);
revoke all on product_feedback,feedback_access from public;
do $grant$
begin
  if current_schema='public' and exists(select from pg_roles where rolname='unfeed_web') then
    grant select,insert,delete on product_feedback to unfeed_web;
    grant select,insert,delete on feedback_access to unfeed_web;
  end if;
end $grant$;
