-- ============================================================================
-- MOUAU Connect — 70 Dating Bot Profiles (35 Women, 35 Men)
-- Deterministic UUIDs (00000000-0000-4000-a000-000000000016 to ...0085).
-- Every account uses @demo.mouauconnect.test so you can wipe them anytime
-- with supabase/seed/remove_demo_dating_test_accounts.sql.
-- Safe to re-run (ON CONFLICT DO NOTHING). Plain single quotes only.
-- ============================================================================

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
)
select
  ('00000000-0000-4000-a000-' || lpad(idx::text, 12, '0'))::uuid,
  '00000000-0000-0000-0000-000000000000'::uuid,
  'authenticated',
  'authenticated',
  'bot_' || lpad(idx::text, 3, '0') || '@demo.mouauconnect.test',
  '$2a$10$demoHashNotForLogin000000000000000000000000000000000',
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('full_name', name_val),
  now() - ((idx % 20) || ' days')::interval,
  now() - ((idx % 24) || ' hours')::interval
from (
  values
    -- 35 Women (16..50)
    (16, 'Chinenye'), (17, 'Onyinye'), (18, 'Somto'), (19, 'Chiamaka'), (20, 'Oluchi'),
    (21, 'Kamsi'), (22, 'Ifunanya'), (23, 'Uchechi'), (24, 'Amarachi'), (25, 'Munachi'),
    (26, 'Ijeoma'), (27, 'Precious'), (28, 'Miracle'), (29, 'Joy'), (30, 'Peace'),
    (31, 'Esther'), (32, 'Deborah'), (33, 'Grace'), (34, 'Ruth'), (35, 'Gift'),
    (36, 'Ugochi'), (37, 'Nneka'), (38, 'Ebere'), (39, 'Adaobi'), (40, 'Chisom'),
    (41, 'Chinyere'), (42, 'Ihuoma'), (43, 'Ogonna'), (44, 'Uju'), (45, 'Chika'),
    (46, 'Nkem'), (47, 'Ezinne'), (48, 'Cheta'), (49, 'Ogechi'), (50, 'Nadia'),
    -- 35 Men (51..85)
    (51, 'Chukwudi'), (52, 'Obinna'), (53, 'Uchenna'), (54, 'Chinedu'), (55, 'Ebuka'),
    (56, 'Kosiso'), (57, 'Nnamdi'), (58, 'Somtochukwu'), (59, 'Chibuike'), (60, 'Okechukwu'),
    (61, 'Ikenna'), (62, 'Nonso'), (63, 'Lotanna'), (64, 'Chidera'), (65, 'Chigozie'),
    (66, 'Chinonso'), (67, 'Dubem'), (68, 'Ekene'), (69, 'Ezenwa'), (70, 'Franklin'),
    (71, 'Gideon'), (72, 'Henry'), (73, 'Jideofor'), (74, 'Kenneth'), (75, 'Kingsley'),
    (76, 'Lawrence'), (77, 'Maduka'), (78, 'Maxwell'), (79, 'Ndubuisi'), (80, 'Onyekachi'),
    (81, 'Paschal'), (82, 'Prince'), (83, 'Raphael'), (84, 'Stanley'), (85, 'Ugochukwu')
) as t(idx, name_val)
on conflict (id) do nothing;

insert into public.profiles (
  id, full_name, email, username, role, account_category, campus_location, is_public
)
select
  ('00000000-0000-4000-a000-' || lpad(idx::text, 12, '0'))::uuid,
  name_val,
  'bot_' || lpad(idx::text, 3, '0') || '@demo.mouauconnect.test',
  'mouau_' || lower(name_val) || '_' || idx::text,
  'MOUAU Student',
  'MOUAU Student',
  (array['MOUAU Campus (Umudike)', '82 Bus Stop', 'Ndoro', 'Ahiaeke', 'Umuahia'])[(idx % 5) + 1],
  false
