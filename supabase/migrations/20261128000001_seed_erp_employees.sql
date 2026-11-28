-- ==============================================================================
-- Migration: 20261128000001_seed_erp_employees.sql
-- Seed 9 ERP employee accounts (emp1@erp.org .. emp9@erp.org) into
-- auth.users, public.profiles, public.user_roles, and public.user_pages
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Ensure allowed_actions column exists on public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS allowed_actions text[] DEFAULT NULL;

-- 1. Insert 9 Employees into auth.users (if not already existing)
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
    'full_name_en', t.full_name_en,
    'role', t.app_role
  ),
  now(),
  now()
FROM (VALUES
  ('emp1@erp.org', 'Er1@K7mQ', 'إسلام', 'Islam', 'sales'),
  ('emp2@erp.org', 'Er2@N8pL', 'محمد عبد الله', 'Mohamed Abdullah', 'manager'),
  ('emp3@erp.org', 'Er3@B4xR', 'أحمد يسري', 'Ahmed Yosry', 'purchase'),
  ('emp4@erp.org', 'Er4@T9vS', 'مصطفى', 'Mostafa', 'accountant'),
  ('emp5@erp.org', 'Er5@H2wM', 'عبد الله', 'Abdullah', 'accountant'),
  ('emp6@erp.org', 'Er6@F3zD', 'أحمد يحيى', 'Ahmed Yehia', 'warehouse'),
  ('emp7@erp.org', 'Er7@J6cP', 'شعيب', 'Shoaib', 'sales'),
  ('emp8@erp.org', 'Er8@W5nA', 'أحمد عبد ربه', 'Ahmed Abd Rabbo', 'purchase'),
  ('emp9@erp.org', 'Er9@Y4sG', 'أحمد ربيع', 'Ahmed Rabie', 'admin')
) AS t(email, plain_pass, full_name_ar, full_name_en, app_role)
WHERE NOT EXISTS (
  SELECT 1 FROM auth.users u WHERE lower(u.email) = t.email
);

-- Update passwords if accounts already exist
UPDATE auth.users
SET
  encrypted_password = crypt(t.plain_pass, gen_salt('bf')),
  email_confirmed_at = COALESCE(email_confirmed_at, now()),
  raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object(
    'full_name_ar', t.full_name_ar,
    'full_name_en', t.full_name_en,
    'role', t.app_role
  ),
  updated_at = now()
FROM (VALUES
  ('emp1@erp.org', 'Er1@K7mQ', 'إسلام', 'Islam', 'sales'),
  ('emp2@erp.org', 'Er2@N8pL', 'محمد عبد الله', 'Mohamed Abdullah', 'manager'),
  ('emp3@erp.org', 'Er3@B4xR', 'أحمد يسري', 'Ahmed Yosry', 'purchase'),
  ('emp4@erp.org', 'Er4@T9vS', 'مصطفى', 'Mostafa', 'accountant'),
  ('emp5@erp.org', 'Er5@H2wM', 'عبد الله', 'Abdullah', 'accountant'),
  ('emp6@erp.org', 'Er6@F3zD', 'أحمد يحيى', 'Ahmed Yehia', 'warehouse'),
  ('emp7@erp.org', 'Er7@J6cP', 'شعيب', 'Shoaib', 'sales'),
  ('emp8@erp.org', 'Er8@W5nA', 'أحمد عبد ربه', 'Ahmed Abd Rabbo', 'purchase'),
  ('emp9@erp.org', 'Er9@Y4sG', 'أحمد ربيع', 'Ahmed Rabie', 'admin')
) AS t(email, plain_pass, full_name_ar, full_name_en, app_role)
WHERE lower(auth.users.email) = t.email;

-- 2. Populate public.profiles with module-level allowed_actions
INSERT INTO public.profiles (id, email, full_name_ar, full_name_en, allowed_actions, is_active)
SELECT
  u.id,
  u.email,
  t.full_name_ar,
  t.full_name_en,
  t.allowed_actions,
  true
