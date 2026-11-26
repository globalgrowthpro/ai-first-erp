-- ==============================================================================
-- Migration: 20261126000002_seed_branch_managers.sql
-- Seed 33 branch manager accounts from ارقام هواتف و ايميلات الاداريين.xlsx
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Ensure branch_manager exists in app_role enum (if enum is used)
DO $$
BEGIN
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'branch_manager';
EXCEPTION
  WHEN undefined_object THEN NULL;
END $$;

-- 2. Ensure profiles has branch, phone & allowed_actions columns
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS branch text,
  ADD COLUMN IF NOT EXISTS helpdesk_branch text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS allowed_actions text[];

-- 3. Insert branch managers into auth.users (if not already existing)
INSERT INTO auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  confirmation_token,
  recovery_token,
  email_change_token_new,
  email_change,
  email_change_token_current,
  reauthentication_token,
  is_sso_user,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at
)
SELECT
  '00000000-0000-0000-0000-000000000000',
  gen_random_uuid(),
  'authenticated',
  'authenticated',
  t.email,
  crypt(t.plain_pass, gen_salt('bf')),
  now(),
  '',
  '',
  '',
  '',
  '',
  '',
  false,
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object(
    'full_name_ar', t.full_name_ar,
    'phone', t.phone,
    'branch_code', t.branch_code,
    'role', 'branch_manager'
  ),
  now(),
  now()
FROM (VALUES
  ('bra-1@wazeer.erp', 'bra17erp', 'محمد احمد سيد احمد', '01125380441', 'giza'),
  ('bra-2@wazeer.erp', 'bra42erp', 'رضا نبيل رشاد عبد الحميد', '01080385907', 'khosoos'),
  ('bra-3@wazeer.erp', 'bra83erp', 'صلاح حسين ابراهيم حسن', '01557036143', 'khosoos'),
  ('bra-4@wazeer.erp', 'bra26erp', 'مريم هشام صبحي لطفي', '01118456467', 'october_gardens'),
  ('bra-5@wazeer.erp', 'bra59erp', 'حسن ناصر حسن يوسف', '01027714713', 'october_gardens'),
  ('bra-6@wazeer.erp', 'bra94erp', 'اسلام مجدي قدري عبدالحليم', '01505997533', 'ahram_gardens'),
  ('bra-7@wazeer.erp', 'bra31erp', 'سامح محمد منصور منصور', '01121691376', 'ahram_gardens'),
  ('bra-8@wazeer.erp', 'bra68erp', 'رضوي محمود محمد محمود', '01143085278', 'abbas'),
  ('bra-9@wazeer.erp', 'bra75erp', 'هشام خالد حمدلله محمد محمود', '01099585214', 'abbas'),
  ('bra-10@wazeer.erp', 'bra12erp', 'احمد خالد صابر محمد عطية', '01127969268', 'abbas'),
  ('bra-11@wazeer.erp', 'bra47erp', 'باسل بيومي عبد الرحيم احمد', '01144753006', 'korba'),
  ('bra-12@wazeer.erp', 'bra86erp', 'بشرى سيد عابد مهدي', '01555753969', 'korba'),
  ('bra-13@wazeer.erp', 'bra23erp', 'اسلام عمر احمد محمد', '01142271277', 'dar_elsalam'),
  ('bra-14@wazeer.erp', 'bra91erp', 'عبدالرحمن اسامة محمود ابراهيم', '01140629620', 'sheikh_zayed'),
  ('bra-15@wazeer.erp', 'bra54erp', 'عز عمرو عبد النبى شحاته', '01128964405', 'sheikh_zayed'),
  ('bra-16@wazeer.erp', 'bra38erp', 'زياد عبدالرشيد عبدالعزيز عبدالرشيد', '01225664496', 'faisal'),
  ('bra-17@wazeer.erp', 'bra62erp', 'شيماء صلاح الدين عبد المجيد', '01125204504', 'faisal'),
  ('bra-18@wazeer.erp', 'bra79erp', 'صالح احمد كمال حمزة', '01150463304', 'faisal'),
  ('bra-19@wazeer.erp', 'bra15erp', 'محمد إبراهيم عبدالحافظ شحاتة', '01122875018', 'faisal'),
  ('bra-20@wazeer.erp', 'bra97erp', 'زياد محمد زويل مياه محمد صمد', '01044749791', 'tenth_ramadan'),
  ('bra-21@wazeer.erp', 'bra43erp', 'محمد عبد المقصود عوض بيومى', '01110013476', 'wost_elbalad'),
  ('bra-22@wazeer.erp', 'bra28erp', 'عمر احمد حسن جاد إبراهيم', '01117824154', 'wost_elbalad'),
  ('bra-23@wazeer.erp', 'bra65erp', 'اسلام سيد احمد علي محمد', '01124744608', 'wost_elbalad'),
  ('bra-24@wazeer.erp', 'bra81erp', 'اسراء عادل اسماعيل سليمان', '01153319407', 'wost_elbalad'),
  ('bra-25@wazeer.erp', 'bra36erp', 'احمد محمد إبراهيم عبدالعاطي', '01017326781', 'banha'),
  ('bra-26@wazeer.erp', 'bra52erp', 'محمد عمر عمر فتح الله', '01148657526', 'banha'),
  ('bra-27@wazeer.erp', 'bra19erp', 'مصطفي محمد تهامي محمد', '01016047528', 'banha'),
  ('bra-28@wazeer.erp', 'bra74erp', 'عبدالرحمن شريف خليل إبراهيم', '01111385602', 'hosary'),
  ('bra-29@wazeer.erp', 'bra93erp', 'سيد إبراهيم محمد محمد', '01091188838', 'hosary'),
  ('bra-30@wazeer.erp', 'bra46erp', 'ليلي محمد جمعه حسين', '01154157767', 'hosary'),
  ('bra-31@wazeer.erp', 'bra57erp', 'مي محمد طه احمد', '0117302292', 'imbaba'),
  ('bra-32@wazeer.erp', 'bra82erp', 'شريف جمال عبد الحليم حسن', '01126505023', 'imbaba'),
  ('bra-33@wazeer.erp', 'bra24erp', 'احمد دسوقي محمد دسوقي', '01272222121', 'abu_taha')
) AS t(email, plain_pass, full_name_ar, phone, branch_code)
WHERE NOT EXISTS (
  SELECT 1 FROM auth.users u WHERE lower(u.email) = lower(t.email)
);

