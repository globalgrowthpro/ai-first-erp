-- Per-branch Receipt / Queue Number sequence (independent per branch)
-- 1. Columns on public.branches
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS receipt_seq_current integer NOT NULL DEFAULT 0;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS receipt_seq_max integer NOT NULL DEFAULT 999;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS receipt_seq_reset_daily boolean NOT NULL DEFAULT true;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS receipt_seq_date date DEFAULT NULL;

-- 2. Column on public.pos_orders to store each order's printed receipt number alongside INV-...
ALTER TABLE public.pos_orders ADD COLUMN IF NOT EXISTS receipt_number integer DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_pos_orders_branch_receipt_number
  ON public.pos_orders (branch_id, receipt_number);

-- 3. Atomic RPC to get the next receipt number for a specific branch (safe for multiple cashiers)
CREATE OR REPLACE FUNCTION public.next_branch_receipt_number(p_branch_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Africa/Cairo')::date;
  v_current integer;
  v_max integer;
  v_reset_daily boolean;
  v_last_date date;
  v_next integer;
BEGIN
  SELECT receipt_seq_current, receipt_seq_max, receipt_seq_reset_daily, receipt_seq_date
  INTO v_current, v_max, v_reset_daily, v_last_date
  FROM public.branches
  WHERE id = p_branch_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_max IS NULL OR v_max < 1 THEN
    v_max := 999;
  END IF;

  -- Daily auto-reset based on Cairo date
  IF v_reset_daily AND (v_last_date IS NULL OR v_last_date < v_today) THEN
    v_next := 1;
  ELSE
    v_next := COALESCE(v_current, 0) + 1;
    IF v_next > v_max THEN
      v_next := 1;
    END IF;
  END IF;

  UPDATE public.branches
  SET receipt_seq_current = v_next,
      receipt_seq_date = v_today,
      updated_at = now()
  WHERE id = p_branch_id;

  RETURN v_next;
END;
$$;

GRANT EXECUTE ON FUNCTION public.next_branch_receipt_number(uuid) TO authenticated;

-- 4. RPC for admin/branch manager to manually reset or configure a branch's counter
CREATE OR REPLACE FUNCTION public.reset_branch_receipt_number(
  p_branch_id uuid,
  p_new_max integer DEFAULT NULL,
  p_reset_daily boolean DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Africa/Cairo')::date;
  v_row public.branches%ROWTYPE;
BEGIN
  UPDATE public.branches
  SET receipt_seq_current = 0,
      receipt_seq_date = v_today,
      receipt_seq_max = COALESCE(NULLIF(p_new_max, 0), receipt_seq_max),
      receipt_seq_reset_daily = COALESCE(p_reset_daily, receipt_seq_reset_daily),
      updated_at = now()
  WHERE id = p_branch_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Branch not found: %', p_branch_id;
  END IF;

  RETURN jsonb_build_object(
    'branch_id', v_row.id,
    'receipt_seq_current', v_row.receipt_seq_current,
    'receipt_seq_max', v_row.receipt_seq_max,
    'receipt_seq_reset_daily', v_row.receipt_seq_reset_daily,
    'receipt_seq_date', v_row.receipt_seq_date
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.reset_branch_receipt_number(uuid, integer, boolean) TO authenticated;
