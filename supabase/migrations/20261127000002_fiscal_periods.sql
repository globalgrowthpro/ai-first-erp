-- ==============================================================================
-- Migration: 20261127000002_fiscal_periods.sql
-- Fiscal Periods & Accounting Period Lock Trigger
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.fiscal_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'soft_closed', 'locked')),
  closed_by text,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.fiscal_periods ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.fiscal_periods TO authenticated;

DROP POLICY IF EXISTS "fiscal_periods_read_all" ON public.fiscal_periods;
CREATE POLICY "fiscal_periods_read_all"
  ON public.fiscal_periods FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "fiscal_periods_write_action" ON public.fiscal_periods;
CREATE POLICY "fiscal_periods_write_action"
  ON public.fiscal_periods FOR ALL
  TO authenticated
  USING (public.is_admin_user() OR public.has_action('accounting.edit'))
  WITH CHECK (public.is_admin_user() OR public.has_action('accounting.edit'));

-- Seed 2026 monthly periods if empty
INSERT INTO public.fiscal_periods (code, name_ar, name_en, start_date, end_date, status)
SELECT
  to_char(d, 'YYYY-MM'),
  'فترة ' || to_char(d, 'YYYY-MM'),
  'Period ' || to_char(d, 'YYYY-MM'),
  d::date,
  (d + interval '1 month - 1 day')::date,
  'open'
FROM generate_series('2026-01-01'::date, '2026-12-01'::date, '1 month'::interval) AS d
ON CONFLICT (code) DO NOTHING;

-- Prevent journal_entries mutations in locked periods
CREATE OR REPLACE FUNCTION public.enforce_fiscal_period_lock()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  target_date date;
  locked_code text;
BEGIN
  target_date := COALESCE(NEW.entry_date, OLD.entry_date);
  IF target_date IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT fp.code INTO locked_code
  FROM public.fiscal_periods fp
  WHERE target_date BETWEEN fp.start_date AND fp.end_date
    AND fp.status = 'locked'
  LIMIT 1;

  IF locked_code IS NOT NULL THEN
    RAISE EXCEPTION 'Fiscal period % is locked for date %', locked_code, target_date
      USING ERRCODE = 'P0001';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.journal_entries') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_enforce_fiscal_period_lock ON public.journal_entries;
    CREATE TRIGGER trg_enforce_fiscal_period_lock
      BEFORE INSERT OR UPDATE OR DELETE ON public.journal_entries
      FOR EACH ROW
      EXECUTE FUNCTION public.enforce_fiscal_period_lock();
  END IF;
END $$;