-- 4. Sync existing auth.users records for these emails
UPDATE auth.users
SET
  encrypted_password = crypt(t.plain_pass, gen_salt('bf')),
  email_confirmed_at = COALESCE(auth.users.email_confirmed_at, now()),
  confirmation_token = COALESCE(auth.users.confirmation_token, ''),
  recovery_token = COALESCE(auth.users.recovery_token, ''),
  email_change_token_new = COALESCE(auth.users.email_change_token_new, ''),
  email_change = COALESCE(auth.users.email_change, ''),
  email_change_token_current = COALESCE(auth.users.email_change_token_current, ''),
  reauthentication_token = COALESCE(auth.users.reauthentication_token, ''),
  is_sso_user = COALESCE(auth.users.is_sso_user, false),
  raw_user_meta_data = jsonb_build_object(
    'full_name_ar', t.full_name_ar,
    'phone', t.phone,
    'branch_code', t.branch_code,
    'role', 'branch_manager'
  ),
  updated_at = now()
FROM (VALUES
  ('bra-1@wazeer.erp', 'bra17erp', 'محمد احمد سيد احمد', '01125380441', 'giza'),
  ('bra-2@wazeer.erp', 'bra42erp', 'رضا نبيل رشاد عبد الحميد', '01080385907', 'khosoos'),
  ('bra-3@wazeer.erp', 'bra83erp', 'صلاح حسين ابراهيم حسن', '01557036143', 'khosoos'),
  ('bra-4@wazeer.erp', 'bra26erp', 'مريم هشام صبحي لطفي', '01118456467', 'october_gardens'),
  ('bra-5@wazeer.erp', 'bra59erp', 'حسن ناصر حسن يوسف', '01027714713', 'october_gardens'),
  ('bra-6@wazeer.erp', 'bra94erp', 'اسلام مجدي قدري عبدالحليم', '01505997533', 'ahram_gardens'),
  ('bra-7@wazeer.erp', 'bra31erp', 'سامح محمد منصور منصور', '01121691376', 'ahram_gardens'),
  ('bra-8@wazeer.erp', 'bra68erp', 'رضوي محمود محمد محمود', '01143085278', 'abbas'),
  ('bra-9@wazeer.erp', 'bra75erp', 'هشام خالد حمدلله محمد محمود', '01099585214', 'abbas'),
  ('bra-10@wazeer.erp', 'bra12erp', 'احمد خالد صابر محمد عطية', '01127969268', 'abbas'),
  ('bra-11@wazeer.erp', 'bra47erp', 'باسل بيومي عبد الرحيم احمد', '01144753006', 'korba'),
  ('bra-12@wazeer.erp', 'bra86erp', 'بشرى سيد عابد مهدي', '01555753969', 'korba'),
  ('bra-13@wazeer.erp', 'bra23erp', 'اسلام عمر احمد محمد', '01142271277', 'dar_elsalam'),
  ('bra-14@wazeer.erp', 'bra91erp', 'عبدالرحمن اسامة محمود ابراهيم', '01140629620', 'sheikh_zayed'),
  ('bra-15@wazeer.erp', 'bra54erp', 'عز عمرو عبد النبى شحاته', '01128964405', 'sheikh_zayed'),
  ('bra-16@wazeer.erp', 'bra38erp', 'زياد عبدالرشيد عبدالعزيز عبدالرشيد', '01225664496', 'faisal'),
  ('bra-17@wazeer.erp', 'bra62erp', 'شيماء صلاح الدين عبد المجيد', '01125204504', 'faisal'),
  ('bra-18@wazeer.erp', 'bra79erp', 'صالح احمد كمال حمزة', '01150463304', 'faisal'),
  ('bra-19@wazeer.erp', 'bra15erp', 'محمد إبراهيم عبدالحافظ شحاتة', '01122875018', 'faisal'),
  ('bra-20@wazeer.erp', 'bra97erp', 'زياد محمد زويل مياه محمد صمد', '01044749791', 'tenth_ramadan'),
  ('bra-21@wazeer.erp', 'bra43erp', 'محمد عبد المقصود عوض بيومى', '01110013476', 'wost_elbalad'),
  ('bra-22@wazeer.erp', 'bra28erp', 'عمر احمد حسن جاد إبراهيم', '01117824154', 'wost_elbalad'),
  ('bra-23@wazeer.erp', 'bra65erp', 'اسلام سيد احمد علي محمد', '01124744608', 'wost_elbalad'),
  ('bra-24@wazeer.erp', 'bra81erp', 'اسراء عادل اسماعيل سليمان', '01153319407', 'wost_elbalad'),
  ('bra-25@wazeer.erp', 'bra36erp', 'احمد محمد إبراهيم عبدالعاطي', '01017326781', 'banha'),
  ('bra-26@wazeer.erp', 'bra52erp', 'محمد عمر عمر فتح الله', '01148657526', 'banha'),
  ('bra-27@wazeer.erp', 'bra19erp', 'مصطفي محمد تهامي محمد', '01016047528', 'banha'),
  ('bra-28@wazeer.erp', 'bra74erp', 'عبدالرحمن شريف خليل إبراهيم', '01111385602', 'hosary'),
  ('bra-29@wazeer.erp', 'bra93erp', 'سيد إبراهيم محمد محمد', '01091188838', 'hosary'),
  ('bra-30@wazeer.erp', 'bra46erp', 'ليلي محمد جمعه حسين', '01154157767', 'hosary'),
  ('bra-31@wazeer.erp', 'bra57erp', 'مي محمد طه احمد', '0117302292', 'imbaba'),
  ('bra-32@wazeer.erp', 'bra82erp', 'شريف جمال عبد الحليم حسن', '01126505023', 'imbaba'),
  ('bra-33@wazeer.erp', 'bra24erp', 'احمد دسوقي محمد دسوقي', '01272222121', 'abu_taha')
) AS t(email, plain_pass, full_name_ar, phone, branch_code)
WHERE lower(auth.users.email) = lower(t.email);

