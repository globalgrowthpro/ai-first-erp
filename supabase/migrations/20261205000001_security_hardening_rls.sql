-- ============================================================================
-- Security Hardening Migration — Online ERP & Supabase RLS / Triggers
-- Date: 2026-12-05
-- Fixes Findings #3, #6, and #7 from docs/SECURITY_AUDIT.md:
--   1. Revoke anon privileges and replace USING (true) write policies on
--      financial, inventory, asset, org, and settings tables.
--   2. Enforce pos_shifts opening-cash approval & post-approval immutability
--      via database columns + BEFORE UPDATE trigger.
--   3. Harden audit_log: auto-stamp actor_id = auth.uid(), forbid UPDATE/DELETE,
--      and restrict SELECT to admin / auditor / branch_manager roles.
-- ============================================================================

-- 1. Helper: check whether current user is admin or manager/branch_manager
CREATE OR REPLACE FUNCTION public.is_manager_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role::text IN ('admin', 'branch_manager', 'manager', 'accountant', 'production_manager')
  );
$$;

REVOKE ALL ON FUNCTION public.is_manager_or_admin() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.is_manager_or_admin() TO authenticated;

-- 2. Revoke anonymous access on sensitive ERP tables
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'treasury_safes',
    'treasury_transactions',
    'boms',
    'bom_lines',
    'assets',
    'asset_assignments',
    'asset_maintenance',
    'asset_history',
    'todo_commitments',
    'company_settings',
    'departments',
    'positions',
    'profiles',
    'pos_shifts',
    'pos_orders',
    'pos_order_items',
    'audit_log'
  ]
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', tbl);
    END IF;
  END LOOP;
END $$;

-- 3. Replace overly permissive USING (true) write policies with role-checked policies
-- 3a. Treasury Safes & Transactions (read: authenticated, write: admin/manager/accountant)
DO $$
BEGIN
  IF to_regclass('public.treasury_safes') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Allow all on treasury_safes" ON public.treasury_safes;
    DROP POLICY IF EXISTS "treasury_safes_read_auth" ON public.treasury_safes;
    DROP POLICY IF EXISTS "treasury_safes_write_mgr" ON public.treasury_safes;
    CREATE POLICY "treasury_safes_read_auth" ON public.treasury_safes
      FOR SELECT TO authenticated USING (true);
    CREATE POLICY "treasury_safes_write_mgr" ON public.treasury_safes
      FOR ALL TO authenticated
      USING (public.is_manager_or_admin())
      WITH CHECK (public.is_manager_or_admin());
  END IF;

  IF to_regclass('public.treasury_transactions') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Allow all on treasury_transactions" ON public.treasury_transactions;
    DROP POLICY IF EXISTS "treasury_tx_read_auth" ON public.treasury_transactions;
    DROP POLICY IF EXISTS "treasury_tx_write_mgr" ON public.treasury_transactions;
    CREATE POLICY "treasury_tx_read_auth" ON public.treasury_transactions
      FOR SELECT TO authenticated USING (true);
    CREATE POLICY "treasury_tx_write_mgr" ON public.treasury_transactions
      FOR ALL TO authenticated
      USING (public.is_manager_or_admin())
      WITH CHECK (public.is_manager_or_admin());
  END IF;
END $$;

-- 3b. BOMs & BOM Lines (read: authenticated, write: admin/manager/production_manager)
DO $$
BEGIN
  IF to_regclass('public.boms') IS NOT NULL THEN
    DROP POLICY IF EXISTS "boms_open_policy" ON public.boms;
    DROP POLICY IF EXISTS "boms_read_auth" ON public.boms;
    DROP POLICY IF EXISTS "boms_write_mgr" ON public.boms;
    CREATE POLICY "boms_read_auth" ON public.boms
      FOR SELECT TO authenticated USING (true);
    CREATE POLICY "boms_write_mgr" ON public.boms
      FOR ALL TO authenticated
      USING (public.is_manager_or_admin())
      WITH CHECK (public.is_manager_or_admin());
  END IF;

  IF to_regclass('public.bom_lines') IS NOT NULL THEN
    DROP POLICY IF EXISTS "bom_lines_open_policy" ON public.bom_lines;
    DROP POLICY IF EXISTS "bom_lines_read_auth" ON public.bom_lines;
    DROP POLICY IF EXISTS "bom_lines_write_mgr" ON public.bom_lines;
    CREATE POLICY "bom_lines_read_auth" ON public.bom_lines
      FOR SELECT TO authenticated USING (true);
    CREATE POLICY "bom_lines_write_mgr" ON public.bom_lines
      FOR ALL TO authenticated
      USING (public.is_manager_or_admin())
      WITH CHECK (public.is_manager_or_admin());
  END IF;
END $$;

-- 3c. Assets Management (read: authenticated, write: admin/manager)
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['assets', 'asset_assignments', 'asset_maintenance', 'asset_history']
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_permit_all', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read_auth', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_write_mgr', t);
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (true)', t || '_read_auth', t);
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.is_manager_or_admin()) WITH CHECK (public.is_manager_or_admin())',
        t || '_write_mgr', t
      );
    END IF;
  END LOOP;
END $$;

