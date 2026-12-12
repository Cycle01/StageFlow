# Database Cheatsheet (Supabase SQL Editor)

Quick diagnostic queries for inspecting live state on `iklyjzqfnopygiasrril` during development and rehearsals.

## 1. Active Organizer Overrides
```sql
select id, vendor_id, queue_minutes, reason, created_at
from organizer_overrides
where cleared_at is null
order by created_at desc;
```

## 2. Active Flash Offers
```sql
select id, vendor_id, title, discount_percent, starts_at, ends_at
from flash_offers
where deactivated_at is null
  and starts_at <= now()
  and now() < ends_at
order by ends_at asc;
```

## 3. Crowd Reports (Last 15 Real Minutes per Vendor)
Takes each reporter's most recent report in the 15-minute window, matching `QueueReadService` (`MAP.md §6.1`):
```sql
with latest_per_reporter as (
  select distinct on (vendor_id, reporter_key)
    vendor_id, reporter_key, bucket, minutes, created_at
  from queue_reports
  where created_at >= now() - interval '15 minutes'
  order by vendor_id, reporter_key, created_at desc
)
select
  vendor_id,
  count(*) as sample_size,
  round(percentile_cont(0.5) within group (order by minutes)) as median_minutes,
  max(created_at) as latest_report_at
from latest_per_reporter
group by vendor_id
order by vendor_id;
```

## 4. AI Recommendation Events / Routed Load (Last 10 Real Minutes)
Uses each actor's **most recent** recommendation event in the 10-minute window (`MAP.md §6.4`):
```sql
with latest_per_actor as (
  select distinct on (actor_key)
    actor_key, vendor_id, group_size, source, created_at
  from ai_recommendation_events
  where created_at >= now() - interval '10 minutes'
  order by actor_key, created_at desc
)
select
  v.id as vendor_id,
  coalesce(sum(l.group_size), 0) as routed_people_10min,
  count(l.actor_key) as routed_groups_10min,
  v.throughput_people_per_10min
from vendors v
left join latest_per_actor l on l.vendor_id = v.id
group by v.id, v.throughput_people_per_10min
order by routed_people_10min desc, v.id;
```

## 5. Current `demo_clock` & Computed Festival Time
```sql
select
  mode,
  pinned_festival_time,
  pinned_at,
  case
    when mode = 'live' then now()
    else pinned_festival_time + (now() - pinned_at)
  end as festival_now_utc,
  (case
    when mode = 'live' then now()
    else pinned_festival_time + (now() - pinned_at)
  end) at time zone 'Europe/Bucharest' as festival_now_local,
  updated_at
from demo_clock
where id = 1;
```

## 6. Wallet Totals per Persona
```sql
select
  p.id as persona_id,
  p.display_name,
  p.initial_budget_bani,
  coalesce(sum(w.amount_bani), 0) as spent_bani,
  p.initial_budget_bani - coalesce(sum(w.amount_bani), 0) as remaining_bani,
  count(w.id) as expense_count
from personas p
left join wallet_expenses w on w.persona_id = p.id
group by p.id, p.display_name, p.initial_budget_bani
order by p.id;
```
