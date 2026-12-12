-- 0007_social_staff_emergency.sql — social feed, emergency staff positions, emergency broadcast state.
-- Additive only: no existing table, column or check changes. The backend reads these tables defensively,
-- so every /api/v1 payload keeps working before this migration runs (the new fields are just empty).
-- Owner: Bogdan (news + organizer fence). Apply in the Supabase SQL Editor.

-- Posts the organizer curates from the official social accounts and website (no scraping).
create table if not exists social_posts (
  id            uuid primary key default gen_random_uuid(),
  source        text not null check (source in ('instagram','tiktok','facebook','website','organizer')),
  account       text not null,                                   -- e.g. 'nibiru.universe', 'beachplease.festival'
  kind          text not null check (kind in ('photo','video','artist_announcement','news')),
  caption       text not null default '',
  artist_name   text,                                            -- set for artist announcements
  url           text,                                            -- link to the original post
  image_url     text,                                            -- public image (Supabase Storage bucket 'social')
  published_at  timestamptz not null default now(),
  is_pinned     boolean not null default false,
  is_hidden     boolean not null default false,
  is_seed       boolean not null default false,
  created_at    timestamptz not null default now()
);
create index if not exists social_posts_published_idx on social_posts (published_at desc);

-- Live positions of emergency staff, editable in the organizer panel.
-- px/py are pixels on the official 2026 map image (mobile/assets/map/nibiru_official_2026.jpg),
-- the same space the app's emergency layer already uses (mobile/data/emergencyStaff.ts).
create table if not exists staff_positions (
  id          text primary key,
  kind        text not null check (kind in ('medic','police','fire','steward','help_desk')),
  name        text not null,
  px          integer not null,
  py          integer not null,
  active      boolean not null default true,
  updated_at  timestamptz not null default now()
);

-- One row: is an emergency broadcast active right now?
create table if not exists emergency_state (
  id          smallint primary key check (id = 1),
  active      boolean not null default false,
  title       text not null default '',
  body        text not null default '',
  started_at  timestamptz,
  ended_at    timestamptz,
  updated_at  timestamptz not null default now()
);
insert into emergency_state (id, active) values (1, false) on conflict (id) do nothing;

-- Starting staff positions (same as the app's former demo layer).
insert into staff_positions (id, kind, name, px, py) values
  ('fire_nw_gate',    'fire',    'Fire crew · NW gate',          1625,  545),
  ('fire_arena',      'fire',    'Fire crew · Arena side',       2330, 1700),
  ('fire_se_gate',    'fire',    'Fire crew · Beach gate',       3330, 1790),
  ('steward_plaza',   'steward', 'Stewards · Central Plaza',     2420, 1180),
  ('steward_central', 'steward', 'Stewards · Central Stage',     3120,  760),
  ('steward_food',    'steward', 'Stewards · Food Corner East',  2900, 1120)
on conflict (id) do nothing;

alter table social_posts enable row level security;
alter table staff_positions enable row level security;
alter table emergency_state enable row level security;
-- The backend uses the service-role key (bypasses RLS), like every other table (MAP.md §2.8).
