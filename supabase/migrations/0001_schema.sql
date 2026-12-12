create extension if not exists pgcrypto;

-- ---------- static tables (loaded once into the backend festival pack) ----------

create table festival_meta (
  id            text primary key,
  name          text not null,
  venue_label   text not null,
  timezone      text not null default 'Europe/Bucharest',
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  disclaimer    text not null,
  is_demo       boolean not null default true
);

create table zones (
  id            text primary key,
  name          text not null,
  kind          text not null check (kind in ('stage','food_court','entrance','transport','first_aid','hydration')),
  x             integer not null check (x between 0 and 1000),
  y             integer not null check (y between 0 and 1000),
  sort_order    integer not null,
  is_demo       boolean not null default true
);

create table zone_edges (
  id              text primary key,
  from_zone_id    text not null references zones(id),
  to_zone_id      text not null references zones(id),
  walking_minutes integer not null check (walking_minutes > 0),
  note            text,
  is_demo         boolean not null default true,
  check (from_zone_id < to_zone_id),
  unique (from_zone_id, to_zone_id)
);

create table pois (
  id            text primary key,
  zone_id       text not null references zones(id),
  name          text not null,
  category      text not null check (category in ('water','toilets','first_aid','security','shuttle_stop','rideshare')),
  x             integer not null check (x between 0 and 1000),
  y             integer not null check (y between 0 and 1000),
  is_demo       boolean not null default true
);

create table artists (
  id            text primary key,
  name          text not null,
  genre         text not null,
  is_demo       boolean not null default true
);

create table performances (
  id            text primary key,
  artist_id     text not null references artists(id),
  stage_zone_id text not null references zones(id),
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  is_demo       boolean not null default true,
  check (ends_at > starts_at)
);

create table vendors (
  id                          text primary key,
  zone_id                     text not null references zones(id),
  name                        text not null,
  category                    text not null check (category in ('food','drinks')),
  kind                        text not null check (kind in ('burger_grill','wrap_stand','snack_kiosk','drinks_bar','veggie_kitchen','langos_stand','grill','pizza_slice','dessert','coffee')),
  description                 text not null,
  x                           integer not null check (x between 0 and 1000),
  y                           integer not null check (y between 0 and 1000),
  throughput_people_per_10min integer not null check (throughput_people_per_10min > 0),
  baseline_queue_minutes      integer check (baseline_queue_minutes >= 0),
  prep_minutes                integer not null check (prep_minutes >= 0),
  is_open                     boolean not null default true,
  is_demo                     boolean not null default true
);

create table menu_items (
  id            text primary key,
  vendor_id     text not null references vendors(id),
  name          text not null,
  category      text not null check (category in ('main','snack','dessert','drink')),
  price_bani    integer not null check (price_bani >= 0),
  dietary_tags  text[] not null default '{}'
                check (dietary_tags <@ array['vegan','vegetarian','halal','gluten_free']::text[]),
  allergens     text[]
                check (allergens is null or allergens <@ array['gluten','crustaceans','eggs','fish','peanuts','soy','milk','nuts','celery','mustard','sesame','sulphites','lupin','molluscs']::text[]),
  is_available  boolean not null default true,
  sort_order    integer not null,
  is_demo       boolean not null default true
);
comment on column menu_items.allergens is 'NULL = unverified (show amber warning). Empty array = verified none.';

create table transport_routes (
  id              text primary key,
  name            text not null,
  kind            text not null check (kind in ('shuttle','bus','rideshare')),
  destination     text not null,
  pickup_zone_id  text not null references zones(id),
  pickup_poi_id   text not null references pois(id),
  fare_bani       integer check (fare_bani >= 0),
  provenance      text not null default 'static_schedule' check (provenance in ('static_schedule','live_update')),
  note            text,
  is_demo         boolean not null default true
);

create table transport_departures (
  id                text primary key,
  route_id          text not null references transport_routes(id),
  departs_at        timestamptz not null,
  is_last_of_night  boolean not null default false,
  is_demo           boolean not null default true
);

create table personas (
  id                    uuid primary key,
  display_name          text not null,
  tagline               text not null,
  language              text not null check (language in ('ro','en')),
  home_zone_id          text not null references zones(id),
  dietary               text[] not null default '{}'
                        check (dietary <@ array['vegan','vegetarian','halal','gluten_free']::text[]),
  default_group_size    integer not null default 1 check (default_group_size between 1 and 20),
  initial_budget_bani   integer not null check (initial_budget_bani >= 0),
  wallet_access_default boolean not null default true,
  is_demo               boolean not null default true
);

