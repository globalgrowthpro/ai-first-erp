-- Migration: 20261228000001_force_logout_on_password_change.sql
-- Description: Whenever a user's password changes in auth.users (via Admin API, Dashboard, or user update),
-- immediately revoke ALL active sessions & refresh tokens and update public.profiles.password_changed_at
-- so every open browser tab / device signs out in real time.

-- 1. Add password_changed_at column to public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS password_changed_at timestamptz;

-- 2. Trigger function: revoke all auth sessions/refresh tokens + stamp profiles.password_changed_at
CREATE OR REPLACE FUNCTION public.handle_auth_password_changed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password THEN
    -- Update public.profiles so Realtime immediately notifies all connected browser tabs/devices
    UPDATE public.profiles
    SET
      password_changed_at = now(),
      updated_at = now()
    WHERE id = NEW.id
       OR (NEW.email IS NOT NULL AND lower(email) = lower(NEW.email));

    -- Revoke all active Supabase Auth sessions for this user
    BEGIN
      DELETE FROM auth.sessions WHERE user_id = NEW.id;
    EXCEPTION
      WHEN undefined_table THEN NULL;
    END;

    -- Revoke all refresh tokens for this user
    BEGIN
      DELETE FROM auth.refresh_tokens WHERE user_id = NEW.id::text;
    EXCEPTION
      WHEN undefined_table THEN NULL;
      WHEN others THEN NULL;
    END;
  END IF;

  RETURN NEW;
END;
$$;

-- 3. Attach trigger to auth.users
DROP TRIGGER IF EXISTS trg_on_auth_password_changed ON auth.users;

CREATE TRIGGER trg_on_auth_password_changed
  AFTER UPDATE OF encrypted_password ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_auth_password_changed();
