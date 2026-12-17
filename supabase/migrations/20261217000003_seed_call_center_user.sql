-- Migration: Confirm & Seed Call Center Manager User (callcenter@erp.org / CallCenter@2026)
-- Date: 2026-12-17

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
BEGIN
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'call_center';
EXCEPTION
  WHEN undefined_object THEN NULL;
END $$;

-- 1. Confirm existing callcenter@erp.org user OR create it if missing
DO $$
DECLARE
  v_uid uuid;
BEGIN
  SELECT id INTO v_uid FROM auth.users WHERE lower(email) = 'callcenter@erp.org' LIMIT 1;

  IF v_uid IS NOT NULL THEN
    UPDATE auth.users
    SET
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      encrypted_password = crypt('CallCenter@2026', gen_salt('bf')),
      updated_at = now()
    WHERE id = v_uid;
  ELSE
    v_uid := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, confirmation_token, recovery_token,
      email_change_token_new, email_change, email_change_token_current,
      reauthentication_token, is_sso_user,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_uid,
      'authenticated',
      'authenticated',
      'callcenter@erp.org',
      crypt('CallCenter@2026', gen_salt('bf')),
      now(), '', '', '', '', '', '', false,
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name_ar":"محمد كمال (مدير الكول سنتر)","full_name_en":"Mohamed Kamal (Call Center Manager)","role":"call_center"}'::jsonb,
      now(), now()
    );
  END IF;

  -- 2. Upsert profile
  INSERT INTO public.profiles (id, email, full_name_ar, full_name_en, is_active)
  VALUES (v_uid, 'callcenter@erp.org', 'محمد كمال (مدير الكول سنتر)', 'Mohamed Kamal (Call Center Manager)', true)
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name_ar = EXCLUDED.full_name_ar,
    full_name_en = EXCLUDED.full_name_en,
    is_active = true;

  -- 3. Grant /call-center and /customers pages
  DELETE FROM public.user_pages WHERE user_id = v_uid;
  INSERT INTO public.user_pages (user_id, page_path)
  VALUES
    (v_uid, '/call-center'),
    (v_uid, '/customers')
  ON CONFLICT DO NOTHING;
END $$;
