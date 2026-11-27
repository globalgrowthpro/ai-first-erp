-- ==============================================================================
-- Migration: 20261127000001_action_level_rbac_rls.sql
-- Action-level RBAC helper (public.has_action) & granular RLS policies
-- ==============================================================================

-- 1. Action-level permission helper (checks Admin role or profiles.allowed_actions)
CREATE OR REPLACE FUNCTION public.has_action(action_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT
    public.is_admin_user()
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.allowed_actions IS NOT NULL
        AND ('*' = ANY(p.allowed_actions) OR action_id = ANY(p.allowed_actions))
    );
$$;

-- 2. Granular RLS on sales_invoices (delete requires invoice.delete)
DO $$
BEGIN
  IF to_regclass('public.sales_invoices') IS NOT NULL THEN
    ALTER TABLE public.sales_invoices ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "sales_invoices_delete_action" ON public.sales_invoices;
    CREATE POLICY "sales_invoices_delete_action"
      ON public.sales_invoices FOR DELETE
      TO authenticated
      USING (public.has_action('invoice.delete') OR public.has_action('purchase.create'));
  END IF;
END $$;

-- 3. Granular RLS on journal_entries & journal_lines (mutations require accounting.edit)
DO $$
BEGIN
  IF to_regclass('public.journal_entries') IS NOT NULL THEN
    ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "journal_entries_update_action" ON public.journal_entries;
    DROP POLICY IF EXISTS "journal_entries_delete_action" ON public.journal_entries;
    CREATE POLICY "journal_entries_update_action"
      ON public.journal_entries FOR UPDATE
      TO authenticated
      USING (public.has_action('accounting.edit'))
      WITH CHECK (public.has_action('accounting.edit'));
    CREATE POLICY "journal_entries_delete_action"
      ON public.journal_entries FOR DELETE
      TO authenticated
      USING (public.has_action('accounting.edit'));
  END IF;

  IF to_regclass('public.journal_lines') IS NOT NULL THEN
    ALTER TABLE public.journal_lines ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "journal_lines_update_action" ON public.journal_lines;
    DROP POLICY IF EXISTS "journal_lines_delete_action" ON public.journal_lines;
    CREATE POLICY "journal_lines_update_action"
      ON public.journal_lines FOR UPDATE
      TO authenticated
      USING (public.has_action('accounting.edit'))
      WITH CHECK (public.has_action('accounting.edit'));
    CREATE POLICY "journal_lines_delete_action"
      ON public.journal_lines FOR DELETE
      TO authenticated
      USING (public.has_action('accounting.edit'));
  END IF;
END $$;

-- 4. Granular RLS on ai_modules (config changes require ai.configure)
DO $$
BEGIN
  IF to_regclass('public.ai_modules') IS NOT NULL THEN
    ALTER TABLE public.ai_modules ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "ai_modules_write_action" ON public.ai_modules;
    CREATE POLICY "ai_modules_write_action"
      ON public.ai_modules FOR ALL
      TO authenticated
      USING (public.has_action('ai.configure'))
      WITH CHECK (public.has_action('ai.configure'));
  END IF;
END $$;
