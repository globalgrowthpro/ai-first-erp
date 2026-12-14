-- Migration: 20261203000001_pos_business_days.sql
-- Description: Wazeer POS Daily Closing & Business Day Management (Operating Hours, Business Days, Cashier Sessions, Snapshots)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Branch Operating Hours Configuration
CREATE TABLE IF NOT EXISTS public.pos_operating_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id text NOT NULL,
  effective_from date NOT NULL DEFAULT CURRENT_DATE,
  timezone text NOT NULL DEFAULT 'Africa/Cairo',
  opens_at time NOT NULL DEFAULT '10:00:00',
  closes_at time NOT NULL DEFAULT '03:00:00',
  weekdays integer[] NOT NULL DEFAULT ARRAY[0,1,2,3,4,5,6],
  allow_overtime_sales boolean NOT NULL DEFAULT false,
  shift_templates jsonb NOT NULL DEFAULT '[
    {"id":"morning","nameAr":"الوردية الصباحية","nameEn":"Morning Shift","startTime":"10:00","endTime":"18:00","isActive":true,"icon":"sun"},
    {"id":"evening","nameAr":"الوردية المسائية","nameEn":"Evening Shift","startTime":"18:00","endTime":"03:00","isActive":true,"icon":"moon"}
  ]'::jsonb,
  updated_by text,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (opens_at <> closes_at),
  UNIQUE (branch_id, effective_from)
);

-- Seed default company operating hours (10:00 -> 03:00 Africa/Cairo)
INSERT INTO public.pos_operating_hours (branch_id, effective_from, timezone, opens_at, closes_at, reason)
VALUES ('default', '2026-01-01', 'Africa/Cairo', '10:00:00', '03:00:00', 'Default company operating schedule')
ON CONFLICT (branch_id, effective_from) DO NOTHING;

-- 2. Business Days (Decoupled from calendar midnight)
CREATE TABLE IF NOT EXISTS public.pos_business_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id text NOT NULL,
  business_date date NOT NULL,
  schedule_id uuid REFERENCES public.pos_operating_hours(id),
  timezone text NOT NULL DEFAULT 'Africa/Cairo',
  scheduled_start timestamptz NOT NULL,
  scheduled_end timestamptz NOT NULL,
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  opened_by text,
  closed_by text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closing', 'closed')),
  notes text DEFAULT '',
  closing_snapshot jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (branch_id, business_date),
  CHECK (scheduled_end > scheduled_start)
);

CREATE UNIQUE INDEX IF NOT EXISTS pos_one_active_day_per_branch
  ON public.pos_business_days(branch_id)
  WHERE status IN ('open', 'closing');

CREATE INDEX IF NOT EXISTS idx_pos_business_days_branch_date
  ON public.pos_business_days(branch_id, business_date DESC);

-- 3. Cashier Sessions (Under a Business Day & Shift)
CREATE TABLE IF NOT EXISTS public.pos_cashier_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_day_id uuid NOT NULL REFERENCES public.pos_business_days(id) ON DELETE CASCADE,
  shift_id uuid REFERENCES public.pos_shifts(id) ON DELETE SET NULL,
  branch_id text NOT NULL,
  cashier_id text NOT NULL,
  cashier_name text NOT NULL DEFAULT '',
  register_id text NOT NULL DEFAULT 'POS-1',
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  opening_float numeric(14,2) NOT NULL DEFAULT 0 CHECK (opening_float >= 0),
  counted_cash numeric(14,2) CHECK (counted_cash >= 0),
  expected_cash numeric(14,2),
  variance numeric(14,2) GENERATED ALWAYS AS (counted_cash - expected_cash) STORED,
  approved_by text,
  approved_at timestamptz,
  return_reason text,
  notes text DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'count_submitted', 'returned', 'approved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pos_cashier_sessions_day
  ON public.pos_cashier_sessions(business_day_id, status);