-- 5. Populate public.profiles
INSERT INTO public.profiles (id, email, full_name_ar, full_name_en, phone, branch, allowed_actions, is_active)
SELECT
  u.id,
  u.email,
  COALESCE(u.raw_user_meta_data->>'full_name_ar', u.email),
  'Branch Manager',
  u.raw_user_meta_data->>'phone',
  u.raw_user_meta_data->>'branch_code',
  ARRAY[
    'invoice.create',
    'pos.shift_open',
    'pos.shift_close',
    'branch_manager.view',
    'stock.transfer',
    'stocktake.post',
    'reports.export'
  ]::text[],
  true
FROM auth.users u
WHERE lower(u.email) IN (
  'bra-1@wazeer.erp',
  'bra-2@wazeer.erp',
  'bra-3@wazeer.erp',
  'bra-4@wazeer.erp',
  'bra-5@wazeer.erp',
  'bra-6@wazeer.erp',
  'bra-7@wazeer.erp',
  'bra-8@wazeer.erp',
  'bra-9@wazeer.erp',
  'bra-10@wazeer.erp',
  'bra-11@wazeer.erp',
  'bra-12@wazeer.erp',
  'bra-13@wazeer.erp',
  'bra-14@wazeer.erp',
  'bra-15@wazeer.erp',
  'bra-16@wazeer.erp',
  'bra-17@wazeer.erp',
  'bra-18@wazeer.erp',
  'bra-19@wazeer.erp',
  'bra-20@wazeer.erp',
  'bra-21@wazeer.erp',
  'bra-22@wazeer.erp',
  'bra-23@wazeer.erp',
  'bra-24@wazeer.erp',
  'bra-25@wazeer.erp',
  'bra-26@wazeer.erp',
  'bra-27@wazeer.erp',
  'bra-28@wazeer.erp',
  'bra-29@wazeer.erp',
  'bra-30@wazeer.erp',
  'bra-31@wazeer.erp',
  'bra-32@wazeer.erp',
  'bra-33@wazeer.erp'
)
ON CONFLICT (id) DO UPDATE SET
  full_name_ar = EXCLUDED.full_name_ar,
  email = EXCLUDED.email,
  phone = EXCLUDED.phone,
  branch = EXCLUDED.branch,
  allowed_actions = EXCLUDED.allowed_actions,
  is_active = true,
  updated_at = now();