create table persona_favorite_artists (
  persona_id  uuid not null references personas(id),
  artist_id   text not null references artists(id),
  priority    integer not null check (priority >= 1),
  primary key (persona_id, artist_id)
);

-- ---------- dynamic tables (queried per request; cleared by Demo Reset) ----------

create table queue_reports (
  id            uuid primary key default gen_random_uuid(),
  vendor_id     text not null references vendors(id),
  persona_id    uuid references personas(id),
  reporter_key  text not null,
  bucket        text not null check (bucket in ('0-5','5-10','10-20','20+')),
  minutes       integer not null check (minutes >= 0),
  is_demo       boolean not null default true,
  created_at    timestamptz not null default now()
);
create index queue_reports_vendor_created_idx on queue_reports (vendor_id, created_at desc);

create table organizer_overrides (
  id             uuid primary key default gen_random_uuid(),
  vendor_id      text not null references vendors(id),
  queue_minutes  integer not null check (queue_minutes between 0 and 120),
  reason         text not null default 'surge_simulation',
  is_demo        boolean not null default true,
  created_at     timestamptz not null default now(),
  cleared_at     timestamptz
);
create unique index organizer_overrides_one_active_idx on organizer_overrides (vendor_id) where cleared_at is null;

create table flash_offers (
  id                uuid primary key default gen_random_uuid(),
  vendor_id         text not null references vendors(id),
  title             text not null,
  discount_percent  integer not null check (discount_percent between 5 and 50),
  starts_at         timestamptz not null default now(),
  ends_at           timestamptz not null,
  deactivated_at    timestamptz,
  is_demo           boolean not null default true,
  created_at        timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index flash_offers_vendor_idx on flash_offers (vendor_id, ends_at desc);

create table news_items (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('announcement','schedule_change','flash_offer','safety')),
  title       text not null,
  body        text not null,
  vendor_id   text references vendors(id),
  is_seed     boolean not null default false,
  is_demo     boolean not null default true,
  created_at  timestamptz not null default now()
);
create index news_items_created_idx on news_items (created_at desc);

create table demo_clock (
  id                    smallint primary key check (id = 1),
  mode                  text not null check (mode in ('live','pinned')),
  pinned_festival_time  timestamptz,
  pinned_at             timestamptz,
  updated_at            timestamptz not null default now(),
  check ((mode = 'live' and pinned_festival_time is null and pinned_at is null)
      or (mode = 'pinned' and pinned_festival_time is not null and pinned_at is not null))
);

create table ai_recommendation_events (
  id          uuid primary key default gen_random_uuid(),
  vendor_id   text not null references vendors(id),
  group_size  integer not null check (group_size between 1 and 20),
  persona_id  uuid references personas(id),
  actor_key   text not null,
  source      text not null check (source in ('ai_chat','ai_voice','smart_finder','simulation')),
  is_demo     boolean not null default true,
  created_at  timestamptz not null default now()
);
create index ai_recommendation_events_vendor_created_idx on ai_recommendation_events (vendor_id, created_at desc);

create table wallet_expenses (
  id           uuid primary key default gen_random_uuid(),
  persona_id   uuid not null references personas(id),
  amount_bani  integer not null check (amount_bani > 0),
  category     text not null check (category in ('food','drinks','transport','other')),
  label        text not null,
  vendor_id    text references vendors(id),
  is_demo      boolean not null default true,
  created_at   timestamptz not null default now()
);
create index wallet_expenses_persona_idx on wallet_expenses (persona_id, created_at desc);

create table plans (
  id          uuid primary key default gen_random_uuid(),
  persona_id  uuid not null unique references personas(id),
  title       text not null,
  items       jsonb not null,
  is_demo     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------- RLS: on everywhere, no policies (service-role key bypasses RLS) ----------

alter table festival_meta            enable row level security;
alter table zones                    enable row level security;
alter table zone_edges               enable row level security;
alter table pois                     enable row level security;
alter table artists                  enable row level security;
alter table performances             enable row level security;
alter table vendors                  enable row level security;
alter table menu_items               enable row level security;
alter table transport_routes         enable row level security;
alter table transport_departures     enable row level security;
alter table personas                 enable row level security;
alter table persona_favorite_artists enable row level security;
alter table queue_reports            enable row level security;
alter table organizer_overrides      enable row level security;
alter table flash_offers             enable row level security;
alter table news_items               enable row level security;
alter table demo_clock               enable row level security;
alter table ai_recommendation_events enable row level security;
alter table wallet_expenses          enable row level security;
alter table plans                    enable row level security;