-- 4. Link existing pos_shifts & pos_orders to persistent business_day_id
ALTER TABLE public.pos_shifts
  ADD COLUMN IF NOT EXISTS business_day_id uuid REFERENCES public.pos_business_days(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_by text,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;

ALTER TABLE public.pos_orders
  ADD COLUMN IF NOT EXISTS business_day_id uuid REFERENCES public.pos_business_days(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cashier_session_id uuid REFERENCES public.pos_cashier_sessions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_pos_shifts_business_day ON public.pos_shifts(business_day_id);
CREATE INDEX IF NOT EXISTS idx_pos_orders_business_day ON public.pos_orders(business_day_id);

-- 5. Schedule Window Resolver (DST-safe via AT TIME ZONE)
CREATE OR REPLACE FUNCTION public.pos_schedule_window(
  p_business_date date,
  p_open time,
  p_close time,
  p_tz text DEFAULT 'Africa/Cairo'
)
RETURNS TABLE(start_at timestamptz, end_at timestamptz)
LANGUAGE sql
STABLE
AS $$
  SELECT
    (p_business_date + p_open) AT TIME ZONE COALESCE(NULLIF(p_tz, ''), 'Africa/Cairo'),
    ((p_business_date + CASE WHEN p_close < p_open THEN 1 ELSE 0 END) + p_close) AT TIME ZONE COALESCE(NULLIF(p_tz, ''), 'Africa/Cairo');
$$;

-- 6. RPC: Open Business Day (idempotent per branch active day)
CREATE OR REPLACE FUNCTION public.open_pos_business_day(
  p_branch_id text,
  p_business_date date DEFAULT NULL,
  p_opened_by text DEFAULT '',
  p_notes text DEFAULT ''
)
RETURNS public.pos_business_days
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.pos_business_days;
  v_sched public.pos_operating_hours;
  v_tz text := 'Africa/Cairo';
  v_open time := '10:00:00';
  v_close time := '03:00:00';
  v_bdate date;
  v_start timestamptz;
  v_end timestamptz;
  v_created public.pos_business_days;
BEGIN
  -- Return existing active day if already open for this branch
  SELECT * INTO v_existing
  FROM public.pos_business_days
  WHERE branch_id = p_branch_id AND status IN ('open', 'closing')
  ORDER BY opened_at DESC
  LIMIT 1;

  IF FOUND THEN
    RETURN v_existing;
  END IF;

  -- Resolve branch schedule (fallback to 'default')
  SELECT * INTO v_sched
  FROM public.pos_operating_hours
  WHERE branch_id IN (p_branch_id, 'default')
    AND effective_from <= CURRENT_DATE
  ORDER BY (branch_id = p_branch_id) DESC, effective_from DESC
  LIMIT 1;

  IF FOUND THEN
    v_tz := COALESCE(v_sched.timezone, 'Africa/Cairo');
    v_open := v_sched.opens_at;
    v_close := v_sched.closes_at;
  END IF;

  v_bdate := COALESCE(p_business_date, (now() AT TIME ZONE v_tz)::date);

  -- If early morning before cutoff on overnight schedule, belong to previous calendar business date
  IF p_business_date IS NULL AND v_close < v_open AND (now() AT TIME ZONE v_tz)::time < v_close THEN
    v_bdate := v_bdate - 1;
  END IF;

  SELECT start_at, end_at INTO v_start, v_end
  FROM public.pos_schedule_window(v_bdate, v_open, v_close, v_tz);

  INSERT INTO public.pos_business_days (
    branch_id, business_date, schedule_id, timezone, scheduled_start, scheduled_end,
    opened_at, opened_by, status, notes
  )
  VALUES (
    p_branch_id, v_bdate, v_sched.id, v_tz, v_start, v_end,
    now(), NULLIF(p_opened_by, ''), 'open', COALESCE(p_notes, '')
  )
  ON CONFLICT (branch_id, business_date) DO UPDATE
    SET status = CASE WHEN pos_business_days.status = 'closed' THEN pos_business_days.status ELSE 'open' END
  RETURNING * INTO v_created;

  -- Attach any unlinked open shifts/orders inside the scheduled window
  UPDATE public.pos_shifts
    SET business_day_id = v_created.id
  WHERE branch_id = p_branch_id
    AND business_day_id IS NULL
    AND (status = 'open' OR opened_at >= v_start);

  UPDATE public.pos_orders
    SET business_day_id = v_created.id
  WHERE branch_id = p_branch_id
    AND business_day_id IS NULL
    AND created_at >= v_start
    AND created_at < v_end;

  RETURN v_created;
END;
$$;

-- 7. RPC: Close Business Day & Freeze Immutable Snapshot
CREATE OR REPLACE FUNCTION public.close_pos_business_day(
  p_business_day_id uuid,
  p_closed_by text DEFAULT '',
  p_notes text DEFAULT ''
)
RETURNS public.pos_business_days
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_day public.pos_business_days;
  v_open_shifts integer := 0;
  v_snapshot jsonb;
  v_closed public.pos_business_days;
BEGIN
  SELECT * INTO v_day
  FROM public.pos_business_days
  WHERE id = p_business_day_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business day not found';
  END IF;

  IF v_day.status = 'closed' THEN
    RETURN v_day;
  END IF;

  SELECT count(*) INTO v_open_shifts
  FROM public.pos_shifts
  WHERE (business_day_id = p_business_day_id OR (branch_id = v_day.branch_id AND opened_at >= v_day.scheduled_start AND opened_at < v_day.scheduled_end))
    AND status = 'open';

  IF v_open_shifts > 0 THEN
    RAISE EXCEPTION 'Cannot close business day while % shift(s) are still open', v_open_shifts;
  END IF;

  WITH day_orders AS (
    SELECT *
    FROM public.pos_orders
    WHERE business_day_id = p_business_day_id
       OR (business_day_id IS NULL AND branch_id = v_day.branch_id AND created_at >= v_day.scheduled_start AND created_at < v_day.scheduled_end)
  ),
  day_shifts AS (
    SELECT *
    FROM public.pos_shifts
    WHERE business_day_id = p_business_day_id
       OR (business_day_id IS NULL AND branch_id = v_day.branch_id AND opened_at >= v_day.scheduled_start AND opened_at < v_day.scheduled_end)
  )
  SELECT jsonb_build_object(
    'business_day_id', v_day.id,
    'branch_id', v_day.branch_id,
    'business_date', v_day.business_date,
    'scheduled_start', v_day.scheduled_start,
    'scheduled_end', v_day.scheduled_end,
    'orders_count', (SELECT count(*) FROM day_orders WHERE status <> 'cancelled'),
    'cancelled_count', (SELECT count(*) FROM day_orders WHERE status = 'cancelled'),
    'gross_sales', COALESCE((SELECT sum(subtotal) FROM day_orders WHERE status <> 'cancelled'), 0),
    'discounts', COALESCE((SELECT sum(discount_amount) FROM day_orders WHERE status <> 'cancelled'), 0),
    'tax', COALESCE((SELECT sum(tax_amount) FROM day_orders WHERE status <> 'cancelled'), 0),
    'net_billed', COALESCE((SELECT sum(total) FROM day_orders WHERE status <> 'cancelled'), 0),
    'cash_total', COALESCE((SELECT sum(total) FROM day_orders WHERE status <> 'cancelled' AND payment_method = 'cash'), 0),
    'card_total', COALESCE((SELECT sum(total) FROM day_orders WHERE status <> 'cancelled' AND payment_method IN ('card', 'visa', 'valu')), 0),
    'wallet_total', COALESCE((SELECT sum(total) FROM day_orders WHERE status <> 'cancelled' AND payment_method IN ('wallet', 'fawry')), 0),
    'other_total', COALESCE((SELECT sum(total) FROM day_orders WHERE status <> 'cancelled' AND payment_method NOT IN ('cash', 'card', 'visa', 'valu', 'wallet', 'fawry')), 0),
    'shifts_count', (SELECT count(*) FROM day_shifts),
    'opening_float', COALESCE((SELECT sum(opening_cash) FROM day_shifts), 0),
    'closed_at', now(),
    'closed_by', NULLIF(p_closed_by, '')
  ) INTO v_snapshot;

  UPDATE public.pos_business_days
  SET
    status = 'closed',
    closed_at = now(),
    closed_by = NULLIF(p_closed_by, ''),
    notes = CASE WHEN COALESCE(p_notes, '') <> '' THEN p_notes ELSE notes END,
    closing_snapshot = v_snapshot
  WHERE id = p_business_day_id
  RETURNING * INTO v_closed;

  INSERT INTO public.audit_log (action, actor_name, entity, entity_id, source, payload)
  VALUES (
    'BUSINESS_DAY_CLOSED',
    COALESCE(NULLIF(p_closed_by, ''), 'Branch Manager'),
    'pos_business_days',
    p_business_day_id::text,
    'human',
    v_snapshot
  );

  RETURN v_closed;
END;
$$;

-- 8. RLS Policies
ALTER TABLE public.pos_operating_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_business_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_cashier_sessions ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.pos_operating_hours, public.pos_business_days, public.pos_cashier_sessions TO anon;
GRANT ALL ON public.pos_operating_hours, public.pos_business_days, public.pos_cashier_sessions TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pos_schedule_window(date, time, time, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.open_pos_business_day(text, date, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.close_pos_business_day(uuid, text, text) TO authenticated, service_role;

DROP POLICY IF EXISTS "pos_operating_hours_read" ON public.pos_operating_hours;
CREATE POLICY "pos_operating_hours_read" ON public.pos_operating_hours FOR SELECT USING (true);
DROP POLICY IF EXISTS "pos_operating_hours_write" ON public.pos_operating_hours;
CREATE POLICY "pos_operating_hours_write" ON public.pos_operating_hours FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "pos_business_days_read" ON public.pos_business_days;
CREATE POLICY "pos_business_days_read" ON public.pos_business_days FOR SELECT USING (true);
DROP POLICY IF EXISTS "pos_business_days_write" ON public.pos_business_days;
CREATE POLICY "pos_business_days_write" ON public.pos_business_days FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "pos_cashier_sessions_read" ON public.pos_cashier_sessions;
CREATE POLICY "pos_cashier_sessions_read" ON public.pos_cashier_sessions FOR SELECT USING (true);
DROP POLICY IF EXISTS "pos_cashier_sessions_write" ON public.pos_cashier_sessions;
CREATE POLICY "pos_cashier_sessions_write" ON public.pos_cashier_sessions FOR ALL TO authenticated USING (true) WITH CHECK (true);
