-- UTC. Active readers viewed posts or tried a feed build, including zero matches.
-- Count each pseudonymous browser or account once per day across outcomes.
select day,
  count(distinct reader) as build_users,
  count(distinct reader) filter (where event='build_matches') as with_matches,
  count(distinct reader) - count(distinct reader) filter (where event='build_matches') as empty_only
from metrics where event in ('build_empty','build_matches')
group by day order by day desc;

with visits as (select distinct reader,day from metrics where event in ('read','build_empty','build_matches')),
first_day as(select reader,min(day) first_seen from visits group by reader)
select first_seen,count(*) readers,
 count(*) filter(where exists(select from visits v where v.reader=f.reader and day=first_seen+1)) d1,
 count(*) filter(where exists(select from visits v where v.reader=f.reader and day=first_seen+7)) d7
from first_day f group by first_seen order by first_seen desc;
with readers as(select reader,count(distinct day) days from metrics where day>=(now() at time zone 'utc')::date-6 and event in ('read','build_empty','build_matches') group by reader)
select count(*) active_readers,count(*) filter(where days>=2) weekly_returning_readers,
(select sum(charged) from runs where created>=date_trunc('day',now() at time zone 'utc') at time zone 'utc'-interval '6 days')/nullif(count(*),0) cost_per_active from readers;
select day,event,feed,count(distinct reader) people from metrics group by day,event,feed order by day desc,event;

-- First interaction and return to the same public feed after a referral.
select first_use,count(*) activated from (
 select reader,min(day) first_use from metrics where event in ('open','opened','liked','less','saved','follow','remix','useful') group by reader
) activation group by first_use order by first_use desc;
with referrals as (select reader,feed,min(day) first_seen from metrics where event='referred' and feed<>'' group by reader,feed)
select feed,count(*) referred,
 count(*) filter(where exists(select from metrics m where m.reader=r.reader and m.feed=r.feed and m.day=r.first_seen+1 and m.event='read')) d1,
 count(*) filter(where exists(select from metrics m where m.reader=r.reader and m.feed=r.feed and m.day=r.first_seen+7 and m.event='read')) d7
from referrals r group by feed;

-- First guest Home builds. Same UTC day, one observation per guest browser.
-- Separate from the organizer's verified user count. A session spanning
-- midnight may have its results on the next day.
with guest_day as (
  select day,reader,
    bool_or(event='guest_landing') as landed,
    bool_or(event='guest_build') as built,
    bool_or(event='guest_matches') as matched
  from metrics where event in ('guest_landing','guest_build','guest_matches')
  group by day,reader
)
select day, count(*) as guest_landings,
  count(*) filter (where built) as builds_requested,
  count(*) filter (where built and matched) as saw_matches,
  count(*) filter (where not built) as without_request,
  -- Missing confirmation also includes abandoned or interrupted builds.
  count(*) filter (where built and not matched) as without_confirmed_match,
  round(100.0 * count(*) filter (where built and matched) / nullif(count(*) filter(where built),0),1) as request_to_match_pct,
  round(100.0 * count(*) filter (where built and matched) / count(*),1) as activation_pct
from guest_day where landed group by day order by day desc;

-- Daily unique event counts. One person may open multiple links.
-- Sender and recipient groups are separate. Topic and pick IDs are not tracked.
with readers as (
 select day,reader,
  bool_or(event='picks_open') as opened,
  bool_or(event='picks_done') as finished,
  bool_or(event='picks_share') as shared,
  bool_or(event='picks_visit') as recipient,
  bool_or(event='picks_start') as started,
  bool_or(event='picks_matches') as matched,
  bool_or(event='topic_share') as copied_topics,
  bool_or(event='topic_open') as opened_topics,
  bool_or(event='topic_matches') as matched_topics
 from metrics where event ~ '^(topic|picks)_' group by day,reader
)
select day,
 count(*) filter(where opened) as opened_picks,
 count(*) filter(where finished) as finished_picks,
 count(*) filter(where shared) as shared_picks,
 count(*) filter(where recipient) as recipients,
 count(*) filter(where recipient and started) as tried_remix,
 count(*) filter(where recipient and matched) as received_matches,
 count(*) filter(where copied_topics) as copied_topics,
 count(*) filter(where opened_topics) as topic_visitors,
 count(*) filter(where opened_topics and matched_topics) as topic_matches
from readers group by day order by day desc;

-- Report next-day returns only after the full next UTC day has elapsed.
with first_match as (
 select reader,min(day) as started from metrics where event='build_matches' group by reader
)
select started,count(*) as first_builders,
 count(*) filter(where exists(
   select from metrics m where m.reader=b.reader and m.day=b.started+1
    and m.event in ('read','build_matches','picks_open')
 )) as returned_next_day
from first_match b where started < (now() at time zone 'UTC')::date-1
group by started order by started desc;
