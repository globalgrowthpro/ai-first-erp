-- Migration: Branch Replenishment & Inter-Branch Transfer Workflow
-- Date: 2026-11-27

CREATE TABLE IF NOT EXISTS public.branch_transfers (
  id text PRIMARY KEY,
  from_warehouse_id text NOT NULL,
  to_warehouse_id text NOT NULL,
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'approved', 'in_transit', 'received', 'variance', 'cancelled')),
  requested_by text,
  approved_by text,
  driver_name text,
  requested_at timestamptz NOT NULL DEFAULT now(),
  dispatched_at timestamptz,
  received_at timestamptz,
  notes text,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  variance_value numeric(14, 2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_branch_transfers_status ON public.branch_transfers (status);

ALTER TABLE public.branch_transfers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "branch_transfers_read_all" ON public.branch_transfers;
CREATE POLICY "branch_transfers_read_all"
  ON public.branch_transfers
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "branch_transfers_write_action" ON public.branch_transfers;
CREATE POLICY "branch_transfers_write_action"
  ON public.branch_transfers
  FOR ALL
  TO authenticated
  USING (
    public.has_action('stock.adjust')
    OR public.has_action('dispatch.manage')
    OR public.has_action('branch.manage')
  )
  WITH CHECK (
    public.has_action('stock.adjust')
    OR public.has_action('dispatch.manage')
    OR public.has_action('branch.manage')
  );
