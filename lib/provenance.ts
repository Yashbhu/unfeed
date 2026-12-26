// The aliases p (post) and r (receipt) are fixed by each query.
export const verifiedReceipt = `r.source=p.source and r.status='completed' and r.job is not null
 and (r.provider='mindcase' or (
   r.provider='hn-firebase' and p.source='Hacker News' and r.reserved=0
   and r.job ~ '^topstories:[a-f0-9]{64}$'
   and p.id ~ '^Hacker News:[0-9]+$'
   and p.data->>'url'='https://news.ycombinator.com/item?id='||split_part(p.id,':',2)
 ))`;
