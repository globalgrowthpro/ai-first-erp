-- ==============================================================================
-- Migration: Create public.branch_expenses module
-- Allows Branch Managers to log daily branch expenses.
-- Admins review and approve/reject expenses in the Admin Dashboard.
-- Daily expenses integrate directly into Daily Closing net revenue calculation.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.branch_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id text NOT NULL,
  branch_name_ar text,
  branch_name_en text,
  business_date date NOT NULL DEFAULT CURRENT_DATE,
  category text NOT NULL DEFAULT 'other',
  title text NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  payment_source text NOT NULL DEFAULT 'cash_drawer' CHECK (payment_source IN ('cash_drawer', 'safe', 'bank', 'other')),
  notes text,
  receipt_url text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_name text,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by_name text,
  approved_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_branch_expenses_branch_date
  ON public.branch_expenses (branch_id, business_date DESC);

CREATE INDEX IF NOT EXISTS idx_branch_expenses_status_date
  ON public.branch_expenses (status, business_date DESC);

ALTER TABLE public.branch_expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "branch_expenses_select_auth" ON public.branch_expenses;
CREATE POLICY "branch_expenses_select_auth"
  ON public.branch_expenses FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "branch_expenses_insert_auth" ON public.branch_expenses;
CREATE POLICY "branch_expenses_insert_auth"
  ON public.branch_expenses FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "branch_expenses_update_admin_or_pending" ON public.branch_expenses;
CREATE POLICY "branch_expenses_update_admin_or_pending"
  ON public.branch_expenses FOR UPDATE
  TO authenticated
  USING (
    public.is_admin_user()
    OR (status = 'pending' AND created_by = auth.uid())
  )
  WITH CHECK (
    public.is_admin_user()
    OR (status = 'pending' AND created_by = auth.uid())
  );

DROP POLICY IF EXISTS "branch_expenses_delete_admin_or_pending" ON public.branch_expenses;
CREATE POLICY "branch_expenses_delete_admin_or_pending"
  ON public.branch_expenses FOR DELETE
  TO authenticated
  USING (
    public.is_admin_user()
    OR (status = 'pending' AND created_by = auth.uid())
  );
