begin;

insert into festival_meta (id, name, venue_label, timezone, starts_at, ends_at, disclaimer, is_demo) values
('litoral_nights_demo', 'LITORAL NIGHTS (Demo Festival)', 'Demo coastal grounds near Costinești', 'Europe/Bucharest',
 '2027-07-08T13:00:00Z', '2027-07-11T03:00:00Z',
 'Synthetic demo data. Not affiliated with any real festival, artist or vendor.', true);

insert into zones (id, name, kind, x, y, sort_order) values
('main_stage',        'Main Stage',         'stage',      720, 220, 1),
('trap_stage',        'Trap Stage',         'stage',      250, 240, 2),
('electronic_tent',   'Electronic Tent',    'stage',      760, 660, 3),
('food_west',         'Food Court West',    'food_court', 300, 520, 4),
('food_east',         'Food Court East',    'food_court', 620, 460, 5),
('hydration_central', 'Hydration Central',  'hydration',  480, 380, 6),
('first_aid_north',   'First Aid North',    'first_aid',  480, 140, 7),
('main_entrance',     'Main Entrance',      'entrance',   180, 840, 8),
('shuttle_hub',       'Shuttle Hub',        'transport',  330, 930, 9),
('gate_b',            'Gate B · Rideshare', 'transport',  640, 900, 10);

insert into zone_edges (id, from_zone_id, to_zone_id, walking_minutes, note) values
('e01', 'main_entrance',     'shuttle_hub',       3, 'Outside the fence'),
('e02', 'food_west',         'main_entrance',     5, 'Through the main gate chokepoint'),
('e03', 'gate_b',            'main_entrance',     6, 'Outside perimeter path'),
('e04', 'gate_b',            'shuttle_hub',       5, 'Outside the fence'),
('e05', 'electronic_tent',   'gate_b',            4, 'Through the Gate B lane'),
('e06', 'food_west',         'trap_stage',        4, null),
('e07', 'food_west',         'hydration_central', 3, null),
('e08', 'hydration_central', 'trap_stage',        4, null),
('e09', 'first_aid_north',   'trap_stage',        4, null),
('e10', 'first_aid_north',   'hydration_central', 4, null),
('e11', 'food_east',         'hydration_central', 3, null),
('e12', 'hydration_central', 'main_stage',        5, 'Crowd-slowed approach'),
('e13', 'first_aid_north',   'main_stage',        4, null),
('e14', 'food_east',         'main_stage',        4, null),
('e15', 'electronic_tent',   'food_east',         4, null),
('e16', 'electronic_tent',   'main_stage',        7, 'Beach promenade');

insert into pois (id, zone_id, name, category, x, y) values
('water_central',    'hydration_central', 'Hydration Central Taps',   'water',        480, 380),
('water_main',       'main_stage',        'Water Point Main Stage',   'water',        760, 270),
('water_trap',       'trap_stage',        'Water Point Trap Stage',   'water',        290, 206),
('toilets_west',     'food_west',         'Toilets West',             'toilets',      236, 566),
('toilets_east',     'food_east',         'Toilets East',             'toilets',      700, 530),
('toilets_north',    'first_aid_north',   'Toilets North',            'toilets',      420, 150),
('toilets_gate',     'main_entrance',     'Toilets Main Gate',        'toilets',      140, 790),
('fa_north_tent',    'first_aid_north',   'First Aid North Tent',     'first_aid',    480, 140),
('fa_south_post',    'electronic_tent',   'First Aid South Post',     'first_aid',    716, 716),
('sec_main_gate',    'main_entrance',     'Security Post Main Gate',  'security',     206, 866),
('sec_main_stage',   'main_stage',        'Security Post Main Stage', 'security',     676, 196),
('stop_shuttles',    'shuttle_hub',       'Shuttle Bays S1 / S2',     'shuttle_stop', 330, 930),
('stop_local_bus',   'shuttle_hub',       'Local Bus Stop',           'shuttle_stop', 284, 956),
('rideshare_gate_b', 'gate_b',            'Rideshare Pickup Gate B',  'rideshare',    640, 900);

insert into artists (id, name, genre) values
('tomis_wave',        'Tomis Wave',        'indie pop'),
('ruxi_b',            'Ruxi B',            'pop'),
('vlad_ardeal',       'Vlad Ardeal',       'hip-hop'),
('kronos_808',        'KRONOS 808',        'trap'),
('nord2sud',          'Nord2Sud',          'rap'),
('farul_nou',         'Farul Nou',         'trap'),
('mara_lux',          'Mara Lux',          'r&b'),
('sapte_valuri',      'Șapte Valuri',      'rap'),
('briza_soundsystem', 'Briza Soundsystem', 'house'),
('dj_sirena',         'DJ Sirena',         'techno'),
('ecou_modular',      'Ecou Modular',      'melodic techno');

