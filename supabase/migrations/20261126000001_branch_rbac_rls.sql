-- ==============================================================================
-- Migration: 20261126000001_branch_rbac_rls.sql
-- Enforce Admin-only Branch & User Assignment RBAC at Database Level
-- ==============================================================================

-- 1. Ensure branch_manager role exists in app_role enum (if enum exists)
DO $$
BEGIN
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'branch_manager';
EXCEPTION
  WHEN undefined_object THEN NULL;
END $$;

-- 1b. Ensure primary admin accounts have 'admin' in public.user_roles
DELETE FROM public.user_roles ur
USING auth.users u
WHERE ur.user_id = u.id
  AND lower(u.email) IN ('wazeeradmin@erp.org', 'hafez.erp.wazeer@gmail.com')
  AND ur.role::text <> 'admin';

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'admin'
FROM auth.users u
WHERE lower(u.email) IN ('wazeeradmin@erp.org', 'hafez.erp.wazeer@gmail.com')
  AND NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = u.id AND ur.role::text = 'admin'
  );

-- 2. Ensure profiles has branch & helpdesk_branch columns
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS branch text,
  ADD COLUMN IF NOT EXISTS helpdesk_branch text;

-- 3. Helper functions to check if current authenticated user is Admin (safe for both text and app_role)
CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role::text = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT public.is_admin_user();
$$;

-- 4. Enforce Admin-only mutations on public.branches
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "branches_open_policy" ON public.branches;
DROP POLICY IF EXISTS "branches_read_all" ON public.branches;
DROP POLICY IF EXISTS "branches_admin_write" ON public.branches;

CREATE POLICY "branches_read_all"
  ON public.branches FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "branches_admin_write"
  ON public.branches FOR ALL
  TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

-- 5. Enforce Admin-only mutations on public.user_roles
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_roles read" ON public.user_roles;
DROP POLICY IF EXISTS "user_roles admin write" ON public.user_roles;
DROP POLICY IF EXISTS "user_roles_read_authenticated" ON public.user_roles;
DROP POLICY IF EXISTS "user_roles_admin_write" ON public.user_roles;

CREATE POLICY "user_roles_read_authenticated"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "user_roles_admin_write"
  ON public.user_roles FOR ALL
  TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

-- 6. Enforce Admin-only mutations on public.user_pages
ALTER TABLE public.user_pages ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.user_pages TO authenticated;
DROP POLICY IF EXISTS "user_pages_open_policy" ON public.user_pages;
DROP POLICY IF EXISTS "pages read" ON public.user_pages;
DROP POLICY IF EXISTS "pages admin write" ON public.user_pages;
DROP POLICY IF EXISTS "user_pages read" ON public.user_pages;
DROP POLICY IF EXISTS "user_pages admin write" ON public.user_pages;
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

-- 7. Enforce Admin-only branch/assignment updates on public.profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "profiles_read_authenticated" ON public.profiles;
DROP POLICY IF EXISTS "profiles_admin_insert" ON public.profiles;
DROP POLICY IF EXISTS "profiles_admin_update" ON public.profiles;

CREATE POLICY "profiles_read_authenticated"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "profiles_admin_insert"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_user());

CREATE POLICY "profiles_admin_update"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());
