-- Migration: 20261228000002_seed_accounting_positions_and_roles.sql
-- Description: Seed accounting job titles (محاسب خزنة, محاسب مراجع, مدير حسابات) under FINANCE department.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'محاسب خزنة') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'محاسب خزنة', 'Treasury Accountant', id
    FROM public.departments WHERE code = 'FINANCE' LIMIT 1;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'محاسب مراجع') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'محاسب مراجع', 'Audit Accountant', id
    FROM public.departments WHERE code = 'FINANCE' LIMIT 1;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'مدير حسابات') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'مدير حسابات', 'Accounting Manager', id
    FROM public.departments WHERE code = 'FINANCE' LIMIT 1;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'محاسب ايرادات') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'محاسب ايرادات', 'Revenue Accountant', id
    FROM public.departments WHERE code = 'FINANCE' LIMIT 1;
  END IF;
END $$;

-- Ensure enum values exist if app_role enum is used
DO $$
BEGIN
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'treasury_accountant';
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'audit_accountant';
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'accounting_manager';
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'revenue_accountant';
EXCEPTION
  WHEN undefined_object THEN NULL;
END $$;
