import { searchable, sqlPattern } from "./web-sources";
const newsIdentity = searchable
  .map(
    (d) =>
      "(split_part(r.slot,':',3)='@" +
      d.host +
      "' and p.data->>'url' ~ '" +
      sqlPattern(d.link) +
      "')",
  )
  .join(" or ");
// One identity contract, shared by the SQL writer and read-side receipt check.
// Stored queries are digests, never the user's text or a URL with credentials.
export const topicReceipt = String.raw`r.provider='topic-search' and r.source=p.source and r.status='completed'
and r.reserved=0 and r.charged=0 and r.job ~ '^topic:[0-9a-f]{64}$'
and r.query ~ '^q:[0-9a-f]{64}$'
and p.data->>'source'=p.source and p.data->>'id'=p.id
and p.id like p.source||':%' and case p.source
 when 'Mastodon' then p.id ~ '^Mastodon:[1-9][0-9]{1,24}$'
  and p.data->>'author' ~ '^@[A-Za-z0-9_]{1,30}$'
  and p.data->>'creator' ~ '^Mastodon:[1-9][0-9]{0,24}$'
  and p.data->>'url'='https://mastodon.social/'||(p.data->>'author')||'/'||split_part(p.id,':',2)
  and p.data->>'title'='' and length(p.data->>'body') between 1 and 400
  and p.data->>'community'='' and not (p.data ? 'media')
 when 'PeerTube' then p.id ~ '^PeerTube:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
  and p.data->>'url' ~ '^https://([a-z0-9-]+[.])+[a-z]{2,63}/videos/watch/[a-f0-9-]+$'
  and p.data->>'url'='https://'||split_part(p.data->>'url','/',3)||'/videos/watch/'||split_part(p.id,':',2)
  and p.data->>'creator' ~ '^PeerTube:[A-Za-z0-9_.-]+@[a-z0-9.-]+$'
  and split_part(p.data->>'creator','@',2)=split_part(p.data->>'url','/',3)
  and p.data->>'community'='' and p.data->'media'='{"kind":"video","images":[]}'::jsonb
 when 'Art Institute of Chicago' then p.id ~ '^Art Institute of Chicago:[1-9][0-9]{0,15}$'
 and p.data->>'url'='https://www.artic.edu/artworks/'||split_part(p.id,':',2)
 and p.data->>'dateBasis'='discovered' and p.data->>'body' like '%Public domain'
 and not (p.data ? 'media')
 when 'Wikimedia Commons' then p.id ~ '^Wikimedia Commons:[1-9][0-9]{0,15}$'
 and p.data->>'url'='https://commons.wikimedia.org/?curid='||split_part(p.id,':',2)
 and p.data->>'dateBasis'='discovered' and p.data->>'body'='CC0'
 and p.data#>>'{media,kind}'='photo' and jsonb_array_length(p.data#>'{media,images}')=1
 and p.data#>>'{media,images,0}' ~ '^https://(thumb|upload)[.]wikimedia[.]org/wikipedia/commons/thumb/[a-f0-9]/[a-f0-9]{2}/'
 when 'Instagram' then p.id ~ '^Instagram:[A-Za-z0-9_-]{5,32}$'
  and p.data->>'url' in ('https://www.instagram.com/p/'||split_part(p.id,':',2)||'/','https://www.instagram.com/reel/'||split_part(p.id,':',2)||'/')
 when 'Pinterest' then p.id ~ '^Pinterest:[0-9]{5,30}$'
  and p.data->>'url'='https://www.pinterest.com/pin/'||split_part(p.id,':',2)||'/'
 when 'Threads' then p.id ~ '^Threads:[A-Za-z0-9_-]{5,40}$'
  and p.data->>'url' ~ '^https://(www[.])?threads[.](com|net)/@[A-Za-z0-9_.]+/post/[A-Za-z0-9_-]+$'
  and split_part(p.data->>'url','/',6)=split_part(p.id,':',2)
 when 'Hacker News' then p.id ~ '^Hacker News:[0-9]+$'
  and p.data->>'url'='https://news.ycombinator.com/item?id='||split_part(p.id,':',2)
 when 'YouTube' then p.id ~ '^YouTube:[A-Za-z0-9_-]{11}$'
  and (split_part(r.slot,':',3)='' or split_part(r.slot,':',3)='@'||(p.data->>'creator'))
  and p.data->>'creator' ~ '^UC[A-Za-z0-9_-]{22}$'
  and p.data->>'url'='https://www.youtube.com/watch?v='||split_part(p.id,':',2)
 when 'GitHub' then p.id ~ '^GitHub:[1-9][0-9]*$'
  and p.data->>'url' ~ '^https://github[.]com/[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+$'
  and p.data->>'url'='https://github.com/'||(p.data->>'title')
 when 'Medium' then p.data->>'url' ~ '^https://medium[.]com/@[A-Za-z0-9_.-]+/[A-Za-z0-9_.%-]+-[0-9a-f]{12}$'
  and p.id='Medium:'||right(p.data->>'url',12)
 when 'News' then (${newsIdentity})
 and p.id='News:'||left(encode(sha256(convert_to(p.data->>'url','UTF8')),'hex'),32)
 and p.data->>'author'=regexp_replace(split_part(p.data->>'url','/',3),'^www[.]','')
 and p.data->>'creator'='News:'||(p.data->>'author') and p.data->>'body'=''
 and p.data->>'community'='' and p.data->>'likes'='0' and p.data->>'comments'='0'
 and p.data->'media'='{"kind":"article","images":[]}'::jsonb
 when 'Google News' then p.data->>'url' ~ '^https://news[.]google[.]com/rss/articles/[A-Za-z0-9_-]+$'
  and p.id='Google News:'||left(encode(sha256(convert_to(p.data->>'url','UTF8')),'hex'),32)
 else false end`;