FROM auth.users u
JOIN (VALUES
  -- 1. إسلام: المبيعات – الخزينة – الفروع
  ('emp1@erp.org', 'إسلام', 'Islam',
   ARRAY['invoice.create', 'returns.create', 'branch.manage', 'branch_manager.view', 'pos.shift_open', 'pos.shift_close', 'payment.approve', 'treasury.reconcile']::text[]),
  -- 2. محمد عبد الله: المبيعات – المخازن – الفروع – التكاليف
  ('emp2@erp.org', 'محمد عبد الله', 'Mohamed Abdullah',
   ARRAY['invoice.create', 'returns.create', 'stock.adjust', 'stocktake.post', 'stock.transfer', 'wastage.record', 'branch.manage', 'branch_manager.view', 'accounting.edit', 'reports.export']::text[]),
  -- 3. أحمد يسري: المشتريات – المخازن – الموردون
  ('emp3@erp.org', 'أحمد يسري', 'Ahmed Yosry',
   ARRAY['purchase.create', 'purchase.pay', 'returns.create', 'stock.adjust', 'stock.transfer', 'stocktake.post']::text[]),
  -- 4. مصطفى: الخزينة – الإيرادات – البنوك
  ('emp4@erp.org', 'مصطفى', 'Mostafa',
   ARRAY['payment.approve', 'treasury.reconcile', 'accounting.edit', 'reports.export']::text[]),
  -- 5. عبد الله: التكاليف – الإيرادات – المخازن – المبيعات
  ('emp5@erp.org', 'عبد الله', 'Abdullah',
   ARRAY['accounting.edit', 'stock.adjust', 'stock.transfer', 'wastage.record', 'manufacturing.manage', 'invoice.create', 'reports.export']::text[]),
  -- 6. أحمد يحيى: المخازن – الإنتاج
  ('emp6@erp.org', 'أحمد يحيى', 'Ahmed Yehia',
   ARRAY['stock.adjust', 'stocktake.post', 'stock.transfer', 'wastage.record', 'manufacturing.manage']::text[]),
  -- 7. شعيب: المبيعات – العملاء – الخزينة – البنوك
  ('emp7@erp.org', 'شعيب', 'Shoaib',
   ARRAY['invoice.create', 'returns.create', 'payment.approve', 'treasury.reconcile']::text[]),
  -- 8. أحمد عبد ربه: المشتريات – الموردون – المخازن
  ('emp8@erp.org', 'أحمد عبد ربه', 'Ahmed Abd Rabbo',
   ARRAY['purchase.create', 'returns.create', 'stock.adjust', 'stock.transfer']::text[]),
  -- 9. أحمد ربيع: جميع الموديولات (All Modules)
  ('emp9@erp.org', 'أحمد ربيع', 'Ahmed Rabie',
   ARRAY['*']::text[])
) AS t(email, full_name_ar, full_name_en, allowed_actions)
ON lower(u.email) = t.email
ON CONFLICT (id) DO UPDATE SET
  full_name_ar = EXCLUDED.full_name_ar,
  full_name_en = EXCLUDED.full_name_en,
  email = EXCLUDED.email,
  allowed_actions = EXCLUDED.allowed_actions,
  is_active = true,
  updated_at = now();

-- 3. Populate public.user_roles
INSERT INTO public.user_roles (user_id, role)
SELECT u.id, t.app_role::public.app_role
FROM auth.users u
JOIN (VALUES
  ('emp1@erp.org', 'sales'),
  ('emp2@erp.org', 'manager'),
  ('emp3@erp.org', 'purchase'),
  ('emp4@erp.org', 'accountant'),
  ('emp5@erp.org', 'accountant'),
  ('emp6@erp.org', 'warehouse'),
  ('emp7@erp.org', 'sales'),
  ('emp8@erp.org', 'purchase'),
  ('emp9@erp.org', 'admin')
) AS t(email, app_role)
ON lower(u.email) = t.email
WHERE NOT EXISTS (
  SELECT 1 FROM public.user_roles ur
  WHERE ur.user_id = u.id AND ur.role = t.app_role::public.app_role
);

-- 4. Populate public.user_pages from each employee's module list
INSERT INTO public.user_pages (user_id, page_path)
SELECT u.id, pg.page_path
FROM auth.users u
JOIN (VALUES
  ('emp1@erp.org', ARRAY['/', '/sales', '/sales-analysis', '/discounts', '/treasury', '/branch-sales', '/branch-manager', '/pos-shifts']::text[]),
  ('emp2@erp.org', ARRAY['/', '/sales', '/sales-analysis', '/inventory', '/branch-sales', '/branch-manager', '/pos-shifts', '/accounting', '/reports']::text[]),
  ('emp3@erp.org', ARRAY['/', '/purchases', '/inventory', '/suppliers', '/partners']::text[]),
  ('emp4@erp.org', ARRAY['/', '/treasury', '/accounting', '/sales', '/reports']::text[]),
  ('emp5@erp.org', ARRAY['/', '/accounting', '/inventory', '/sales', '/sales-analysis', '/manufacturing', '/reports']::text[]),
  ('emp6@erp.org', ARRAY['/', '/inventory', '/manufacturing']::text[]),
  ('emp7@erp.org', ARRAY['/', '/sales', '/sales-analysis', '/discounts', '/customers', '/partners', '/treasury']::text[]),
  ('emp8@erp.org', ARRAY['/', '/purchases', '/suppliers', '/partners', '/inventory']::text[]),
  ('emp9@erp.org', ARRAY['*']::text[])
) AS t(email, pages)
ON lower(u.email) = t.email
CROSS JOIN LATERAL unnest(t.pages) AS pg(page_path)
ON CONFLICT (user_id, page_path) DO NOTHING;
