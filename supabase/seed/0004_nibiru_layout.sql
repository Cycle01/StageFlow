-- 0004_nibiru_layout.sql: update live DB venue layout to real NIBIRU festival park
begin;

update zones set name = 'Nibiru Arena', x = 517, y = 669, sort_order = 1 where id = 'main_stage';
update zones set name = 'Nibiru Central Stage', x = 746, y = 393, sort_order = 2 where id = 'trap_stage';
update zones set name = 'The Bus Music Spot', x = 365, y = 498, sort_order = 3 where id = 'electronic_tent';
update zones set name = 'Food Corner North', x = 518, y = 380, sort_order = 4 where id = 'food_west';
update zones set name = 'Food Corner East', x = 660, y = 502, sort_order = 5 where id = 'food_east';
update zones set name = 'Central Plaza', x = 471, y = 519, sort_order = 6 where id = 'hydration_central';
update zones set name = 'Medical Tent North-West', x = 196, y = 480, sort_order = 7 where id = 'first_aid_north';
update zones set name = 'Main Entrance (Acces Rapid North-West)', x = 200, y = 314, sort_order = 8 where id = 'main_entrance';
update zones set name = 'Bus Station (Statie Autobuz)', x = 23, y = 262, sort_order = 9 where id = 'shuttle_hub';
update zones set name = 'Gate B · Beach Entrance (Acces Rapid South-East)', x = 780, y = 738, sort_order = 10 where id = 'gate_b';

delete from zone_edges;
insert into zone_edges (id, from_zone_id, to_zone_id, walking_minutes, note, is_demo) values
  ('e01', 'main_entrance', 'shuttle_hub', 3, 'Outside the fence, across the railway crossing', true),
  ('e02', 'food_west', 'main_entrance', 4, 'Through the north-west gate', true),
  ('e03', 'first_aid_north', 'main_entrance', 3, null, true),
  ('e04', 'electronic_tent', 'first_aid_north', 2, null, true),
  ('e05', 'electronic_tent', 'food_west', 4, null, true),
  ('e06', 'electronic_tent', 'hydration_central', 2, null, true),
  ('e07', 'electronic_tent', 'main_stage', 4, 'Past the planet lawn', true),
  ('e08', 'food_west', 'hydration_central', 2, null, true),
  ('e09', 'food_west', 'trap_stage', 3, 'North stall row', true),
  ('e10', 'food_east', 'food_west', 4, null, true),
  ('e11', 'food_east', 'hydration_central', 4, null, true),
  ('e12', 'hydration_central', 'main_stage', 2, 'Crowd-slowed approach', true),
  ('e13', 'food_east', 'trap_stage', 3, null, true),
  ('e14', 'food_east', 'main_stage', 4, null, true),
  ('e15', 'gate_b', 'main_stage', 5, null, true),
  ('e16', 'gate_b', 'trap_stage', 5, 'Along Strada Emil Costinescu, east side of the park', true);

update pois set zone_id = 'hydration_central', name = 'Water Point Central Plaza', x = 471, y = 519 where id = 'water_central';
update pois set zone_id = 'main_stage', name = 'Water Point Nibiru Arena', x = 494, y = 640 where id = 'water_main';
update pois set zone_id = 'trap_stage', name = 'Water Point Central Stage', x = 722, y = 416 where id = 'water_trap';
update pois set zone_id = 'first_aid_north', name = 'Toilets North-West', x = 209, y = 405 where id = 'toilets_west';
update pois set zone_id = 'main_stage', name = 'Toilets South-East (Arena / VIP)', x = 585, y = 647 where id = 'toilets_east';
update pois set zone_id = 'trap_stage', name = 'Toilets North-East (Central Stage)', x = 664, y = 369 where id = 'toilets_north';
update pois set zone_id = 'main_entrance', name = 'Toilets Main Entrance', x = 209, y = 417 where id = 'toilets_gate';
update pois set zone_id = 'first_aid_north', name = 'Medical Tent North-West', x = 196, y = 479 where id = 'fa_north_tent';
update pois set zone_id = 'gate_b', name = 'Medical Post South-East', x = 737, y = 671 where id = 'fa_south_post';
update pois set zone_id = 'main_entrance', name = 'Police / Security Main Entrance', x = 277, y = 372 where id = 'sec_main_gate';
update pois set zone_id = 'gate_b', name = 'Police / Security South-East', x = 745, y = 691 where id = 'sec_main_stage';
update pois set zone_id = 'shuttle_hub', name = 'Bus Station Bays S1 / S2', x = 23, y = 262 where id = 'stop_shuttles';
update pois set zone_id = 'shuttle_hub', name = 'Local Bus Stop', x = 37, y = 279 where id = 'stop_local_bus';
update pois set zone_id = 'gate_b', name = 'Rideshare Pickup Gate B', x = 796, y = 746 where id = 'rideshare_gate_b';

update vendors set zone_id = 'food_west', x = 493, y = 363 where id = 'street_burger_west';
update vendors set zone_id = 'food_west', x = 478, y = 362 where id = 'wrap_roll_west';
update vendors set zone_id = 'food_west', x = 522, y = 406 where id = 'covrig_co_west';
update vendors set zone_id = 'food_west', x = 520, y = 416 where id = 'bar_litoral_west';
update vendors set zone_id = 'food_east', x = 671, y = 500 where id = 'veggie_lab_east';
update vendors set zone_id = 'food_east', x = 663, y = 567 where id = 'langos_mare_east';
update vendors set zone_id = 'food_east', x = 685, y = 481 where id = 'mici_grill_east';
update vendors set zone_id = 'food_east', x = 640, y = 439 where id = 'pizza_felie_east';
update vendors set zone_id = 'food_east', x = 692, y = 541 where id = 'bar_val_east';
update vendors set zone_id = 'electronic_tent', x = 393, y = 403 where id = 'gelato_tent';
update vendors set zone_id = 'main_entrance', x = 229, y = 412 where id = 'espresso_poarta';
update vendors set zone_id = 'trap_stage', x = 689, y = 399 where id = 'bar_trap';

update festival_meta set name = 'LITORAL NIGHTS (Demo Festival)', venue_label = 'NIBIRU festival park, Costinești (real venue layout)', disclaimer = 'Synthetic demo data. Not affiliated with any real festival, artist or vendor. Venue layout from public map data (© OpenStreetMap contributors, ODbL).';

update news_items set id = 'e0000000-0000-4000-8000-000000000001' where is_seed = true and body like 'Synthetic demo festival.%';
update news_items set id = 'e0000000-0000-4000-8000-000000000002', title = 'Demo notice', body = 'Refill at Central Plaza, Nibiru Arena and Nibiru Central Stage.' where is_seed = true and (id = 'e0000000-0000-4000-8000-000000000002' or body like 'Refill at %');
update news_items set id = 'e0000000-0000-4000-8000-000000000001' where is_seed = true and body like 'Synthetic demo festival.%';
update news_items set id = 'e0000000-0000-4000-8000-000000000002', title = 'Demo notice', body = 'Refill at Central Plaza, Nibiru Arena and Nibiru Central Stage.' where is_seed = true and (id = 'e0000000-0000-4000-8000-000000000002' or body like 'Refill at %');

commit;