-- 6. Populate public.user_roles (branch_manager)
INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'branch_manager'
FROM auth.users u
WHERE lower(u.email) IN (
  'bra-1@wazeer.erp',
  'bra-2@wazeer.erp',
  'bra-3@wazeer.erp',
  'bra-4@wazeer.erp',
  'bra-5@wazeer.erp',
  'bra-6@wazeer.erp',
  'bra-7@wazeer.erp',
  'bra-8@wazeer.erp',
  'bra-9@wazeer.erp',
  'bra-10@wazeer.erp',
  'bra-11@wazeer.erp',
  'bra-12@wazeer.erp',
  'bra-13@wazeer.erp',
  'bra-14@wazeer.erp',
  'bra-15@wazeer.erp',
  'bra-16@wazeer.erp',
  'bra-17@wazeer.erp',
  'bra-18@wazeer.erp',
  'bra-19@wazeer.erp',
  'bra-20@wazeer.erp',
  'bra-21@wazeer.erp',
  'bra-22@wazeer.erp',
  'bra-23@wazeer.erp',
  'bra-24@wazeer.erp',
  'bra-25@wazeer.erp',
  'bra-26@wazeer.erp',
  'bra-27@wazeer.erp',
  'bra-28@wazeer.erp',
  'bra-29@wazeer.erp',
  'bra-30@wazeer.erp',
  'bra-31@wazeer.erp',
  'bra-32@wazeer.erp',
  'bra-33@wazeer.erp'
)
AND NOT EXISTS (
  SELECT 1 FROM public.user_roles ur
  WHERE ur.user_id = u.id AND ur.role::text = 'branch_manager'
);

-- 7. Populate public.user_pages (default branch_manager pages)
INSERT INTO public.user_pages (user_id, page_path)
SELECT u.id, p.page_path
FROM auth.users u
CROSS JOIN (VALUES
  ('/'),
  ('/pos'),
  ('/pos-shifts'),
  ('/sales'),
  ('/branch-sales'),
  ('/branch-manager'),
  ('/discounts'),
  ('/inventory'),
  ('/partners'),
  ('/reports')
) AS p(page_path)
WHERE lower(u.email) IN (
  'bra-1@wazeer.erp',
  'bra-2@wazeer.erp',
  'bra-3@wazeer.erp',
  'bra-4@wazeer.erp',
  'bra-5@wazeer.erp',
  'bra-6@wazeer.erp',
  'bra-7@wazeer.erp',
  'bra-8@wazeer.erp',
  'bra-9@wazeer.erp',
  'bra-10@wazeer.erp',
  'bra-11@wazeer.erp',
  'bra-12@wazeer.erp',
  'bra-13@wazeer.erp',
  'bra-14@wazeer.erp',
  'bra-15@wazeer.erp',
  'bra-16@wazeer.erp',
  'bra-17@wazeer.erp',
  'bra-18@wazeer.erp',
  'bra-19@wazeer.erp',
  'bra-20@wazeer.erp',
  'bra-21@wazeer.erp',
  'bra-22@wazeer.erp',
  'bra-23@wazeer.erp',
  'bra-24@wazeer.erp',
  'bra-25@wazeer.erp',
  'bra-26@wazeer.erp',
  'bra-27@wazeer.erp',
  'bra-28@wazeer.erp',
  'bra-29@wazeer.erp',
  'bra-30@wazeer.erp',
  'bra-31@wazeer.erp',
  'bra-32@wazeer.erp',
  'bra-33@wazeer.erp'
)
ON CONFLICT (user_id, page_path) DO NOTHING;
