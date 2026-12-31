-- Migration: 20261230000001_prevent_rapid_duplicate_pos_orders.sql
-- Description: Block rapid duplicate POS orders (same branch + cashier + total + payment_method within 15 seconds).

CREATE OR REPLACE FUNCTION public.prevent_rapid_duplicate_pos_orders()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_recent_id uuid;
  v_recent_num text;
BEGIN
  SELECT id, order_number
    INTO v_recent_id, v_recent_num
  FROM public.pos_orders
  WHERE branch_id = NEW.branch_id
    AND COALESCE(cashier_name, '') = COALESCE(NEW.cashier_name, '')
    AND COALESCE(payment_method, '') = COALESCE(NEW.payment_method, '')
    AND total = NEW.total
    AND total > 0
    AND status <> 'cancelled'
    AND created_at >= (COALESCE(NEW.created_at, now()) - interval '15 seconds')
    AND created_at <= (COALESCE(NEW.created_at, now()) + interval '15 seconds')
  LIMIT 1;

  IF v_recent_id IS NOT NULL THEN
    RAISE EXCEPTION
      'POS_DUPLICATE_COOLDOWN: يرجى الانتظار 15 ثانية قبل تسجيل أوردر مطابق للأوردر %',
      COALESCE(v_recent_num, v_recent_id::text)
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_rapid_duplicate_pos_orders ON public.pos_orders;

CREATE TRIGGER trg_prevent_rapid_duplicate_pos_orders
  BEFORE INSERT ON public.pos_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_rapid_duplicate_pos_orders();
