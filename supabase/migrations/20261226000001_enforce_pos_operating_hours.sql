-- Migration: 20261226000001_enforce_pos_operating_hours.sql
-- Description: Enforce branch operating hours on public.pos_orders.
-- Blocks inserts before opening time or after closing time unless allow_overtime_sales = true.

CREATE OR REPLACE FUNCTION public.enforce_pos_operating_hours()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_sched public.pos_operating_hours;
  v_tz text := 'Africa/Cairo';
  v_open time := '09:00:00';
  v_close time := '05:00:00';
  v_allow_overtime boolean := false;
  v_order_ts timestamptz := COALESCE(NEW.created_at, now());
  v_local_time time;
  v_is_overnight boolean;
  v_is_open boolean;
  v_gap_mid_seconds numeric;
  v_now_seconds numeric;
BEGIN
  -- Resolve branch schedule (fallback to 'default')
  SELECT * INTO v_sched
  FROM public.pos_operating_hours
  WHERE branch_id IN (COALESCE(NEW.branch_id, ''), 'default')
    AND effective_from <= (v_order_ts AT TIME ZONE 'Africa/Cairo')::date
  ORDER BY (branch_id = COALESCE(NEW.branch_id, '')) DESC, effective_from DESC
  LIMIT 1;

  IF FOUND THEN
    v_tz := COALESCE(NULLIF(v_sched.timezone, ''), 'Africa/Cairo');
    v_open := v_sched.opens_at;
    v_close := v_sched.closes_at;
    v_allow_overtime := COALESCE(v_sched.allow_overtime_sales, false);
  END IF;

  IF v_allow_overtime THEN
    RETURN NEW;
  END IF;

  v_local_time := (v_order_ts AT TIME ZONE v_tz)::time;
  v_is_overnight := v_close <= v_open;

  IF v_is_overnight THEN
    v_is_open := (v_local_time >= v_open OR v_local_time < v_close);
  ELSE
    v_is_open := (v_local_time >= v_open AND v_local_time < v_close);
  END IF;

  IF v_is_open THEN
    RETURN NEW;
  END IF;

  IF v_is_overnight THEN
    v_gap_mid_seconds :=
      EXTRACT(EPOCH FROM v_close) + (EXTRACT(EPOCH FROM v_open) - EXTRACT(EPOCH FROM v_close)) / 2.0;
    v_now_seconds := EXTRACT(EPOCH FROM v_local_time);

    IF v_now_seconds < v_gap_mid_seconds THEN
      RAISE EXCEPTION
        'POS_OPERATING_HOURS_ENDED: لا يمكن تسجيل أوردر بعد انتهاء موعد العمل (من % إلى %، الوقت الحالي %)',
        to_char(v_open, 'HH24:MI'), to_char(v_close, 'HH24:MI'), to_char(v_local_time, 'HH24:MI')
        USING ERRCODE = 'P0001';
    ELSE
      RAISE EXCEPTION
        'POS_OPERATING_HOURS_NOT_STARTED: لا يمكن تسجيل أوردر قبل بدء موعد العمل (يبدأ % وينتهي %، الوقت الحالي %)',
        to_char(v_open, 'HH24:MI'), to_char(v_close, 'HH24:MI'), to_char(v_local_time, 'HH24:MI')
        USING ERRCODE = 'P0001';
    END IF;
  ELSE
    IF v_local_time < v_open THEN
      RAISE EXCEPTION
        'POS_OPERATING_HOURS_NOT_STARTED: لا يمكن تسجيل أوردر قبل بدء موعد العمل (يبدأ % وينتهي %، الوقت الحالي %)',
        to_char(v_open, 'HH24:MI'), to_char(v_close, 'HH24:MI'), to_char(v_local_time, 'HH24:MI')
        USING ERRCODE = 'P0001';
    ELSE
      RAISE EXCEPTION
        'POS_OPERATING_HOURS_ENDED: لا يمكن تسجيل أوردر بعد انتهاء موعد العمل (من % إلى %، الوقت الحالي %)',
        to_char(v_open, 'HH24:MI'), to_char(v_close, 'HH24:MI'), to_char(v_local_time, 'HH24:MI')
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_pos_operating_hours ON public.pos_orders;

CREATE TRIGGER trg_enforce_pos_operating_hours
  BEFORE INSERT ON public.pos_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_pos_operating_hours();
