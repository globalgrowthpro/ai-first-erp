-- Automatically capture Session ID, Client IP, User-Agent, Origin, and exact timestamp on every new POS order
-- Reads PostgREST request headers directly inside Postgres (works for both Online & Offline POS sync)

ALTER TABLE public.pos_orders
  ADD COLUMN IF NOT EXISTS pos_session_id text,
  ADD COLUMN IF NOT EXISTS client_ip text,
  ADD COLUMN IF NOT EXISTS user_agent text,
  ADD COLUMN IF NOT EXISTS request_origin text,
  ADD COLUMN IF NOT EXISTS client_recorded_at timestamptz,
  ADD COLUMN IF NOT EXISTS device_info jsonb DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.capture_pos_order_client_meta()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_headers jsonb;
  v_xff text;
  v_ip text;
  v_ua text;
  v_origin text;
BEGIN
  BEGIN
    v_headers := COALESCE(NULLIF(current_setting('request.headers', true), ''), '{}')::jsonb;
  EXCEPTION WHEN OTHERS THEN
    v_headers := '{}'::jsonb;
  END;

  -- Priority: Cloudflare IP -> first IP in x-forwarded-for -> x-real-ip
  v_xff := COALESCE(v_headers->>'x-forwarded-for', '');
  v_ip := COALESCE(
    NULLIF(TRIM(v_headers->>'cf-connecting-ip'), ''),
    NULLIF(TRIM(split_part(v_xff, ',', 1)), ''),
    NULLIF(TRIM(v_headers->>'x-real-ip'), '')
  );

  v_ua := NULLIF(TRIM(v_headers->>'user-agent'), '');
  v_origin := COALESCE(
    NULLIF(TRIM(v_headers->>'origin'), ''),
    NULLIF(TRIM(v_headers->>'referer'), '')
  );

  IF NEW.client_ip IS NULL THEN
    NEW.client_ip := v_ip;
  END IF;

  IF NEW.user_agent IS NULL THEN
    NEW.user_agent := v_ua;
  END IF;

  IF NEW.request_origin IS NULL THEN
    NEW.request_origin := v_origin;
  END IF;

  IF NEW.client_recorded_at IS NULL THEN
    NEW.client_recorded_at := COALESCE(NEW.created_at, now());
  END IF;

  NEW.device_info := COALESCE(NEW.device_info, '{}'::jsonb) || jsonb_build_object(
    'cf_ip', v_headers->>'cf-connecting-ip',
    'x_forwarded_for', v_headers->>'x-forwarded-for',
    'x_real_ip', v_headers->>'x-real-ip',
    'user_agent', v_ua,
    'origin', v_origin,
    'session_id', NEW.pos_session_id,
    'client_recorded_at', NEW.client_recorded_at,
    'server_received_at', now()
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_capture_pos_order_client_meta ON public.pos_orders;

CREATE TRIGGER trg_capture_pos_order_client_meta
  BEFORE INSERT ON public.pos_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.capture_pos_order_client_meta();

-- Helpful indexes for searching/auditing orders by IP or session ID
CREATE INDEX IF NOT EXISTS idx_pos_orders_client_ip
  ON public.pos_orders (client_ip)
  WHERE client_ip IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_pos_orders_pos_session_id
  ON public.pos_orders (pos_session_id)
  WHERE pos_session_id IS NOT NULL;