from (
  values
    (16, 'Chinenye'), (17, 'Onyinye'), (18, 'Somto'), (19, 'Chiamaka'), (20, 'Oluchi'),
    (21, 'Kamsi'), (22, 'Ifunanya'), (23, 'Uchechi'), (24, 'Amarachi'), (25, 'Munachi'),
    (26, 'Ijeoma'), (27, 'Precious'), (28, 'Miracle'), (29, 'Joy'), (30, 'Peace'),
    (31, 'Esther'), (32, 'Deborah'), (33, 'Grace'), (34, 'Ruth'), (35, 'Gift'),
    (36, 'Ugochi'), (37, 'Nneka'), (38, 'Ebere'), (39, 'Adaobi'), (40, 'Chisom'),
    (41, 'Chinyere'), (42, 'Ihuoma'), (43, 'Ogonna'), (44, 'Uju'), (45, 'Chika'),
    (46, 'Nkem'), (47, 'Ezinne'), (48, 'Cheta'), (49, 'Ogechi'), (50, 'Nadia'),
    (51, 'Chukwudi'), (52, 'Obinna'), (53, 'Uchenna'), (54, 'Chinedu'), (55, 'Ebuka'),
    (56, 'Kosiso'), (57, 'Nnamdi'), (58, 'Somtochukwu'), (59, 'Chibuike'), (60, 'Okechukwu'),
    (61, 'Ikenna'), (62, 'Nonso'), (63, 'Lotanna'), (64, 'Chidera'), (65, 'Chigozie'),
    (66, 'Chinonso'), (67, 'Dubem'), (68, 'Ekene'), (69, 'Ezenwa'), (70, 'Franklin'),
    (71, 'Gideon'), (72, 'Henry'), (73, 'Jideofor'), (74, 'Kenneth'), (75, 'Kingsley'),
    (76, 'Lawrence'), (77, 'Maduka'), (78, 'Maxwell'), (79, 'Ndubuisi'), (80, 'Onyekachi'),
    (81, 'Paschal'), (82, 'Prince'), (83, 'Raphael'), (84, 'Stanley'), (85, 'Ugochukwu')
) as t(idx, name_val)
on conflict (id) do nothing;

insert into public.dating_profiles (
  user_id,
  display_name,
  age,
  gender,
  interested_in,
  location,
  department_or_job,
  looking_for,
  love_language,
  bio,
  what_i_love,
  personality_prompt,
  interests,
  photo_url,
  photos,
  is_visible,
  confirmed_18,
  last_active_at
)
select
  ('00000000-0000-4000-a000-' || lpad(idx::text, 12, '0'))::uuid,
  name_val,
  19 + (idx % 8),
  case when idx <= 50 then 'Woman' else 'Man' end,
  case
    when idx % 9 = 0 then 'Everyone'
    when idx <= 50 then 'Men'
    else 'Women'
  end,
  (array['Umudike', '82 Bus Stop', 'Ndoro', 'Ahiaeke', 'Umuahia'])[(idx % 5) + 1],
  (array[
    'Computer Science 300L',
    'Biochemistry 400L',
    'Civil Engineering 300L',
    'Agribusiness 200L',
    'Food Science 400L',
    'Accounting 300L',
    'Microbiology 200L',
    'Electrical Engineering 400L',
    'Graduate & Freelancer',
    'Campus Entrepreneur'
  ])[(idx % 10) + 1],
  (array[
    'Serious dating',
    'Long-term relationship',
    'Friendship & connection',
    'Marriage-minded',
    'Casual & campus vibes'
  ])[(idx % 5) + 1],
  (array[
    'Quality time',
    'Words of affirmation',
    'Physical touch',
    'Acts of service',
    'Thoughtful gifts'
  ])[(idx % 5) + 1],
  (array[
    'Easygoing soul around Umudike looking for genuine energy, good laughs, and meaningful conversations.',
    'Focused on growth, good music, and meeting someone kind and honest around campus.',
    'Always down for weekend suya, calm evening walks, and building a real connection.',
    'Ambitious, warm-hearted, and big on respect. Say hi if you love good vibes!',
    'Balancing lectures and side hustles while staying open to meeting someone special.'
  ])[(idx % 5) + 1],
  (array[
    'Afrobeats playlists, evening breeze at Ndoro, good food, and loyalty.',
    'Late-night suya runs, cozy movies, deep talks, and thoughtful surprises.',
    'Photography, campus sunsets, fitness sessions, and honest communication.',
    'Reading, road trips around Umuahia, cooking on Sundays, and peace of mind.',
    'Gospel & soul music, football nights, shawarma dates, and ambition.'
  ])[(idx % 5) + 1],
  (array[
    'Someone emotionally mature, supportive, and ready to laugh over little things.',
    'Consistency and kindness win me over every single time.',
    'Let us start as friends and see where real chemistry takes us.',
    'No games — just clarity, respect, and unforgettable weekend memories.',
    'Great conversation over smoothies or a movie after exams.'
  ])[(idx % 5) + 1],
  array[
    (array['Music', 'Tech', 'Fitness', 'Cooking', 'Photography', 'Faith'])[(idx % 6) + 1],
    (array['Movies', 'Travel', 'Reading', 'Fashion', 'Gaming', 'Art'])[((idx + 2) % 6) + 1],
    (array['Foodie', 'Entrepreneurship', 'Dancing', 'Football', 'Podcasts', 'Volunteering'])[((idx + 4) % 6) + 1]
  ],
  'https://api.dicebear.com/9.x/notionists/svg?seed=' || name_val || idx::text || '&backgroundColor=' || (array['ffd5dc','c0aede','b6e3f4','ffdfbf','d1d4f9'])[(idx % 5) + 1],
  array[
    'https://api.dicebear.com/9.x/notionists/svg?seed=' || name_val || idx::text || '&backgroundColor=' || (array['ffd5dc','c0aede','b6e3f4','ffdfbf','d1d4f9'])[(idx % 5) + 1],
    'https://api.dicebear.com/9.x/personas/svg?seed=' || name_val || 'B' || idx::text || '&backgroundColor=' || (array['b6e3f4','ffd5dc','d1d4f9','c0aede','ffdfbf'])[(idx % 5) + 1],
    'https://api.dicebear.com/9.x/avataaars/svg?seed=' || name_val || 'C' || idx::text || '&backgroundColor=' || (array['ffdfbf','d1d4f9','ffd5dc','b6e3f4','c0aede'])[(idx % 5) + 1]
  ],
  true,
  true,
  now() - ((idx % 48) || ' hours')::interval
