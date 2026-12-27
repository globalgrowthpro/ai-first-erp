-- Migration: 20261226000002_admin_only_pos_operating_hours.sql
-- Description: Restrict INSERT/UPDATE/DELETE on public.pos_operating_hours to Admin only.
-- Branch managers and cashiers can only READ operating hours and cannot edit opening/closing times.

DROP POLICY IF EXISTS "pos_operating_hours_write" ON public.pos_operating_hours;
DROP POLICY IF EXISTS "pos_operating_hours_insert_admin" ON public.pos_operating_hours;
DROP POLICY IF EXISTS "pos_operating_hours_update_admin" ON public.pos_operating_hours;
DROP POLICY IF EXISTS "pos_operating_hours_delete_admin" ON public.pos_operating_hours;

CREATE POLICY "pos_operating_hours_insert_admin"
  ON public.pos_operating_hours
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "pos_operating_hours_update_admin"
  ON public.pos_operating_hours
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "pos_operating_hours_delete_admin"
  ON public.pos_operating_hours
  FOR DELETE
  TO authenticated
  USING (public.is_admin());