insert into performances (id, artist_id, stage_zone_id, starts_at, ends_at) values
('p_main_1', 'tomis_wave',        'main_stage',      '2027-07-09T19:00:00Z', '2027-07-09T20:15:00Z'),
('p_main_2', 'ruxi_b',            'main_stage',      '2027-07-09T20:30:00Z', '2027-07-09T21:30:00Z'),
('p_main_3', 'vlad_ardeal',       'main_stage',      '2027-07-09T21:45:00Z', '2027-07-09T22:30:00Z'),
('p_main_4', 'kronos_808',        'main_stage',      '2027-07-09T22:45:00Z', '2027-07-10T00:00:00Z'),
('p_trap_1', 'nord2sud',          'trap_stage',      '2027-07-09T19:30:00Z', '2027-07-09T20:30:00Z'),
('p_trap_2', 'farul_nou',         'trap_stage',      '2027-07-09T20:45:00Z', '2027-07-09T21:45:00Z'),
('p_trap_3', 'mara_lux',          'trap_stage',      '2027-07-09T22:00:00Z', '2027-07-09T22:50:00Z'),
('p_trap_4', 'sapte_valuri',      'trap_stage',      '2027-07-09T23:00:00Z', '2027-07-10T00:00:00Z'),
('p_elec_1', 'briza_soundsystem', 'electronic_tent', '2027-07-09T19:00:00Z', '2027-07-09T21:00:00Z'),
('p_elec_2', 'dj_sirena',         'electronic_tent', '2027-07-09T21:15:00Z', '2027-07-09T23:00:00Z'),
('p_elec_3', 'ecou_modular',      'electronic_tent', '2027-07-09T23:00:00Z', '2027-07-10T01:00:00Z');

insert into vendors (id, zone_id, name, category, kind, description, x, y, throughput_people_per_10min, baseline_queue_minutes, prep_minutes) values
('street_burger_west', 'food_west',       'Street Burger West',     'food',   'burger_grill',   'Smash burgers and hot dogs off the grill.', 262, 498, 30,  4, 5),
('wrap_roll_west',     'food_west',       'Wrap & Roll West',       'food',   'wrap_stand',     'Fast wraps and one gluten-free bowl.',      300, 562, 45,  3, 4),
('covrig_co_west',     'food_west',       'Covrig & Co West',       'food',   'snack_kiosk',    'Warm covrigi, grab and go.',                340, 498, 60,  2, 1),
('bar_litoral_west',   'food_west',       'Bar Litoral West',       'drinks', 'drinks_bar',     'Draft beer, lemonade, water.',              344, 552, 80,  5, 1),
('veggie_lab_east',    'food_east',       'Veggie Lab East',        'food',   'veggie_kitchen', 'Vegan and vegetarian bowls and toasts.',    584, 436, 40,  2, 4),
('langos_mare_east',   'food_east',       'Langoș de la Mare East', 'food',   'langos_stand',   'Fried langoș, savory and sweet.',           622, 502, 35,  9, 3),
('mici_grill_east',    'food_east',       'Mici & Grill East',      'food',   'grill',          'Mici, pork neck and sausages.',             660, 436, 30, 11, 6),
('pizza_felie_east',   'food_east',       'Pizza la Felie East',    'food',   'pizza_slice',    'Pizza by the slice.',                       664, 490, 50,  6, 2),
('bar_val_east',       'food_east',       'Bar Val East',           'drinks', 'drinks_bar',     'Draft beer, spritz, water.',                580, 490, 80,  4, 1),
('gelato_tent',        'electronic_tent', 'Gelato & Clătite Tent',  'food',   'dessert',        'Gelato, sorbet and crêpes.',                800, 704, 40,  3, 2),
('espresso_poarta',    'main_entrance',   'Espresso la Poartă',     'drinks', 'coffee',         'Coffee and croissants at the gate.',        216, 806, 50,  2, 2),
('bar_trap',           'trap_stage',      'Bar Trap',               'drinks', 'drinks_bar',     'Beer, energy drinks, water.',               212, 286, 80,  7, 1);