from (
  values
    (16, 'Chinenye'), (17, 'Onyinye'), (18, 'Somto'), (19, 'Chiamaka'), (20, 'Oluchi'),
    (21, 'Kamsi'), (22, 'Ifunanya'), (23, 'Uchechi'), (24, 'Amarachi'), (25, 'Munachi'),
    (26, 'Ijeoma'), (27, 'Precious'), (28, 'Miracle'), (29, 'Joy'), (30, 'Peace'),
    (31, 'Esther'), (32, 'Deborah'), (33, 'Grace'), (34, 'Ruth'), (35, 'Gift'),
    (36, 'Ugochi'), (37, 'Nneka'), (38, 'Ebere'), (39, 'Adaobi'), (40, 'Chisom'),
    (41, 'Chinyere'), (42, 'Ihuoma'), (43, 'Ogonna'), (44, 'Uju'), (45, 'Chika'),
    (46, 'Nkem'), (47, 'Ezinne'), (48, 'Cheta'), (49, 'Ogechi'), (50, 'Nadia'),
    (51, 'Chukwudi'), (52, 'Obinna'), (53, 'Uchenna'), (54, 'Chinedu'), (55, 'Ebuka'),
    (56, 'Kosiso'), (57, 'Nnamdi'), (58, 'Somtochukwu'), (59, 'Chibuike'), (60, 'Okechukwu'),
    (61, 'Ikenna'), (62, 'Nonso'), (63, 'Lotanna'), (64, 'Chidera'), (65, 'Chigozie'),
    (66, 'Chinonso'), (67, 'Dubem'), (68, 'Ekene'), (69, 'Ezenwa'), (70, 'Franklin'),
    (71, 'Gideon'), (72, 'Henry'), (73, 'Jideofor'), (74, 'Kenneth'), (75, 'Kingsley'),
    (76, 'Lawrence'), (77, 'Maduka'), (78, 'Maxwell'), (79, 'Ndubuisi'), (80, 'Onyekachi'),
    (81, 'Paschal'), (82, 'Prince'), (83, 'Raphael'), (84, 'Stanley'), (85, 'Ugochukwu')
) as t(idx, name_val)
on conflict (user_id) do nothing;

-- Let 4 bot profiles send an initial like to real users so Liked You feels lively
insert into public.dating_likes (from_user, to_user)
select bot_user.user_id, real_user.user_id
from public.dating_profiles real_user
cross join lateral (
  select dp.user_id
  from public.dating_profiles dp
  where dp.user_id::text like '00000000-0000-4000-a000-%'
    and (
      (real_user.interested_in = 'Women' and dp.gender = 'Woman')
      or (real_user.interested_in = 'Men' and dp.gender = 'Man')
      or (real_user.interested_in = 'Everyone')
    )
  limit 4
) bot_user
where real_user.user_id::text not like '00000000-0000-4000-a000-%'
on conflict (from_user, to_user) do nothing;
