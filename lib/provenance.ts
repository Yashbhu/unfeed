import { topicReceipt } from "./topic-receipt";
import { publicReceipt } from "./public-feeds";
// The aliases p (post) and r (receipt) are fixed by each query.
export const verifiedReceipt = `r.source=p.source and r.status='completed' and r.job is not null
 and (r.provider='mindcase' or (
    r.provider='collection' and r.reserved=0 and r.charged=0
    and r.query ~ '^https://raw[.]githubusercontent[.]com/[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+/[a-f0-9]{40}/([A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+[.]json$'
    and r.slot='collection:'||encode(sha256(convert_to(r.query,'UTF8')),'hex')||':'||p.source
    and r.job ~ '^snapshot:[a-f0-9]{64}$'
    and p.id=p.data->>'id' and p.source=p.data->>'source' and p.id like p.source||':%'
    and p.data->>'url' like 'https://%'
 ) or (${publicReceipt}) or (${topicReceipt}) or (
   r.provider='hn-firebase' and p.source='Hacker News' and r.reserved=0
   and r.job ~ '^topstories:[a-f0-9]{64}$'
   and p.id ~ '^Hacker News:[0-9]+$'
   and p.data->>'url'='https://news.ycombinator.com/item?id='||split_part(p.id,':',2)
 ) or (
   r.provider='youtube-atom' and p.source='YouTube' and r.reserved=0 and r.charged=0
   and r.job ~ '^atom:[a-f0-9]{64}$' and r.query ~ '^UC[A-Za-z0-9_-]{22}$'
   and p.id ~ '^YouTube:[A-Za-z0-9_-]{11}$' and p.data->>'creator'=r.query
   and p.data->>'url'='https://www.youtube.com/watch?v='||split_part(p.id,':',2)
 ))`;
