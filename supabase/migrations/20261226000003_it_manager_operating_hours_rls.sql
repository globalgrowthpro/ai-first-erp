-- Migration: 20261226000003_it_manager_operating_hours_rls.sql
-- Description: Allow ONLY IT Manager (role = 'it_manager') and System Admin (public.is_admin())
-- to insert/update/delete branch opening & closing times in public.pos_operating_hours.

CREATE OR REPLACE FUNCTION public.can_manage_pos_operating_hours()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND lower(ur.role::text) IN ('it_manager', 'admin')
    );
$$;

GRANT EXECUTE ON FUNCTION public.can_manage_pos_operating_hours() TO authenticated, service_role;

DROP POLICY IF EXISTS "pos_operating_hours_write" ON public.pos_operating_hours;
DROP POLICY IF EXISTS "pos_operating_hours_insert_admin" ON public.pos_operating_hours;
DROP POLICY IF EXISTS "pos_operating_hours_update_admin" ON public.pos_operating_hours;
DROP POLICY IF EXISTS "pos_operating_hours_delete_admin" ON public.pos_operating_hours;
DROP POLICY IF EXISTS "pos_operating_hours_insert_it_manager" ON public.pos_operating_hours;
DROP POLICY IF EXISTS "pos_operating_hours_update_it_manager" ON public.pos_operating_hours;
DROP POLICY IF EXISTS "pos_operating_hours_delete_it_manager" ON public.pos_operating_hours;

CREATE POLICY "pos_operating_hours_insert_it_manager"
  ON public.pos_operating_hours
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_manage_pos_operating_hours());

CREATE POLICY "pos_operating_hours_update_it_manager"
  ON public.pos_operating_hours
  FOR UPDATE
  TO authenticated
  USING (public.can_manage_pos_operating_hours())
  WITH CHECK (public.can_manage_pos_operating_hours());

CREATE POLICY "pos_operating_hours_delete_it_manager"
  ON public.pos_operating_hours
  FOR DELETE
  TO authenticated
  USING (public.can_manage_pos_operating_hours());
