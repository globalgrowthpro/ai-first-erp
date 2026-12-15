-- Migration: 20261215000001_prevent_duplicate_pos_orders.sql
-- Purpose: Guarantee zero duplicate POS invoices at the database level
--   1. Reject any INSERT whose order_number (case-insensitive trimmed) already exists in public.pos_orders.
--   2. Reject rapid double-submit duplicates (same branch, cashier, total, payment_method within 3 seconds).

CREATE OR REPLACE FUNCTION public.prevent_duplicate_pos_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_norm_number text;
  v_ts timestamptz;
BEGIN
  v_norm_number := lower(btrim(COALESCE(NEW.order_number, '')));
  IF v_norm_number <> '' THEN
    NEW.order_number := btrim(NEW.order_number);
    IF EXISTS (
      SELECT 1
      FROM public.pos_orders
      WHERE lower(btrim(order_number)) = v_norm_number
    ) THEN
      RAISE EXCEPTION 'Duplicate invoice rejected: order_number "%" already exists.', NEW.order_number
        USING ERRCODE = '23505';
    END IF;
  END IF;

  -- Guard against rapid double-click / network retry duplicates within 3 seconds
  v_ts := COALESCE(NEW.created_at, now());
  IF COALESCE(NEW.status, 'completed') <> 'cancelled' AND COALESCE(NEW.total, 0) > 0 THEN
    IF EXISTS (
      SELECT 1
      FROM public.pos_orders
      WHERE branch_id = NEW.branch_id
        AND cashier_id = NEW.cashier_id
        AND payment_method = NEW.payment_method
        AND ABS(COALESCE(total, 0) - COALESCE(NEW.total, 0)) < 0.01
        AND status <> 'cancelled'
        AND created_at BETWEEN (v_ts - interval '3 seconds') AND (v_ts + interval '3 seconds')
    ) THEN
      RAISE EXCEPTION 'Duplicate invoice rejected: identical order already recorded within 3 seconds.'
        USING ERRCODE = '23505';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_duplicate_pos_order ON public.pos_orders;
CREATE TRIGGER trg_prevent_duplicate_pos_order
  BEFORE INSERT ON public.pos_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_duplicate_pos_order();