insert into menu_items (id, vendor_id, name, category, price_bani, dietary_tags, allergens, sort_order) values
('sbw_hot_dog',          'street_burger_west', 'Hot Dog Clasic',                'main',    1200, '{}',                                       '{gluten,mustard}',                  1),
('sbw_smash_burger',     'street_burger_west', 'Smash Burger Vită',             'main',    2400, '{}',                                       '{gluten,milk,eggs,mustard,sesame}', 2),
('sbw_chicken_burger',   'street_burger_west', 'Burger Crispy Pui',             'main',    2200, '{halal}',                                  '{gluten,eggs,milk}',                3),
('sbw_fries',            'street_burger_west', 'Cartofi Prăjiți',               'snack',   1000, '{vegan,vegetarian}',                       '{}',                                4),
('wrw_falafel_wrap',     'wrap_roll_west',     'Wrap Falafel',                  'main',    1400, '{vegan,vegetarian}',                       '{gluten,sesame}',                   1),
('wrw_chicken_wrap',     'wrap_roll_west',     'Wrap Pui la Grătar',            'main',    1600, '{halal}',                                  '{gluten,milk}',                     2),
('wrw_beef_wrap',        'wrap_roll_west',     'Wrap Vită & Cheddar',           'main',    1900, '{}',                                       '{gluten,milk,mustard}',             3),
('wrw_gf_bowl',          'wrap_roll_west',     'Bowl Pui fără Gluten',          'main',    2100, '{gluten_free,halal}',                      '{milk}',                            4),
('ccw_covrig_sare',      'covrig_co_west',     'Covrig cu Sare',                'snack',    500, '{vegan,vegetarian}',                       '{gluten,sesame}',                   1),
('ccw_covrig_cascaval',  'covrig_co_west',     'Covrig cu Cașcaval',            'snack',    800, '{vegetarian}',                             '{gluten,milk}',                     2),
('ccw_covridog',         'covrig_co_west',     'Covridog',                      'snack',   1000, '{}',                                       '{gluten,mustard}',                  3),
('blw_beer',             'bar_litoral_west',   'Bere Draft 400 ml',             'drink',   1500, '{vegan,vegetarian}',                       '{gluten}',                          1),
('blw_lemonade',         'bar_litoral_west',   'Limonadă cu Mentă',             'drink',   1400, '{vegan,vegetarian,gluten_free,halal}',     '{}',                                2),
('blw_water',            'bar_litoral_west',   'Apă Plată 500 ml',              'drink',    800, '{vegan,vegetarian,gluten_free,halal}',     '{}',                                3),
('vle_halloumi_toast',   'veggie_lab_east',    'Toast cu Halloumi',             'main',    1400, '{vegetarian}',                             '{gluten,milk}',                     1),
('vle_falafel_bowl',     'veggie_lab_east',    'Bowl Hummus & Falafel',         'main',    1600, '{vegan,vegetarian}',                       '{sesame}',                          2),
('vle_buddha_bowl',      'veggie_lab_east',    'Buddha Bowl Quinoa',            'main',    2200, '{vegan,vegetarian,gluten_free}',           '{soy,sesame}',                      3),
('vle_smoothie',         'veggie_lab_east',    'Smoothie Mango',                'drink',   1500, '{vegan,vegetarian,gluten_free}',           '{}',                                4),
('lme_langos_simplu',    'langos_mare_east',   'Langoș Simplu cu Usturoi',      'main',    1000, '{vegan,vegetarian}',                       null,                                1),
('lme_langos_branza',    'langos_mare_east',   'Langoș cu Brânză și Smântână',  'main',    1500, '{vegetarian}',                             null,                                2),
('lme_langos_ciocolata', 'langos_mare_east',   'Langoș cu Cremă de Ciocolată',  'dessert', 1600, '{vegetarian}',                             null,                                3),
('mge_mici',             'mici_grill_east',    'Mici (3 buc) cu Muștar',        'main',    2000, '{}',                                       '{mustard}',                         1),
('mge_ceafa',            'mici_grill_east',    'Ceafă la Grătar cu Cartofi',    'main',    2800, '{gluten_free}',                            '{}',                                2),
('mge_carnati',          'mici_grill_east',    'Cârnați la Grătar',             'main',    2400, '{}',                                       null,                                3),
('pfe_margherita',       'pizza_felie_east',   'Felie Margherita',              'main',    1600, '{vegetarian}',                             '{gluten,milk}',                     1),
('pfe_marinara',         'pizza_felie_east',   'Felie Marinara',                'main',    1600, '{vegan,vegetarian}',                       '{gluten}',                          2),
('pfe_diavola',          'pizza_felie_east',   'Felie Diavola',                 'main',    1900, '{}',                                       '{gluten,milk}',                     3),
('bve_beer',             'bar_val_east',       'Bere Draft 400 ml',             'drink',   1500, '{vegan,vegetarian}',                       '{gluten}',                          1),
('bve_spritz',           'bar_val_east',       'Șpriț de Vară',                 'drink',   2200, '{vegan,vegetarian,gluten_free}',           '{sulphites}',                       2),
('bve_water',            'bar_val_east',       'Apă Plată 500 ml',              'drink',    800, '{vegan,vegetarian,gluten_free,halal}',     '{}',                                3),
('glt_gelato',           'gelato_tent',        'Gelato 2 Cupe',                 'dessert', 1400, '{vegetarian,gluten_free}',                 '{milk}',                            1),
('glt_sorbet',           'gelato_tent',        'Sorbet de Lămâie',              'dessert', 1200, '{vegan,vegetarian,gluten_free}',           '{}',                                2),
('glt_clatita',          'gelato_tent',        'Clătită cu Dulceață',           'dessert', 1300, '{vegetarian}',                             '{gluten,milk,eggs}',                3),
('esp_espresso',         'espresso_poarta',    'Espresso',                      'drink',    900, '{vegan,vegetarian,gluten_free,halal}',     '{}',                                1),
('esp_flat_white',       'espresso_poarta',    'Flat White',                    'drink',   1400, '{vegetarian,gluten_free}',                 '{milk}',                            2),
('esp_croissant',        'espresso_poarta',    'Croissant cu Unt',              'snack',   1100, '{vegetarian}',                             '{gluten,milk,eggs}',                3),
('btr_beer',             'bar_trap',           'Bere Draft 400 ml',             'drink',   1500, '{vegan,vegetarian}',                       '{gluten}',                          1),
('btr_energy',           'bar_trap',           'Energizant 250 ml',             'drink',   1300, '{vegan,vegetarian,gluten_free}',           '{}',                                2),
('btr_water',            'bar_trap',           'Apă Plată 500 ml',              'drink',    800, '{vegan,vegetarian,gluten_free,halal}',     '{}',                                3);

