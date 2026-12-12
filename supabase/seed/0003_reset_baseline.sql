begin;

delete from queue_reports;
delete from organizer_overrides;
delete from flash_offers;
delete from ai_recommendation_events;
delete from wallet_expenses;
delete from plans;
delete from news_items where is_seed = false;

insert into wallet_expenses (persona_id, amount_bani, category, label, vendor_id, created_at) values
('a1111111-1111-4111-8111-111111111111', 2500, 'transport', 'Shuttle S1',           null,              now() - interval '90 minutes'),
('a1111111-1111-4111-8111-111111111111', 1500, 'drinks',    'Bere Draft 400 ml',    'bar_trap',        now() - interval '40 minutes'),
('b2222222-2222-4222-8222-222222222222', 2200, 'food',      'Buddha Bowl Quinoa',   'veggie_lab_east', now() - interval '90 minutes'),
('b2222222-2222-4222-8222-222222222222', 1500, 'drinks',    'Smoothie Mango',       'veggie_lab_east', now() - interval '40 minutes'),
('c3333333-3333-4333-8333-333333333333', 3000, 'transport', 'Shuttle S2',           null,              now() - interval '90 minutes'),
('c3333333-3333-4333-8333-333333333333', 2100, 'food',      'Bowl Pui fără Gluten', 'wrap_roll_west',  now() - interval '40 minutes');

insert into demo_clock (id, mode, pinned_festival_time, pinned_at, updated_at)
values (1, 'pinned', '2027-07-09T22:20:00Z', now(), now())
on conflict (id) do update
set mode = excluded.mode,
    pinned_festival_time = excluded.pinned_festival_time,
    pinned_at = excluded.pinned_at,
    updated_at = excluded.updated_at;

commit;