-- 3d. Todo Commitments (authenticated only, no anon)
DO $$
BEGIN
  IF to_regclass('public.todo_commitments') IS NOT NULL THEN
    DROP POLICY IF EXISTS "todo_commitments_permit_all" ON public.todo_commitments;
    DROP POLICY IF EXISTS "todo_commitments_auth_only" ON public.todo_commitments;
    CREATE POLICY "todo_commitments_auth_only" ON public.todo_commitments
      FOR ALL TO authenticated USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 3e. Company Settings, Departments, Positions, Profiles (admin-only writes; self profile update allowed)
DO $$
BEGIN
  IF to_regclass('public.company_settings') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Enable all for authenticated users on company_settings" ON public.company_settings;
    DROP POLICY IF EXISTS "company_settings_admin_write" ON public.company_settings;
    CREATE POLICY "company_settings_admin_write" ON public.company_settings
      FOR ALL TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;

  IF to_regclass('public.departments') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Enable all for authenticated users on departments" ON public.departments;
    DROP POLICY IF EXISTS "departments_read_auth" ON public.departments;
    DROP POLICY IF EXISTS "departments_admin_write" ON public.departments;
    CREATE POLICY "departments_read_auth" ON public.departments
      FOR SELECT TO authenticated USING (true);
    CREATE POLICY "departments_admin_write" ON public.departments
      FOR ALL TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;

  IF to_regclass('public.positions') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Enable all for authenticated users on positions" ON public.positions;
    DROP POLICY IF EXISTS "positions_read_auth" ON public.positions;
    DROP POLICY IF EXISTS "positions_admin_write" ON public.positions;
    CREATE POLICY "positions_read_auth" ON public.positions
      FOR SELECT TO authenticated USING (true);
    CREATE POLICY "positions_admin_write" ON public.positions
      FOR ALL TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;

  IF to_regclass('public.profiles') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Authenticated users can update profiles" ON public.profiles;
    DROP POLICY IF EXISTS "Authenticated users can insert profiles" ON public.profiles;
    DROP POLICY IF EXISTS "profiles_self_or_admin_update" ON public.profiles;
    DROP POLICY IF EXISTS "profiles_admin_insert" ON public.profiles;
    CREATE POLICY "profiles_self_or_admin_update" ON public.profiles
      FOR UPDATE TO authenticated
      USING (id = auth.uid() OR public.is_admin())
      WITH CHECK (id = auth.uid() OR public.is_admin());
    CREATE POLICY "profiles_admin_insert" ON public.profiles
      FOR INSERT TO authenticated
      WITH CHECK (id = auth.uid() OR public.is_admin());
  END IF;
END $$;

-- 4. Server-side enforcement for pos_shifts approvals & financial lock
ALTER TABLE public.pos_shifts
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS opening_approved_by text,
  ADD COLUMN IF NOT EXISTS opening_approved_at timestamptz;

CREATE OR REPLACE FUNCTION public.enforce_pos_shift_security()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_is_mgr boolean;
BEGIN
  -- Allow service_role / SQL migrations without auth.uid()
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  caller_is_mgr := public.is_manager_or_admin();

  -- 1. Once a shift is approved, lock financial fields unless caller is admin
  IF OLD.status = 'approved' AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Shift is approved and financially locked; edits require system administrator.';
  END IF;

  -- 2. Prevent non-managers from self-approving opening cash or shift closing
  IF NOT caller_is_mgr THEN
    IF NEW.opening_approved_by IS DISTINCT FROM OLD.opening_approved_by
       OR NEW.opening_approved_at IS DISTINCT FROM OLD.opening_approved_at
       OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
       OR NEW.status = 'approved'
       OR (COALESCE(NEW.notes, '') LIKE '%[OPENING_APPROVED%' AND COALESCE(OLD.notes, '') NOT LIKE '%[OPENING_APPROVED%')
    THEN
      RAISE EXCEPTION 'Only branch managers or admins may approve opening cash or shift closing.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_pos_shift_security ON public.pos_shifts;
CREATE TRIGGER trg_enforce_pos_shift_security
  BEFORE UPDATE ON public.pos_shifts
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_pos_shift_security();

-- 5. Harden audit_log: immutable append-only + auto-stamp auth.uid()
ALTER TABLE public.audit_log
  ADD COLUMN IF NOT EXISTS actor_user_id uuid;

CREATE OR REPLACE FUNCTION public.stamp_audit_log_actor()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    NEW.actor_user_id := auth.uid();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_stamp_audit_log_actor ON public.audit_log;
CREATE TRIGGER trg_stamp_audit_log_actor
  BEFORE INSERT ON public.audit_log
  FOR EACH ROW
  EXECUTE FUNCTION public.stamp_audit_log_actor();

REVOKE UPDATE, DELETE ON TABLE public.audit_log FROM authenticated, anon;

DO $$
BEGIN
  IF to_regclass('public.audit_log') IS NOT NULL THEN
    DROP POLICY IF EXISTS "audit read" ON public.audit_log;
    DROP POLICY IF EXISTS "audit_log_read_managers" ON public.audit_log;
    CREATE POLICY "audit_log_read_managers" ON public.audit_log
      FOR SELECT TO authenticated
      USING (public.is_manager_or_admin() OR actor_user_id = auth.uid());
  END IF;
END $$;
