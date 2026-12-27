import { db } from "../lib/db";
import { channelFeed } from "../lib/youtube-feed";
import { channelSubscriptions } from "../lib/channels";
import { unseen } from "../lib/unseen";

// Worker only. Never derive a network destination from a person's feed.
export async function importChannels() {
  const channels = Object.keys(channelSubscriptions);
  const { rows } = await db.query<{ ticket: string; channel: string }>(
    `
    with due as (
      select cid,ord,(select max(created) from runs where source='YouTube'
        and ((provider='youtube-atom' and query=cid) or
          (provider='topic-search' and split_part(slot,':',3)='@'||cid))
        and created>now()-interval '1 day') checked
        from unnest($1::text[]) with ordinality c(cid,ord)
    )
    insert into runs(id,slot,source,query,reserved,status,provider)
      select gen_random_uuid(),'yt:library:'||floor(extract(epoch from now())/1800)||':'||cid,
        'YouTube',cid,0,'pending','youtube-atom'
      from due where checked is null or checked<now()-interval '30 minutes'
      order by checked nulls first, ord limit 8
    on conflict(slot) do nothing returning id ticket,query channel`,
    [channels],
  );
  let inserted = 0,
    failed = 0;
  const queue = rows.slice();
  async function run() {
    for (let row = queue.shift(); row; row = queue.shift()) {
      const { ticket, channel } = row;
      try {
        if (!Object.hasOwn(channelSubscriptions, channel))
          throw Error("Unknown channel");
        const { items, proof } = await channelFeed(channel);
        const fresh = await unseen(items, 15);
        // One receipt per response. Mark it complete and publish its verified rows atomically.
        const result = await db.query(
          `
          with receipt as (
            update runs set job=$3,charged=0,status='completed'
             where id=$1 and query=$2 and provider='youtube-atom' and source='YouTube'
               and slot like 'yt:library:%' and created>now()-interval '1 minute'
               and reserved=0 and status='pending' and $3 ~ '^atom:[a-f0-9]{64}$'
             returning id
          )
          insert into posts(id,source,published,data,run)
          select item->>'id','YouTube',(item->>'date')::timestamptz,item,receipt.id
          from receipt cross join jsonb_array_elements($4::jsonb) item
          where item->>'creator'=$2 and item->>'source'='YouTube'
            and item->>'id' ~ '^YouTube:[A-Za-z0-9_-]{11}$'
            and item->>'url'='https://www.youtube.com/watch?v='||split_part(item->>'id',':',2)
            and (item->>'date')::timestamptz between now()-interval '7 days 1 minute' and now()+interval '5 minutes'
            and not exists(select from removed where target=item->>'id')
          on conflict(id) do nothing`,
          [ticket, channel, proof, JSON.stringify(fresh)],
        );
        inserted += result.rowCount ?? 0;
      } catch (error) {
        failed++;
        console.warn(
          "Channel check failed",
          error instanceof Error &&
            "code" in error &&
            /^[A-Z0-9]{5}$/.test(String(error.code))
            ? error.code
            : "upstream",
        );
        await db.query(
          "update runs set status='failed',charged=0 where id=$1 and status='pending' and provider='youtube-atom'",
          [ticket],
        );
      }
    }
  }
  await Promise.all([run(), run()]);
  return { requested: rows.length, failed, inserted };
}
