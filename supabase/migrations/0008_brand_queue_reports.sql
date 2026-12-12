-- 0008: crowd queue reports for every NIBIRU food brand (Queue Report screen on the phone).
-- The organizer panel reads them through GET /organizer/queue-reports. Safe to re-run.
create table if not exists brand_queue_reports (
  id            uuid primary key default gen_random_uuid(),
  brand_id      text not null,
  stand_id      text,
  bucket        text not null check (bucket in ('0-5','5-10','10-20','20+')),
  minutes       integer not null check (minutes >= 0),
  note          text check (char_length(note) <= 140),
  reporter_key  text not null,
  is_demo       boolean not null default true,
  created_at    timestamptz not null default now()
);
create index if not exists brand_queue_reports_brand_created_idx on brand_queue_reports (brand_id, created_at desc);
create index if not exists brand_queue_reports_created_idx on brand_queue_reports (created_at desc);
alter table brand_queue_reports enable row level security;  -- only the backend's service role reads/writes
