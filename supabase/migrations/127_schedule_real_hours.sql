-- 127: The published schedule matches what the station airs
--
-- Hours from the Library clocks for the week of January 4, 2027. Day Party
-- Radio, Riich Villianz Radio and The Encouraging Moment have no hours on the
-- air, so they leave the schedule but keep their pages.
--
-- Safe to run twice. Undo: delete the rows whose id starts with 'wccg_' and set
-- is_active back to true on the rest.

update public.schedule_blocks set is_active = false
 where station_id = 'station_wccg' and not is_override and id not like 'wccg\_%';

insert into public.schedule_blocks
  (id, day_of_week, start_time, end_time, show_id, title, stream_id, station_id)
select v.id, v.dow, v.s, v.e, v.show_id, v.title, 'stream_main', 'station_wccg'
  from (values
  ('wccg_0_00', 0, '00:00', '06:00', 'show_general_programming_sunday', 'Hip Hop and R&B'),
  ('wccg_0_06', 0, '06:00', '08:00', 'show_praise_mix', 'Praise Mix'),
  ('wccg_0_08', 0, '08:00', '09:00', 'show_grace_plus_nothing', 'Grace Plus Nothing Ministries'),
  ('wccg_0_09', 0, '09:00', '10:00', 'show_praise_mix', 'Sunday Gospel Caravan'),
  ('wccg_0_10', 0, '10:00', '12:00', 'show_marvin_sapp', 'The Marvin Sapp Radio Show'),
  ('wccg_0_12', 0, '12:00', '13:00', 'show_family_fellowship', 'Family Fellowship Worship Center'),
  ('wccg_0_13', 0, '13:00', '14:00', 'show_progressive_mbc', 'Progressive Missionary Baptist Church'),
  ('wccg_0_14', 0, '14:00', '15:00', 'show_lewis_chapel', 'Lewis Chapel Baptist Church'),
  ('wccg_0_15', 0, '15:00', '17:00', 'show_general_programming_sunday', 'Hip Hop and R&B'),
  ('wccg_0_17', 0, '17:00', '18:00', 'show_gogo_mix', 'Crank'),
  ('wccg_0_18', 0, '18:00', '19:00', 'show_general_programming_sunday', 'Hip Hop and R&B'),
  ('wccg_0_19', 0, '19:00', '00:00', 'show_sunday_snacks', 'Sunday Snacks'),
  ('wccg_1_00', 1, '00:00', '04:00', 'show_bootleg_kev', 'The Bootleg Kev Show'),
  ('wccg_1_04', 1, '04:00', '06:00', 'show_general_programming_weekday', 'Hip Hop and R&B'),
  ('wccg_1_06', 1, '06:00', '10:00', 'show_streetz_morning', 'Streetz Morning Takeover'),
  ('wccg_1_10', 1, '10:00', '14:00', 'show_way_up_angela_yee', 'Way Up with Angela Yee'),
  ('wccg_1_14', 1, '14:00', '17:00', 'show_general_programming_weekday', 'Hip Hop and R&B'),
  ('wccg_1_17', 1, '17:00', '19:00', 'show_mixsquad_radio', 'The Mix Squad'),
  ('wccg_1_19', 1, '19:00', '00:00', 'show_posted_corner', 'Posted on the Corner'),
  ('wccg_2_00', 2, '00:00', '04:00', 'show_bootleg_kev', 'The Bootleg Kev Show'),
  ('wccg_2_04', 2, '04:00', '06:00', 'show_general_programming_weekday', 'Hip Hop and R&B'),
  ('wccg_2_06', 2, '06:00', '10:00', 'show_streetz_morning', 'Streetz Morning Takeover'),
  ('wccg_2_10', 2, '10:00', '14:00', 'show_way_up_angela_yee', 'Way Up with Angela Yee'),
  ('wccg_2_14', 2, '14:00', '17:00', 'show_general_programming_weekday', 'Hip Hop and R&B'),
  ('wccg_2_17', 2, '17:00', '19:00', 'show_mixsquad_radio', 'The Mix Squad'),
  ('wccg_2_19', 2, '19:00', '00:00', 'show_posted_corner', 'Posted on the Corner'),
  ('wccg_3_00', 3, '00:00', '04:00', 'show_bootleg_kev', 'The Bootleg Kev Show'),
  ('wccg_3_04', 3, '04:00', '06:00', 'show_general_programming_weekday', 'Hip Hop and R&B'),
  ('wccg_3_06', 3, '06:00', '10:00', 'show_streetz_morning', 'Streetz Morning Takeover'),
  ('wccg_3_10', 3, '10:00', '14:00', 'show_way_up_angela_yee', 'Way Up with Angela Yee'),
  ('wccg_3_14', 3, '14:00', '19:00', 'show_general_programming_weekday', 'Hip Hop and R&B'),
  ('wccg_3_19', 3, '19:00', '00:00', 'show_posted_corner', 'Posted on the Corner'),
  ('wccg_4_00', 4, '00:00', '04:00', 'show_bootleg_kev', 'The Bootleg Kev Show'),
  ('wccg_4_04', 4, '04:00', '06:00', 'show_general_programming_weekday', 'Hip Hop and R&B'),
  ('wccg_4_06', 4, '06:00', '10:00', 'show_streetz_morning', 'Streetz Morning Takeover'),
  ('wccg_4_10', 4, '10:00', '14:00', 'show_way_up_angela_yee', 'Way Up with Angela Yee'),
  ('wccg_4_14', 4, '14:00', '17:00', 'show_general_programming_weekday', 'Hip Hop and R&B'),
  ('wccg_4_17', 4, '17:00', '19:00', 'show_mixsquad_radio', 'The Mix Squad'),
  ('wccg_4_19', 4, '19:00', '00:00', 'show_posted_corner', 'Posted on the Corner'),
  ('wccg_5_00', 5, '00:00', '04:00', 'show_bootleg_kev', 'The Bootleg Kev Show'),
  ('wccg_5_04', 5, '04:00', '06:00', 'show_general_programming_weekday', 'Hip Hop and R&B'),
  ('wccg_5_06', 5, '06:00', '10:00', 'show_streetz_morning', 'Streetz Morning Takeover'),
  ('wccg_5_10', 5, '10:00', '14:00', 'show_way_up_angela_yee', 'Way Up with Angela Yee'),
  ('wccg_5_14', 5, '14:00', '17:00', 'show_general_programming_weekday', 'Hip Hop and R&B'),
  ('wccg_5_17', 5, '17:00', '19:00', 'show_mixsquad_radio', 'The Mix Squad'),
  ('wccg_5_19', 5, '19:00', '00:00', 'show_posted_corner', 'Posted on the Corner'),
  ('wccg_6_00', 6, '00:00', '08:00', 'show_general_programming_sat_overnight', 'Hip Hop and R&B'),
  ('wccg_6_08', 6, '08:00', '10:00', 'show_streetz_weekend_countdown', 'Streetz Morning Takeover: Weekend'),
  ('wccg_6_10', 6, '10:00', '14:00', 'show_general_programming_sat_overnight', 'Hip Hop and R&B'),
  ('wccg_6_14', 6, '14:00', '18:00', 'show_deja_vu', 'The Deja Vu Show'),
  ('wccg_6_18', 6, '18:00', '00:00', 'show_general_programming_sat_overnight', 'Hip Hop and R&B')
  ) as v(id, dow, s, e, show_id, title)
on conflict (id) do nothing;

update public.shows s set time_slot = v.slot
  from (values
  ('show_bootleg_kev', 'Midnight - 4:00 AM'),
  ('show_streetz_weekend_countdown', '8:00 AM - 10:00 AM'),
  ('show_deja_vu', '2:00 PM - 6:00 PM'),
  ('show_day_party', 'Off the schedule for now'),
  ('show_riich_villianz', 'Off the schedule for now'),
  ('show_encouraging_moment', 'Off the schedule for now')
  ) as v(id, slot)
 where s.id = v.id;