insert into transport_routes (id, name, kind, destination, pickup_zone_id, pickup_poi_id, fare_bani, provenance, note) values
('s1_constanta',     'Shuttle S1 → Constanța Gară', 'shuttle',   'Constanța Gară', 'shuttle_hub', 'stop_shuttles',    2500, 'static_schedule', 'Demo timetable'),
('s2_mamaia',        'Shuttle S2 → Mamaia',         'shuttle',   'Mamaia',         'shuttle_hub', 'stop_shuttles',    3000, 'static_schedule', 'Demo timetable'),
('local_costinesti', 'Local → Costinești Gară',     'bus',       'Costinești Gară','shuttle_hub', 'stop_local_bus',    500, 'static_schedule', 'Demo timetable'),
('rideshare_gate_b', 'Rideshare Gate B',            'rideshare', 'On demand',      'gate_b',      'rideshare_gate_b', null, 'static_schedule', 'Pickup zone only, no timetable');

insert into transport_departures (id, route_id, departs_at, is_last_of_night) values
('dep_s1_constanta_2000',     's1_constanta',     '2027-07-09T17:00:00Z', false),
('dep_s1_constanta_2030',     's1_constanta',     '2027-07-09T17:30:00Z', false),
('dep_s1_constanta_2100',     's1_constanta',     '2027-07-09T18:00:00Z', false),
('dep_s1_constanta_2130',     's1_constanta',     '2027-07-09T18:30:00Z', false),
('dep_s1_constanta_2200',     's1_constanta',     '2027-07-09T19:00:00Z', false),
('dep_s1_constanta_2230',     's1_constanta',     '2027-07-09T19:30:00Z', false),
('dep_s1_constanta_2300',     's1_constanta',     '2027-07-09T20:00:00Z', false),
('dep_s1_constanta_2330',     's1_constanta',     '2027-07-09T20:30:00Z', false),
('dep_s1_constanta_0000',     's1_constanta',     '2027-07-09T21:00:00Z', false),
('dep_s1_constanta_0030',     's1_constanta',     '2027-07-09T21:30:00Z', false),
('dep_s1_constanta_0100',     's1_constanta',     '2027-07-09T22:00:00Z', false),
('dep_s1_constanta_0130',     's1_constanta',     '2027-07-09T22:30:00Z', false),
('dep_s1_constanta_0200',     's1_constanta',     '2027-07-09T23:00:00Z', false),
('dep_s1_constanta_0230',     's1_constanta',     '2027-07-09T23:30:00Z', false),
('dep_s1_constanta_0300',     's1_constanta',     '2027-07-10T00:00:00Z', false),
('dep_s1_constanta_0330',     's1_constanta',     '2027-07-10T00:30:00Z', true),
('dep_s2_mamaia_2020',        's2_mamaia',        '2027-07-09T17:20:00Z', false),
('dep_s2_mamaia_2100',        's2_mamaia',        '2027-07-09T18:00:00Z', false),
('dep_s2_mamaia_2140',        's2_mamaia',        '2027-07-09T18:40:00Z', false),
('dep_s2_mamaia_2220',        's2_mamaia',        '2027-07-09T19:20:00Z', false),
('dep_s2_mamaia_2300',        's2_mamaia',        '2027-07-09T20:00:00Z', false),
('dep_s2_mamaia_2340',        's2_mamaia',        '2027-07-09T20:40:00Z', false),
('dep_s2_mamaia_0020',        's2_mamaia',        '2027-07-09T21:20:00Z', false),
('dep_s2_mamaia_0100',        's2_mamaia',        '2027-07-09T22:00:00Z', false),
('dep_s2_mamaia_0140',        's2_mamaia',        '2027-07-09T22:40:00Z', false),
('dep_s2_mamaia_0220',        's2_mamaia',        '2027-07-09T23:20:00Z', false),
('dep_s2_mamaia_0300',        's2_mamaia',        '2027-07-10T00:00:00Z', false),
('dep_s2_mamaia_0340',        's2_mamaia',        '2027-07-10T00:40:00Z', true),
('dep_local_costinesti_2025', 'local_costinesti', '2027-07-09T17:25:00Z', false),
('dep_local_costinesti_2125', 'local_costinesti', '2027-07-09T18:25:00Z', false),
('dep_local_costinesti_2225', 'local_costinesti', '2027-07-09T19:25:00Z', false),
('dep_local_costinesti_2325', 'local_costinesti', '2027-07-09T20:25:00Z', false),
('dep_local_costinesti_0025', 'local_costinesti', '2027-07-09T21:25:00Z', false),
('dep_local_costinesti_0125', 'local_costinesti', '2027-07-09T22:25:00Z', false),
('dep_local_costinesti_0225', 'local_costinesti', '2027-07-09T23:25:00Z', false),
('dep_local_costinesti_0325', 'local_costinesti', '2027-07-10T00:25:00Z', true);

