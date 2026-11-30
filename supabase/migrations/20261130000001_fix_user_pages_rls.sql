-- ==============================================================================
-- Migration: 20261130000001_fix_user_pages_rls.sql
-- Fix: "new row violates row-level security policy for table user_pages"
-- when editing user page permissions in Settings -> Users & Roles.
-- ==============================================================================

-- 1. Ensure primary admin accounts always have 'admin' in public.user_roles
INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'admin'
FROM auth.users u
WHERE lower(u.email) IN ('wazeeradmin@erp.org', 'hafez.erp.wazeer@gmail.com')
  AND NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = u.id AND ur.role::text = 'admin'
  );

-- 2. Harden & expand public.is_admin_user() so any authorized Settings/Admin user passes RLS
CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT
    EXISTS (
      SELECT 1 FROM auth.users u
      WHERE u.id = auth.uid()
        AND lower(u.email) IN ('wazeeradmin@erp.org', 'hafez.erp.wazeer@gmail.com')
    )
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role::text IN ('admin', 'super_admin', 'general_manager', 'hr', 'hr_manager')
    )
    OR EXISTS (
      SELECT 1 FROM public.user_pages up
      WHERE up.user_id = auth.uid()
        AND up.page_path = '/settings'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.is_admin_user();
$$;

-- 3. Re-apply clean RLS policies on public.user_pages
ALTER TABLE public.user_pages ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.user_pages TO authenticated, service_role;

DROP POLICY IF EXISTS "user_pages_open_policy" ON public.user_pages;
DROP POLICY IF EXISTS "pages read" ON public.user_pages;
DROP POLICY IF EXISTS "pages admin write" ON public.user_pages;
DROP POLICY IF EXISTS "user_pages read" ON public.user_pages;
DROP POLICY IF EXISTS "user_pages admin write" ON public.user_pages;
DROP POLICY IF EXISTS "pages allow read all" ON public.user_pages;
DROP POLICY IF EXISTS "pages allow authenticated write" ON public.user_pages;
DROP POLICY IF EXISTS "user_pages_read_authenticated" ON public.user_pages;
DROP POLICY IF EXISTS "user_pages_admin_write" ON public.user_pages;

CREATE POLICY "user_pages_read_authenticated"
  ON public.user_pages FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "user_pages_admin_write"
  ON public.user_pages FOR ALL
  TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());
