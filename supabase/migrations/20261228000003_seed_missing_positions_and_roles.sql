-- Migration: 20261228000003_seed_missing_positions_and_roles.sql
-- Description: Seed missing ERP job titles across SUPPLY, SUPPORT, RETAIL, KITCHEN, and FINANCE departments,
-- and register missing app_role enum values.

DO $$
BEGIN
  -- SUPPLY
  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'مدير مشتريات وتوريد') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'مدير مشتريات وتوريد', 'Purchasing Manager', id FROM public.departments WHERE code = 'SUPPLY' LIMIT 1;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'أخصائي مشتريات') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'أخصائي مشتريات', 'Procurement Specialist', id FROM public.departments WHERE code = 'SUPPLY' LIMIT 1;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'مراقب مخزون وجرد') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'مراقب مخزون وجرد', 'Inventory Controller', id FROM public.departments WHERE code = 'SUPPLY' LIMIT 1;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'مشرف توزيع وأسطول') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'مشرف توزيع وأسطول', 'Dispatch & Fleet Supervisor', id FROM public.departments WHERE code = 'SUPPLY' LIMIT 1;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'سائق / مندوب توصيل') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'سائق / مندوب توصيل', 'Delivery Driver', id FROM public.departments WHERE code = 'SUPPLY' LIMIT 1;
  END IF;

  -- SUPPORT
  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'مدير مركز الاتصال (كول سنتر)') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'مدير مركز الاتصال (كول سنتر)', 'Call Center Manager', id FROM public.departments WHERE code = 'SUPPORT' LIMIT 1;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'موظف كول سنتر') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'موظف كول سنتر', 'Call Center Agent', id FROM public.departments WHERE code = 'SUPPORT' LIMIT 1;
  END IF;

  -- RETAIL
  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'مدير عمليات الفروع') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'مدير عمليات الفروع', 'Area / Operations Manager', id FROM public.departments WHERE code = 'RETAIL' LIMIT 1;
  END IF;

  -- KITCHEN
  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'مدير الإنتاج والتصنيع') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'مدير الإنتاج والتصنيع', 'Production Manager', id FROM public.departments WHERE code = 'KITCHEN' LIMIT 1;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'مشرف صالة تشغيل / شيف قسم') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'مشرف صالة تشغيل / شيف قسم', 'Kitchen Supervisor', id FROM public.departments WHERE code = 'KITCHEN' LIMIT 1;
  END IF;

  -- FINANCE
  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'مسؤول أصول وعهد') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'مسؤول أصول وعهد', 'Assets Custodian', id FROM public.departments WHERE code = 'FINANCE' LIMIT 1;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.positions WHERE title_ar = 'محاسب ضرائب') THEN
    INSERT INTO public.positions (title_ar, title_en, department_id)
    SELECT 'محاسب ضرائب', 'Tax Accountant', id FROM public.departments WHERE code = 'FINANCE' LIMIT 1;
  END IF;
END $$;

DO $$
BEGIN
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'cfo';
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'it_manager';
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'operations_manager';
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'maintenance_manager';
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'inventory_controller';
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'payroll_officer';
EXCEPTION
  WHEN undefined_object THEN NULL;
END $$;
