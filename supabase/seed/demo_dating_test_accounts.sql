-- ============================================================================
-- MOUAU Connect — 15 Temporary Test Dating Accounts (8 Female, 7 Male)
-- For private test-running ONLY. Every account uses @demo.mouauconnect.test
-- so you can wipe all 15 cleanly in one click before going public.
-- ============================================================================

-- 1. Create 15 test auth.users rows (deterministic UUIDs, safe to re-run)
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
)
values
  -- 8 Female test accounts
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test_ada@demo.mouauconnect.test',    '$2a$10$demoHashNotForLogin000000000000000000000000000000000', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Adaeze Test"}',  now(), now()),
  ('00000000-0000-4000-a000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test_chidinma@demo.mouauconnect.test','$2a$10$demoHashNotForLogin000000000000000000000000000000000', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Chidinma Test"}',now(), now()),
  ('00000000-0000-4000-a000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test_amaka@demo.mouauconnect.test',  '$2a$10$demoHashNotForLogin000000000000000000000000000000000', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Amaka Test"}',   now(), now()),
  ('00000000-0000-4000-a000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test_blessing@demo.mouauconnect.test','$2a$10$demoHashNotForLogin000000000000000000000000000000000', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Blessing Test"}',now(), now()),
  ('00000000-0000-4000-a000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test_ngozi@demo.mouauconnect.test',  '$2a$10$demoHashNotForLogin000000000000000000000000000000000', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Ngozi Test"}',   now(), now()),
  ('00000000-0000-4000-a000-000000000006', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test_favour@demo.mouauconnect.test', '$2a$10$demoHashNotForLogin000000000000000000000000000000000', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Favour Test"}',  now(), now()),
  ('00000000-0000-4000-a000-000000000007', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test_zainab@demo.mouauconnect.test', '$2a$10$demoHashNotForLogin000000000000000000000000000000000', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Zainab Test"}',  now(), now()),
  ('00000000-0000-4000-a000-000000000008', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test_chioma@demo.mouauconnect.test', '$2a$10$demoHashNotForLogin000000000000000000000000000000000', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Chioma Test"}',  now(), now()),
  -- 7 Male test accounts
  ('00000000-0000-4000-a000-000000000009', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test_emeka@demo.mouauconnect.test',  '$2a$10$demoHashNotForLogin000000000000000000000000000000000', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Emeka Test"}',   now(), now()),
  ('00000000-0000-4000-a000-000000000010', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test_tochukwu@demo.mouauconnect.test','$2a$10$demoHashNotForLogin000000000000000000000000000000000', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Tochukwu Test"}',now(), now()),
  ('00000000-0000-4000-a000-000000000011', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test_kelechi@demo.mouauconnect.test','$2a$10$demoHashNotForLogin000000000000000000000000000000000', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Kelechi Test"}', now(), now()),
  ('00000000-0000-4000-a000-000000000012', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test_david@demo.mouauconnect.test',  '$2a$10$demoHashNotForLogin000000000000000000000000000000000', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"David Test"}',   now(), now()),
  ('00000000-0000-4000-a000-000000000013', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test_samuel@demo.mouauconnect.test', '$2a$10$demoHashNotForLogin000000000000000000000000000000000', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Samuel Test"}',  now(), now()),
  ('00000000-0000-4000-a000-000000000014', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test_victor@demo.mouauconnect.test', '$2a$10$demoHashNotForLogin000000000000000000000000000000000', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Victor Test"}',  now(), now()),
  ('00000000-0000-4000-a000-000000000015', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test_ifeanyi@demo.mouauconnect.test','$2a$10$demoHashNotForLogin000000000000000000000000000000000', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Ifeanyi Test"}', now(), now())
on conflict (id) do nothing;

-- 2. Create matching public.profiles rows (marked is_public = false so they don't clutter /people directory, only used for dating chat)
insert into public.profiles (id, full_name, email, username, role, account_category, campus_location, is_public)
values
  ('00000000-0000-4000-a000-000000000001', 'Adaeze (Demo)',   'test_ada@demo.mouauconnect.test',     'demo_adaeze',   'MOUAU Student', 'MOUAU Student', 'MOUAU Campus (Umudike)', false),
  ('00000000-0000-4000-a000-000000000002', 'Chidinma (Demo)', 'test_chidinma@demo.mouauconnect.test','demo_chidinma', 'MOUAU Student', 'MOUAU Student', '82 Bus Stop',            false),
  ('00000000-0000-4000-a000-000000000003', 'Amaka (Demo)',    'test_amaka@demo.mouauconnect.test',   'demo_amaka',    'MOUAU Student', 'MOUAU Student', 'Ndoro',                  false),
  ('00000000-0000-4000-a000-000000000004', 'Blessing (Demo)', 'test_blessing@demo.mouauconnect.test','demo_blessing', 'MOUAU Student', 'MOUAU Student', 'Ahiaeke',                false),
  ('00000000-0000-4000-a000-000000000005', 'Ngozi (Demo)',    'test_ngozi@demo.mouauconnect.test',   'demo_ngozi',    'MOUAU Student', 'MOUAU Student', 'MOUAU Campus (Umudike)', false),
  ('00000000-0000-4000-a000-000000000006', 'Favour (Demo)',   'test_favour@demo.mouauconnect.test',  'demo_favour',   'MOUAU Student', 'MOUAU Student', 'Umuahia',                false),
  ('00000000-0000-4000-a000-000000000007', 'Zainab (Demo)',   'test_zainab@demo.mouauconnect.test',  'demo_zainab',   'MOUAU Student', 'MOUAU Student', '82 Bus Stop',            false),
  ('00000000-0000-4000-a000-000000000008', 'Chioma (Demo)',   'test_chioma@demo.mouauconnect.test',  'demo_chioma',   'MOUAU Student', 'MOUAU Student', 'Ndoro',                  false),
  ('00000000-0000-4000-a000-000000000009', 'Emeka (Demo)',    'test_emeka@demo.mouauconnect.test',   'demo_emeka',    'MOUAU Student', 'MOUAU Student', 'MOUAU Campus (Umudike)', false),
  ('00000000-0000-4000-a000-000000000010', 'Tochukwu (Demo)', 'test_tochukwu@demo.mouauconnect.test','demo_tochukwu', 'MOUAU Student', 'MOUAU Student', '82 Bus Stop',            false),
  ('00000000-0000-4000-a000-000000000011', 'Kelechi (Demo)',  'test_kelechi@demo.mouauconnect.test', 'demo_kelechi',  'MOUAU Student', 'MOUAU Student', 'Ndoro',                  false),
  ('00000000-0000-4000-a000-000000000012', 'David (Demo)',    'test_david@demo.mouauconnect.test',   'demo_david',    'MOUAU Student', 'MOUAU Student', 'Ahiaeke',                false),
  ('00000000-0000-4000-a000-000000000013', 'Samuel (Demo)',   'test_samuel@demo.mouauconnect.test',  'demo_samuel',   'MOUAU Student', 'MOUAU Student', 'Umuahia',                false),
  ('00000000-0000-4000-a000-000000000014', 'Victor (Demo)',   'test_victor@demo.mouauconnect.test',  'demo_victor',   'MOUAU Student', 'MOUAU Student', 'MOUAU Campus (Umudike)', false),
  ('00000000-0000-4000-a000-000000000015', 'Ifeanyi (Demo)',  'test_ifeanyi@demo.mouauconnect.test', 'demo_ifeanyi',  'MOUAU Student', 'MOUAU Student', '82 Bus Stop',            false)
on conflict (id) do nothing;

-- 3. Create the 15 dating_profiles (8 Women, 7 Men)
insert into public.dating_profiles (
  user_id, display_name, age, gender, interested_in, location, bio, interests, photo_url, is_visible, confirmed_18
)
values
  ('00000000-0000-4000-a000-000000000001', 'Adaeze',   21, 'Woman', 'Men',      'Umudike',     '300L student. Loves Afrobeats, jollof rice, and weekend movie nights. [Test Profile]',       array['Music','Movies','Cooking'],           'https://api.dicebear.com/9.x/notionists/svg?seed=AdaezeMOUAU&backgroundColor=ffd5dc', true, true),
  ('00000000-0000-4000-a000-000000000002', 'Chidinma', 22, 'Woman', 'Men',      '82 Bus Stop', 'Fashion lover and campus photographer. Looking for genuine vibes. [Test Profile]',            array['Fashion','Photography','Travel'],     'https://api.dicebear.com/9.x/notionists/svg?seed=ChidinmaMOUAU&backgroundColor=c0aede', true, true),
  ('00000000-0000-4000-a000-000000000003', 'Amaka',    20, 'Woman', 'Everyone', 'Ndoro',       'Bookworm by day, foodie by night. Tell me your favourite spot in Umudike! [Test Profile]',    array['Reading','Cooking','Music'],          'https://api.dicebear.com/9.x/notionists/svg?seed=AmakaMOUAU&backgroundColor=b6e3f4', true, true),
  ('00000000-0000-4000-a000-000000000004', 'Blessing', 23, 'Woman', 'Men',      'Ahiaeke',     'Final year student & small business owner. Big on faith and good conversation. [Test Profile]',array['Faith','Entrepreneurship','Movies'],   'https://api.dicebear.com/9.x/notionists/svg?seed=BlessingMOUAU&backgroundColor=ffdfbf', true, true),
  ('00000000-0000-4000-a000-000000000005', 'Ngozi',    19, 'Woman', 'Men',      'Umudike',     '200L COLPAS. Dancing, playlists, and evening strolls around campus. [Test Profile]',          array['Dancing','Music','Art'],              'https://api.dicebear.com/9.x/notionists/svg?seed=NgoziMOUAU&backgroundColor=d1d4f9', true, true),
  ('00000000-0000-4000-a000-000000000006', 'Favour',   22, 'Woman', 'Men',      'Umuahia',     'Tech girlie learning UI/UX. Always down for shawarma and deep talks. [Test Profile]',         array['Tech','Movies','Travel'],             'https://api.dicebear.com/9.x/notionists/svg?seed=FavourMOUAU&backgroundColor=ffd5dc', true, true),
  ('00000000-0000-4000-a000-000000000007', 'Zainab',   21, 'Woman', 'Everyone', '82 Bus Stop', 'Fitness enthusiast and early riser. Looking for someone ambitious and kind. [Test Profile]',   array['Fitness','Reading','Faith'],          'https://api.dicebear.com/9.x/notionists/svg?seed=ZainabMOUAU&backgroundColor=c0aede', true, true),
  ('00000000-0000-4000-a000-000000000008', 'Chioma',   24, 'Woman', 'Men',      'Ndoro',       'Graduate & creative writer around Umudike. Good sense of humour wins! [Test Profile]',        array['Art','Reading','Movies'],             'https://api.dicebear.com/9.x/notionists/svg?seed=ChiomaMOUAU&backgroundColor=ffdfbf', true, true),

  ('00000000-0000-4000-a000-000000000009', 'Emeka',    22, 'Man',   'Women',    'Umudike',     '400L Engineering. Football, FIFA, and late-night suya runs. [Test Profile]',                  array['Football','Gaming','Music'],          'https://api.dicebear.com/9.x/notionists/svg?seed=EmekaMOUAU&backgroundColor=b6e3f4', true, true),
  ('00000000-0000-4000-a000-000000000010', 'Tochukwu', 23, 'Man',   'Women',    '82 Bus Stop', 'Web developer & campus entrepreneur. Looking for someone real. [Test Profile]',               array['Tech','Entrepreneurship','Movies'],   'https://api.dicebear.com/9.x/notionists/svg?seed=TochukwuMOUAU&backgroundColor=d1d4f9', true, true),
  ('00000000-0000-4000-a000-000000000011', 'Kelechi',  21, 'Man',   'Women',    'Ndoro',       '300L Agribusiness. Gym, Afrobeats, and good energy only. [Test Profile]',                     array['Fitness','Music','Football'],         'https://api.dicebear.com/9.x/notionists/svg?seed=KelechiMOUAU&backgroundColor=c0aede', true, true),
  ('00000000-0000-4000-a000-000000000012', 'David',    24, 'Man',   'Everyone', 'Ahiaeke',     'Photographer and filmmaker around Umuahia. Let us grab ice cream. [Test Profile]',              array['Photography','Travel','Art'],         'https://api.dicebear.com/9.x/notionists/svg?seed=DavidMOUAU&backgroundColor=ffdfbf', true, true),
  ('00000000-0000-4000-a000-000000000013', 'Samuel',   20, 'Man',   'Women',    'Umuahia',     '200L Computer Science. Calm, funny, and always ready for a good movie. [Test Profile]',       array['Tech','Movies','Gaming'],             'https://api.dicebear.com/9.x/notionists/svg?seed=SamuelMOUAU&backgroundColor=b6e3f4', true, true),
  ('00000000-0000-4000-a000-000000000014', 'Victor',   25, 'Man',   'Women',    'Umudike',     'MOUAU alumnus & designer. Loves travel, faith, and trying new restaurants. [Test Profile]',   array['Fashion','Faith','Cooking'],          'https://api.dicebear.com/9.x/notionists/svg?seed=VictorMOUAU&backgroundColor=d1d4f9', true, true),
  ('00000000-0000-4000-a000-000000000015', 'Ifeanyi',  22, 'Man',   'Women',    '82 Bus Stop', 'Music producer & 300L student. Good vibes and honest conversations. [Test Profile]',          array['Music','Dancing','Entrepreneurship'], 'https://api.dicebear.com/9.x/notionists/svg?seed=IfeanyiMOUAU&backgroundColor=ffd5dc', true, true)
on conflict (user_id) do nothing;

-- 4. Have 3 test profiles like your real dating profile(s) so you can test "Liked You" & instant matching!
insert into public.dating_likes (from_user, to_user)
select demo.user_id, real_user.user_id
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
  limit 3
) demo
where real_user.user_id::text not like '00000000-0000-4000-a000-%'
on conflict (from_user, to_user) do nothing;
