-- Fix GoTrue "Database error finding users" caused by NULL columns in auth.users
UPDATE auth.users
SET
  aud = COALESCE(aud, 'authenticated'),
  role = COALESCE(role, 'authenticated'),
  encrypted_password = COALESCE(encrypted_password, ''),
  confirmation_token = COALESCE(confirmation_token, ''),
  recovery_token = COALESCE(recovery_token, ''),
  email_change_token_new = COALESCE(email_change_token_new, ''),
  email_change = COALESCE(email_change, ''),
  email_change_token_current = COALESCE(email_change_token_current, ''),
  phone_change = COALESCE(phone_change, ''),
  phone_change_token = COALESCE(phone_change_token, ''),
  reauthentication_token = COALESCE(reauthentication_token, ''),
  email_change_confirm_status = COALESCE(email_change_confirm_status, 0),
  raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb),
  raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb),
  is_sso_user = COALESCE(is_sso_user, false),
  is_anonymous = COALESCE(is_anonymous, false)
WHERE
  aud IS NULL
  OR role IS NULL
  OR encrypted_password IS NULL
  OR confirmation_token IS NULL
  OR recovery_token IS NULL
  OR email_change_token_new IS NULL
  OR email_change IS NULL
  OR email_change_token_current IS NULL
  OR phone_change IS NULL
  OR phone_change_token IS NULL
  OR reauthentication_token IS NULL
  OR email_change_confirm_status IS NULL
  OR raw_app_meta_data IS NULL
  OR raw_user_meta_data IS NULL
  OR is_sso_user IS NULL
  OR is_anonymous IS NULL;

-- Check if any row still has NULL email (GoTrue listUsers fails if email is NULL on non-anonymous rows)
SELECT id, email, phone, is_anonymous, created_at
FROM auth.users
WHERE email IS NULL
LIMIT 20;