insert into personas (id, display_name, tagline, language, home_zone_id, dietary, default_group_size, initial_budget_bani, wallet_access_default) values
('a1111111-1111-4111-8111-111111111111', 'Andrei Popa', 'Solo, tight budget',    'ro', 'hydration_central', '{}',            1, 15000, true),
('b2222222-2222-4222-8222-222222222222', 'Ioana Marin', 'Vegan, plans for four', 'ro', 'trap_stage',        '{vegan}',       4, 40000, true),
('c3333333-3333-4333-8333-333333333333', 'Sam Carter',  'International visitor', 'en', 'main_entrance',     '{gluten_free}', 2, 60000, true);

insert into persona_favorite_artists (persona_id, artist_id, priority) values
('a1111111-1111-4111-8111-111111111111', 'kronos_808',   1),
('a1111111-1111-4111-8111-111111111111', 'sapte_valuri', 2),
('a1111111-1111-4111-8111-111111111111', 'ecou_modular', 3),
('b2222222-2222-4222-8222-222222222222', 'mara_lux',     1),
('b2222222-2222-4222-8222-222222222222', 'ecou_modular', 2),
('c3333333-3333-4333-8333-333333333333', 'kronos_808',   1),
('c3333333-3333-4333-8333-333333333333', 'dj_sirena',    2);

insert into news_items (kind, title, body, vendor_id, is_seed, created_at) values
('announcement', 'Welcome to LITORAL NIGHTS (demo)', 'Synthetic demo festival. Lineup, prices and queues are simulated.', null, true, now()),
('safety',       'Free water at 3 points',           'Refill at Hydration Central, Main Stage and Trap Stage.',         null, true, now() + interval '1 millisecond');

insert into demo_clock (id, mode, pinned_festival_time, pinned_at) values
(1, 'pinned', '2027-07-09T22:20:00Z', now());

commit;
